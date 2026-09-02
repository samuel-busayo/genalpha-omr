pub mod commands;
pub mod queries;
pub mod dto;

use axum::{
    routing::{get, post, put},
    Router,
};

use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        // Sessions
        .route("/academic/sessions", post(commands::create_session::handle))
        .route("/academic/sessions", get(queries::list_sessions::handle))
        .route("/academic/sessions/:id", put(commands::edit_session::handle))
        .route("/academic/sessions/:id/activate", post(commands::activate_session::handle))
        .route("/academic/sessions/:id/archive", post(commands::archive_session::handle))
        
        // Classes
        .route("/academic/classes", post(commands::create_class::handle))
        .route("/academic/classes", get(queries::list_classes::handle))
        .route("/academic/classes/:id", put(commands::edit_class::handle))
        .route("/academic/classes/:id/archive", post(commands::archive_class::handle))
        .route("/academic/classes/:id/restore", post(commands::restore_class::handle))
        .route("/academic/classes/:id/subjects", post(commands::assign_subjects::handle))
        
        // Subjects
        .route("/academic/subjects", post(commands::create_subject::handle))
        .route("/academic/subjects", get(queries::list_subjects::handle))
        .route("/academic/subjects/:id", put(commands::edit_subject::handle))
        .route("/academic/subjects/:id/archive", post(commands::archive_subject::handle))
        .route("/academic/subjects/:id/restore", post(commands::restore_subject::handle))
}
