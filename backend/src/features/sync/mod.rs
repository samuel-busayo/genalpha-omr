pub mod commands;
pub mod queries;

use axum::Router;
use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new() // Stubbed for CQRS
}
