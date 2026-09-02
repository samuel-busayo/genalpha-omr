pub mod dto;
pub mod queries;

use axum::{routing::get, Router};
use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/dashboard/stats", get(queries::stats::handle))
}
