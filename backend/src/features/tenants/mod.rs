pub mod commands;
pub mod queries;
pub mod setup;

use axum::{
    extract::DefaultBodyLimit,
    routing::{post, put},
    Router,
};
use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/tenants/profile", put(commands::update_profile::handle))
        .route(
            "/tenants/logo",
            post(commands::upload_logo::handle).layer(DefaultBodyLimit::max(10 * 1024 * 1024)),
        )
}

pub fn admin_routes() -> Router<AppState> {
    Router::new()
}
