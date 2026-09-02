pub mod commands;
pub mod queries;
pub mod dto;

use axum::{
    routing::{get, post, put, delete},
    Router,
};
use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/students", post(commands::create_student::handle))
        .route("/students", get(queries::list_students::handle))
        .route("/students/:id", get(queries::get_student::handle))
        .route("/students/:id", put(commands::edit_student::handle))
        .route("/students/:id", delete(commands::delete_student::handle))
        .route("/students/:id/archive", post(commands::archive_student::handle))
        .route("/students/:id/restore", post(commands::restore_student::handle))
        .route("/students/bulk/archive", post(commands::bulk_archive::handle))
        .route("/students/bulk/restore", post(commands::bulk_restore::handle))
        .route("/students/bulk/move", post(commands::bulk_move::handle))
        .route("/students/import/validate", post(commands::import_validate::handle))
        .route("/students/import/commit", post(commands::import_commit::handle))
}
