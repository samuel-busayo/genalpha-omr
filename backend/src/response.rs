//! Standard API response wrappers.
//!
//! Every handler returns one of:
//! - `ApiSuccess<T>` — a successful response with typed data
//! - `AppError`      — an error (implements `IntoResponse` directly)
//!
//! The JSON envelope is always:
//! ```json
//! { "success": true,  "data": { ... } }
//! { "success": false, "error": { "code": "...", "message": "..." } }
//! ```
//!
//! For paginated collections, use `PaginatedResponse<T>`.

use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::{Deserialize, Serialize};

// ── Success Wrapper ───────────────────────────────────────────────────────────

/// A successful API response wrapping typed data.
///
/// # Usage in handlers
/// ```rust
/// async fn get_exam(/* ... */) -> AppResult<Json<ApiSuccess<ExamResponse>>> {
///     let exam = service::get_exam(/* ... */).await?;
///     Ok(Json(ApiSuccess::new(exam)))
/// }
/// ```
#[derive(Debug, Serialize)]
pub struct ApiSuccess<T: Serialize> {
    pub success: bool,
    pub data: T,
}

impl<T: Serialize> ApiSuccess<T> {
    pub fn new(data: T) -> Self {
        Self {
            success: true,
            data,
        }
    }
}

impl<T: Serialize> IntoResponse for ApiSuccess<T> {
    fn into_response(self) -> Response {
        (StatusCode::OK, Json(self)).into_response()
    }
}

/// Created response (201).
pub struct Created<T: Serialize>(pub T);

impl<T: Serialize> IntoResponse for Created<T> {
    fn into_response(self) -> Response {
        (
            StatusCode::CREATED,
            Json(ApiSuccess::new(self.0)),
        )
            .into_response()
    }
}

/// No-content response (204) for delete/void operations.
pub struct NoContent;

impl IntoResponse for NoContent {
    fn into_response(self) -> Response {
        StatusCode::NO_CONTENT.into_response()
    }
}

// ── Pagination ────────────────────────────────────────────────────────────────

/// Pagination query parameters — used with `axum::extract::Query`.
#[derive(Debug, Deserialize)]
pub struct PaginationParams {
    /// Page number, 1-indexed. Default: 1.
    #[serde(default = "default_page")]
    pub page: u64,

    /// Items per page. Default: 25. Max: 100.
    #[serde(default = "default_limit")]
    pub limit: u64,
}

fn default_page() -> u64 { 1 }
fn default_limit() -> u64 { 25 }

impl PaginationParams {
    /// Calculate the SQL OFFSET value.
    pub fn offset(&self) -> i64 {
        let limit = self.limit.min(100);
        ((self.page.saturating_sub(1)) * limit) as i64
    }

    /// Clamped limit (never exceeds 100).
    pub fn limit_clamped(&self) -> i64 {
        self.limit.min(100) as i64
    }
}

/// Paginated collection response.
#[derive(Debug, Serialize)]
pub struct PaginatedResponse<T: Serialize> {
    pub success: bool,
    pub data: Vec<T>,
    pub meta: PaginationMeta,
}

/// Pagination metadata included in every paginated response.
#[derive(Debug, Serialize)]
pub struct PaginationMeta {
    /// Current page number (1-indexed).
    pub page: u64,
    /// Items per page.
    pub limit: u64,
    /// Total number of matching items in the database.
    pub total: i64,
    /// Total number of pages.
    pub total_pages: u64,
    /// Whether there is a next page.
    pub has_next: bool,
}

impl<T: Serialize> PaginatedResponse<T> {
    pub fn new(data: Vec<T>, params: &PaginationParams, total: i64) -> Self {
        let limit = params.limit.min(100);
        let total_pages = ((total as f64) / (limit as f64)).ceil() as u64;
        Self {
            success: true,
            data,
            meta: PaginationMeta {
                page: params.page,
                limit,
                total,
                total_pages,
                has_next: params.page < total_pages,
            },
        }
    }
}

impl<T: Serialize> IntoResponse for PaginatedResponse<T> {
    fn into_response(self) -> Response {
        (StatusCode::OK, Json(self)).into_response()
    }
}

// ── Convenience macros ────────────────────────────────────────────────────────

/// Shorthand to return a 201 Created JSON response.
#[macro_export]
macro_rules! created {
    ($data:expr) => {
        Ok($crate::response::Created($data))
    };
}

/// Shorthand to return a 200 OK JSON response.
#[macro_export]
macro_rules! ok {
    ($data:expr) => {
        Ok(axum::Json($crate::response::ApiSuccess::new($data)))
    };
}
