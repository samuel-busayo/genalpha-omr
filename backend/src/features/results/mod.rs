pub mod commands;
pub mod queries;
pub mod dto;

use axum::{
    routing::{get, post},
    Router,
};
use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/results", get(queries::list_results::handle))
        .route("/results/packages/ingest", post(commands::ingest_result_package::handle))
        .route("/results/:id", get(queries::get_result::handle))
        .route("/results/:id/approve", post(commands::approve_result::handle))
        .route("/results/:id/reject", post(commands::reject_result::handle))
        .route("/results/:id/publish", post(commands::publish_results::handle))
}
