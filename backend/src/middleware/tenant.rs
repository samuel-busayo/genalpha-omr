//! Tenant resolution middleware.
//!
//! Extracts the school slug from the `Host` header and looks up the tenant
//! record from the database. The resolved tenant is stored in Axum's request
//! extensions so downstream handlers can access it via `Extension<ResolvedTenant>`.
//!
//! # URL Scheme
//! - School workspaces: `{school-slug}-omr.genalphaedtech.com`
//! - Super admin:       `admin-omr.genalphaedtech.com`
//!
//! # Behaviour
//! - If the host matches `super_admin_host`, `ResolvedTenant::SuperAdmin` is injected.
//! - If the host matches `{slug}-omr.{domain}`, the slug is extracted and the
//!   tenant looked up in the database.
//! - If no tenant is found, a 404 `TenantNotFound` error is returned immediately.
//! - If the tenant is inactive/suspended, a 403 `TenantInactive` is returned.

use std::task::{Context, Poll};

use axum::{
    body::Body,
    extract::Request,
    http::{header::HOST, StatusCode},
    response::{IntoResponse, Response},
};
use futures_util::future::BoxFuture;
use sqlx::PgPool;
use tower::{Layer, Service};
use tracing::warn;
use uuid::Uuid;

use crate::error::AppError;

/// A resolved tenant after host-header parsing and DB lookup.
#[derive(Debug, Clone)]
pub enum ResolvedTenant {
    /// A normal school tenant.
    School(TenantInfo),
    /// The super admin portal (no tenant context).
    SuperAdmin,
}

/// Tenant record resolved from the database.
#[derive(Debug, Clone)]
pub struct TenantInfo {
    pub id: Uuid,
    pub slug: String,
    pub name: String,
    pub is_active: bool,
    pub logo_url: Option<String>,
    pub theme_primary: String,
    pub theme_secondary: String,
    pub address: Option<String>,
    pub contact_email: String,
    pub contact_phone: Option<String>,
}

// ── Layer (factory) ───────────────────────────────────────────────────────────

/// Tower layer that wraps a service with tenant resolution.
#[derive(Clone)]
pub struct TenantLayer {
    db_pool: PgPool,
    super_admin_host: String,
}

impl TenantLayer {
    pub fn new(db_pool: PgPool, super_admin_host: String) -> Self {
        Self {
            db_pool,
            super_admin_host,
        }
    }
}

impl<S> Layer<S> for TenantLayer {
    type Service = TenantMiddleware<S>;

    fn layer(&self, inner: S) -> Self::Service {
        TenantMiddleware {
            inner,
            db_pool: self.db_pool.clone(),
            super_admin_host: self.super_admin_host.clone(),
        }
    }
}

// ── Service ───────────────────────────────────────────────────────────────────

/// Tower service that resolves the tenant from the `Host` header.
#[derive(Clone)]
pub struct TenantMiddleware<S> {
    inner: S,
    db_pool: PgPool,
    super_admin_host: String,
}

impl<S> Service<Request<Body>> for TenantMiddleware<S>
where
    S: Service<Request<Body>, Response = Response> + Send + Clone + 'static,
    S::Future: Send + 'static,
{
    type Response = Response;
    type Error = S::Error;
    type Future = BoxFuture<'static, Result<Self::Response, Self::Error>>;

    fn poll_ready(&mut self, cx: &mut Context<'_>) -> Poll<Result<(), Self::Error>> {
        self.inner.poll_ready(cx)
    }

    fn call(&mut self, mut req: Request<Body>) -> Self::Future {
        let db_pool = self.db_pool.clone();
        let super_admin_host = self.super_admin_host.clone();
        let mut inner = self.inner.clone();

        Box::pin(async move {
            // ── Health check bypass ───────────────────────────────────────────
            // Health/liveness/readiness probes must always pass regardless of
            // host header. Inject SuperAdmin and skip DB lookup entirely.
            let path = req.uri().path();
            if path == "/api/v1/health"
                || path == "/api/v1/live"
                || path == "/api/v1/ready"
            {
                req.extensions_mut().insert(ResolvedTenant::SuperAdmin);
                return inner.call(req).await;
            }

            // Extract Host header (checking x-forwarded-host first to handle proxies like Vite or Nginx)
            let host = req
                .headers()
                .get("x-forwarded-host")
                .or_else(|| req.headers().get(HOST))
                .and_then(|v| v.to_str().ok())
                .unwrap_or("")
                .to_string();

            // Strip port if present (e.g. localhost:8080 → localhost)
            let host_no_port = host.split(':').next().unwrap_or(&host).to_string();

            tracing::info!(
                x_forwarded_host = ?req.headers().get("x-forwarded-host"),
                host_header = ?req.headers().get(HOST),
                host_no_port = %host_no_port,
                "Incoming host header resolution in TenantMiddleware"
            );

            let resolved = if host_no_port == super_admin_host
                || host_no_port == "localhost"
                || host_no_port.starts_with("127.")
                || host_no_port.ends_with(".onrender.com")  // Render internal / direct service URL
            {
                // Super admin or local development — no tenant required
                ResolvedTenant::SuperAdmin
            } else {
                // Extract slug: `{slug}-omr.genalphaedtech.com` → `{slug}`
                match extract_slug(&host_no_port) {
                    Some(slug) => {
                        match resolve_tenant_by_slug(&db_pool, &slug).await {
                            Ok(Some(info)) => {
                                if !info.is_active {
                                    return Ok(AppError::TenantInactive.into_response());
                                }
                                ResolvedTenant::School(info)
                            }
                            Ok(None) => {
                                warn!(host = %host_no_port, slug = %slug, "Tenant not found");
                                return Ok(
                                    AppError::TenantNotFound(format!("No tenant for host: {}", host_no_port))
                                        .into_response(),
                                );
                            }
                            Err(e) => {
                                return Ok(
                                    AppError::Database(e).into_response(),
                                );
                            }
                        }
                    }
                    None => {
                        // No tenant subdomain prefix matches, treat it as SuperAdmin context (base portal)
                        ResolvedTenant::SuperAdmin
                    }
                }
            };

            // Inject into request extensions
            req.extensions_mut().insert(resolved);

            inner.call(req).await
        })
    }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/// Extracts the school slug from a host like `{slug}-omr.genalphaedtech.com`.
fn extract_slug(host: &str) -> Option<String> {
    // Pattern: everything before `-omr.`
    let parts: Vec<&str> = host.splitn(2, "-omr.").collect();
    if parts.len() == 2 {
        Some(parts[0].to_string())
    } else {
        None
    }
}

/// Looks up a tenant by slug in the database.
async fn resolve_tenant_by_slug(
    pool: &PgPool,
    slug: &str,
) -> Result<Option<TenantInfo>, sqlx::Error> {
    let row = sqlx::query!(
        r#"
        SELECT id, slug, name, is_active, logo_url, theme_primary, theme_secondary, address, contact_email, contact_phone
        FROM tenants
        WHERE slug = $1
        LIMIT 1
        "#,
        slug
    )
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|r| TenantInfo {
        id: r.id,
        slug: r.slug,
        name: r.name,
        is_active: r.is_active,
        logo_url: r.logo_url,
        theme_primary: r.theme_primary,
        theme_secondary: r.theme_secondary,
        address: r.address,
        contact_email: r.contact_email,
        contact_phone: r.contact_phone,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slug_extraction() {
        assert_eq!(
            extract_slug("greenfield-omr.genalphaedtech.com"),
            Some("greenfield".to_string())
        );
        assert_eq!(
            extract_slug("admin-omr.genalphaedtech.com"),
            Some("admin".to_string())
        );
        assert_eq!(extract_slug("localhost"), None);
    }
}
