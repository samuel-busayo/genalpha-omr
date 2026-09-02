pub mod commands;
pub mod queries;
pub mod dto;

use axum::{routing::{get, post, put}, Router};
use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/auth/register", post(commands::register::handle))
        .route("/auth/login", post(commands::login::handle))
        .route("/auth/logout", post(commands::logout::handle))
        .route("/auth/refresh", post(commands::refresh::handle))
        .route("/auth/forgot-password", post(commands::forgot_password::handle))
        .route("/auth/reset-password", post(commands::reset_password::handle))
        .route("/auth/tenant-info", get(queries::tenant_info::handle))
        .route("/auth/me", get(queries::me::handle).put(commands::update_profile::handle))
}
