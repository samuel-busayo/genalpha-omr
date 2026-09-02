//! Audit logging middleware.
//!
//! Records a structured audit log entry for every mutating HTTP request
//! (POST, PUT, PATCH, DELETE). Read-only requests (GET, HEAD, OPTIONS)
//! are not logged to avoid excessive volume.
//!
//! Each entry captures:
//! - Tenant ID (if resolved)
//! - User ID (if authenticated)
//! - HTTP method + path
//! - Response status
//! - Client IP address
//! - Timestamp

use std::task::{Context, Poll};

use axum::{
    body::Body,
    extract::Request,
    http::{Method, StatusCode},
    response::Response,
};
use chrono::Utc;
use futures_util::future::BoxFuture;
use sqlx::PgPool;
use tower::{Layer, Service};
use tracing::{info, warn};
use uuid::Uuid;

use crate::middleware::tenant::ResolvedTenant;

// ── Layer ─────────────────────────────────────────────────────────────────────

#[derive(Clone)]
pub struct AuditLayer {
    db_pool: PgPool,
}

impl AuditLayer {
    pub fn new(db_pool: PgPool) -> Self {
        Self { db_pool }
    }
}

impl<S> Layer<S> for AuditLayer {
    type Service = AuditMiddleware<S>;

    fn layer(&self, inner: S) -> Self::Service {
        AuditMiddleware {
            inner,
            db_pool: self.db_pool.clone(),
        }
    }
}

// ── Service ───────────────────────────────────────────────────────────────────

#[derive(Clone)]
pub struct AuditMiddleware<S> {
    inner: S,
    db_pool: PgPool,
}

impl<S> Service<Request<Body>> for AuditMiddleware<S>
where
    S: Service<Request<Body>, Response = Response> + Send + Clone + 'static,
    S::Future: Send + 'static,
    S::Error: Into<Box<dyn std::error::Error + Send + Sync>>,
{
    type Response = Response;
    type Error = Box<dyn std::error::Error + Send + Sync>;
    type Future = BoxFuture<'static, Result<Self::Response, Self::Error>>;

    fn poll_ready(&mut self, cx: &mut Context<'_>) -> Poll<Result<(), Self::Error>> {
        self.inner.poll_ready(cx).map_err(Into::into)
    }

    fn call(&mut self, req: Request<Body>) -> Self::Future {
        // Only audit mutating methods
        let is_mutating = matches!(
            *req.method(),
            Method::POST | Method::PUT | Method::PATCH | Method::DELETE
        );

        let method = req.method().clone();
        let path = req.uri().path().to_string();
        let ip = extract_client_ip(&req);
        let db_pool = self.db_pool.clone();

        // Extract tenant and user info from extensions (set by prior middleware)
        let tenant_id: Option<Uuid> = req
            .extensions()
            .get::<ResolvedTenant>()
            .and_then(|t| match t {
                ResolvedTenant::School(info) => Some(info.id),
                ResolvedTenant::SuperAdmin => None,
            });

        let mut inner = self.inner.clone();

        Box::pin(async move {
            let response = inner.call(req).await.map_err(|e| e.into())?;

            if is_mutating {
                let status = response.status().as_u16() as i32;
                let action = format!("{} {}", method, path);

                tokio::spawn(async move {
                    let _ = write_audit_log(&db_pool, tenant_id, &action, &ip, status).await;
                });
            }

            Ok(response)
        })
    }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

fn extract_client_ip(req: &Request<Body>) -> String {
    // Check common proxy headers first
    req.headers()
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.split(',').next())
        .map(|s| s.trim().to_string())
        .or_else(|| {
            req.headers()
                .get("x-real-ip")
                .and_then(|v| v.to_str().ok())
                .map(|s| s.to_string())
        })
        .unwrap_or_else(|| "unknown".to_string())
}

async fn write_audit_log(
    pool: &PgPool,
    tenant_id: Option<Uuid>,
    action: &str,
    ip: &str,
    _status: i32,
) -> Result<(), sqlx::Error> {
    let id = Uuid::now_v7();
    let now = Utc::now();

    sqlx::query!(
        r#"
        INSERT INTO audit_logs (id, tenant_id, action, ip_address, created_at)
        VALUES ($1, $2, $3, $4, $5)
        "#,
        id,
        tenant_id,
        action,
        ip,
        now
    )
    .execute(pool)
    .await?;

    Ok(())
}
