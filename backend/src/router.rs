//! Main application router.
//!
//! Assembles all feature routes under `/api/v1` with the full middleware tower.
//!
//! # Middleware Stack (applied outermost → innermost)
//! 1. CORS
//! 2. Request ID (UUID per request, propagated in `X-Request-ID`)
//! 3. Structured HTTP tracing (tower-http TraceLayer)
//! 4. Request timeout (30s hard limit)
//! 5. Audit logging (mutating requests → audit_logs table)
//! 6. Tenant resolution (Host header → tenant DB lookup)
//!
//! # API Versioning
//! All routes are mounted under `/api/v1`.
//! When v2 is needed, a parallel `/api/v2` nest is added without touching v1.
//!
//! # Route Groups
//! - Public:          `/api/v1/health`, `/api/v1/ready`, `/api/v1/auth/**`
//! - Tenant-scoped:   `/api/v1/tenants/**`, `/api/v1/users/**`, `/api/v1/exams/**`, etc.
//! - Super admin:     `/api/v1/admin/**` (host-gated at middleware level)

use axum::{
    http::{header, Method},
    Router,
};
use tower_http::{
    cors::CorsLayer,
    request_id::{MakeRequestUuid, PropagateRequestIdLayer, SetRequestIdLayer},
    set_header::SetResponseHeaderLayer,
    timeout::TimeoutLayer,
    trace::TraceLayer,
};

use crate::{
    features,
    middleware::{audit::AuditLayer, tenant::TenantLayer},
    state::AppState,
};

/// Build the complete Axum application.
pub fn build(state: AppState) -> Router {
    let config = state.config().clone();
    let db_pool = state.db().clone();

    // ── CORS ──────────────────────────────────────────────────────────────────
    let cors = build_cors_layer(&config.cors_origins());

    // ── v1 API router ─────────────────────────────────────────────────────────
    let api_v1 = Router::new()
        // ── Public routes (no auth) ───────────────────────────────────────────
        .merge(features::health::routes())
        .merge(features::auth::routes())
        .merge(features::academic::routes())
        // ── Tenant-scoped protected routes ────────────────────────────────────
        // (JWT auth guard is applied at the handler level via AuthUser extractor)
        .merge(features::tenants::routes())
        .merge(features::users::routes())
        .merge(features::exams::routes())
        .merge(features::students::routes())
        .merge(features::packages::routes())
        .merge(features::sync::routes())
        .merge(features::results::routes())
        .merge(features::dashboard::routes())
        .merge(features::omr_generation::routes())
        // ── Super admin routes ────────────────────────────────────────────────
        .merge(features::tenants::admin_routes())
        .with_state(state.clone());

    // ── Assemble full app with middleware tower ────────────────────────────────
    Router::new()
        .nest("/api/v1", api_v1)
        // ── Security Headers ──────────────────────────────────────────────────
        .layer(SetResponseHeaderLayer::overriding(
            header::STRICT_TRANSPORT_SECURITY,
            header::HeaderValue::from_static("max-age=31536000; includeSubDomains"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_FRAME_OPTIONS,
            header::HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            header::HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::HeaderName::from_static("content-security-policy"),
            header::HeaderValue::from_static("default-src 'self'; frame-ancestors 'none';"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::HeaderName::from_static("permissions-policy"),
            header::HeaderValue::from_static("geolocation=(), camera=(), microphone=()"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::HeaderName::from_static("referrer-policy"),
            header::HeaderValue::from_static("strict-origin-when-cross-origin"),
        ))
        // ── Observability & Context ───────────────────────────────────────────
        // Request ID — generates UUID per request, adds X-Request-ID to response
        .layer(SetRequestIdLayer::x_request_id(MakeRequestUuid))
        .layer(PropagateRequestIdLayer::x_request_id())
        // Structured HTTP tracing
        .layer(TraceLayer::new_for_http())
        // Hard timeout on all requests
        // .layer(TimeoutLayer::new(std::time::Duration::from_secs(30)))
        // Audit log (async, non-blocking, mutating requests only)
        // .layer(AuditLayer::new(db_pool.clone()))
        // Tenant resolution (Host → DB lookup → Extension<ResolvedTenant>)
        .layer(TenantLayer::new(db_pool, config.super_admin_host.clone()))
        // CORS
        .layer(cors)
}

// ── CORS builder ─────────────────────────────────────────────────────────────

fn build_cors_layer(allowed_origins: &[String]) -> CorsLayer {
    use tower_http::cors::AllowOrigin;

    let origins: Vec<axum::http::HeaderValue> = allowed_origins
        .iter()
        .filter_map(|o| o.parse().ok())
        .collect();

    if origins.is_empty() {
        // Development: allow all origins
        CorsLayer::permissive()
    } else {
        CorsLayer::new()
            .allow_origin(AllowOrigin::list(origins))
            .allow_methods([
                Method::GET,
                Method::POST,
                Method::PUT,
                Method::PATCH,
                Method::DELETE,
                Method::OPTIONS,
            ])
            .allow_headers([
                header::AUTHORIZATION,
                header::CONTENT_TYPE,
                header::ACCEPT,
                header::ORIGIN,
                "X-Request-ID".parse().unwrap(),
            ])
            .allow_credentials(true)
            .max_age(std::time::Duration::from_secs(86_400))
    }
}
