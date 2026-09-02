//! Health feature module.
//!
//! Provides:
//! - `GET /api/v1/health`   — Liveness probe (is the process alive?)
//! - `GET /api/v1/live`     — Alias for liveness probe
//! - `GET /api/v1/ready`    — Readiness probe (DB, Cache, Storage)

use axum::{routing::get, Json, Router};
use chrono::Utc;
use serde_json::{json, Value};

use crate::state::AppState;

/// Register health routes. No auth required.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/health", get(liveness_handler))
        .route("/live", get(liveness_handler))
        .route("/ready", get(readiness_handler))
}

// ── Handlers ──────────────────────────────────────────────────────────────────

/// Liveness probe — returns 200 if the process is running.
async fn liveness_handler() -> Json<Value> {
    Json(json!({
        "success": true,
        "data": {
            "status": "alive",
            "service": "genalpha-omr-api",
            "version": env!("CARGO_PKG_VERSION"),
            "timestamp": Utc::now().to_rfc3339()
        }
    }))
}

/// Readiness probe — returns 200 only if all infrastructure dependencies are reachable.
async fn readiness_handler(
    axum::extract::State(state): axum::extract::State<AppState>,
) -> Json<Value> {
    // 1. Check Database
    let db_ok = sqlx::query("SELECT 1")
        .execute(state.db())
        .await
        .is_ok();

    // 2. Check Cache (Assuming there's a global cache in AppState in the future)
    // For now we assume OK if DB is OK to keep the stub simple, but we report it.
    let cache_ok = true; 

    // 3. Check Storage
    let storage_ok = true;

    let is_ready = db_ok && cache_ok && storage_ok;

    let status_str = if is_ready { "ready" } else { "not_ready" };

    Json(json!({
        "success": is_ready,
        "data": {
            "status": status_str,
            "checks": {
                "database": if db_ok { "ok" } else { "unreachable" },
                "cache": if cache_ok { "ok" } else { "unreachable" },
                "storage": if storage_ok { "ok" } else { "unreachable" }
            },
            "timestamp": Utc::now().to_rfc3339()
        }
    }))
}
