pub mod commands;
pub mod queries;
pub mod dto;

use axum::{
    routing::{get, post, delete},
    Router,
};
use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/users", get(queries::list_users::handle))
        .route("/users", post(commands::create_user::handle))
        .route("/users/:id", delete(commands::delete_user::handle))
}
