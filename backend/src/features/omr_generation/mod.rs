pub mod geometry;
pub mod qr;
pub mod validation;
pub mod pdf_renderer;
pub mod layout_engine;
pub mod commands;
pub mod queries;

use axum::{
    routing::{get, post},
    Router,
};
use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/omr/exams/:id/render_preview", post(commands::render_preview::handle))
        .route("/omr/exams/:id/start_bulk_render", post(commands::start_bulk_render::handle))
        .route("/omr/exams/:id/students/:student_id/render", post(commands::render_student_sheet::handle))
        .route("/omr/exams/:id/render_batch", post(commands::render_batch_sheets::handle))
}
