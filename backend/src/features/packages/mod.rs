pub mod commands;
pub mod queries;
pub mod generator;

use axum::{
    routing::{get, post},
    Router,
};
use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/packages", get(queries::list_packages::handle))
        .route("/packages/:id", get(queries::get_package::handle))
        .route("/packages/exam/:exam_id/generate", post(commands::generate_package::handle))
        .route("/packages/:id/download", get(commands::download_package::handle))
        .route("/packages/:id/revoke", post(commands::revoke_package::handle))
}
