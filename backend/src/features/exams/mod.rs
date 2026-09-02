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
        .route("/exams", post(commands::create_exam::handle))
        .route("/exams", get(queries::list_exams::handle))
        .route("/exams/:id", get(queries::get_exam::handle))
        .route("/exams/:id", put(commands::edit_exam::handle))
        .route("/exams/:id/archive", post(commands::archive_exam::handle))
        .route("/exams/:id/restore", post(commands::restore_exam::handle))
        .route("/exams/:id/duplicate", post(commands::duplicate_exam::handle))
        .route("/exams/:id/answer_key", put(commands::update_answer_key::handle))
        .route("/exams/:id/validate", post(commands::validate_exam::handle))
}
