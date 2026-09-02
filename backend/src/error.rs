//! Centralised error handling for the GenAlpha OMR API.
//!
//! `AppError` is the single error type used throughout the application.
//! It implements `IntoResponse` so Axum can convert it directly to an
//! HTTP response with the correct status code and a standardised JSON body.
//!
//! # Response Format
//! Every error response uses this envelope:
//! ```json
//! {
//!   "success": false,
//!   "error": {
//!     "code": "NOT_FOUND",
//!     "message": "The requested resource was not found."
//!   }
//! }
//! ```

use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use thiserror::Error;
use tracing::error;

#[derive(Debug, Error)]
pub enum AppError {
    // ── Client Errors (4xx) ──────────────────────────────────────────────────
    #[error("Validation failed: {0}")]
    Validation(String),

    #[error("Form validation failed")]
    FormValidation(#[from] validator::ValidationErrors),

    #[error("Authentication required")]
    Unauthorized,

    #[error("Insufficient permissions")]
    Forbidden,

    #[error("{0} not found")]
    NotFound(String),

    #[error("Conflict: {0}")]
    Conflict(String),

    #[error("Bad request: {0}")]
    BadRequest(String),

    // ── Tenant Errors ────────────────────────────────────────────────────────
    #[error("Tenant not found for host: {0}")]
    TenantNotFound(String),

    #[error("Tenant is inactive or suspended")]
    TenantInactive,

    // ── Server Errors (5xx) ──────────────────────────────────────────────────
    #[error("Database error")]
    Database(#[from] sqlx::Error),

    #[error("Internal server error")]
    Internal(#[from] anyhow::Error),

    #[error("Email delivery failed: {0}")]
    Email(String),
}

impl AppError {
    /// Returns the HTTP status code for this error variant.
    fn status_code(&self) -> StatusCode {
        match self {
            AppError::Validation(_) | AppError::FormValidation(_) => StatusCode::UNPROCESSABLE_ENTITY,
            AppError::Unauthorized => StatusCode::UNAUTHORIZED,
            AppError::Forbidden => StatusCode::FORBIDDEN,
            AppError::NotFound(_) => StatusCode::NOT_FOUND,
            AppError::Conflict(_) => StatusCode::CONFLICT,
            AppError::BadRequest(_) => StatusCode::BAD_REQUEST,
            AppError::TenantNotFound(_) => StatusCode::NOT_FOUND,
            AppError::TenantInactive => StatusCode::FORBIDDEN,
            AppError::Database(_) | AppError::Internal(_) | AppError::Email(_) => {
                StatusCode::INTERNAL_SERVER_ERROR
            }
        }
    }

    /// Returns a short machine-readable error code string.
    fn error_code(&self) -> &'static str {
        match self {
            AppError::Validation(_) | AppError::FormValidation(_) => "VALIDATION_ERROR",
            AppError::Unauthorized => "UNAUTHORIZED",
            AppError::Forbidden => "FORBIDDEN",
            AppError::NotFound(_) => "NOT_FOUND",
            AppError::Conflict(_) => "CONFLICT",
            AppError::BadRequest(_) => "BAD_REQUEST",
            AppError::TenantNotFound(_) => "TENANT_NOT_FOUND",
            AppError::TenantInactive => "TENANT_INACTIVE",
            AppError::Database(_) => "DATABASE_ERROR",
            AppError::Internal(_) => "INTERNAL_ERROR",
            AppError::Email(_) => "EMAIL_ERROR",
        }
    }

    /// Returns the user-facing message. For server errors, hides internals.
    fn client_message(&self) -> String {
        match self {
            // Expose the inner message for client errors
            AppError::Validation(msg)
            | AppError::NotFound(msg)
            | AppError::Conflict(msg)
            | AppError::BadRequest(msg)
            | AppError::TenantNotFound(msg) => msg.clone(),
            AppError::FormValidation(_) => {
                "Form validation failed. Please check your inputs.".to_string()
            }
            // Generic messages for server errors (avoid leaking internals)
            AppError::Database(_) | AppError::Internal(_) => {
                "An internal error occurred. Please try again later.".to_string()
            }
            AppError::Email(_) => {
                "Failed to send email. Please try again later.".to_string()
            }
            other => other.to_string(),
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let status = self.status_code();

        // Log server errors with full context
        if status.is_server_error() {
            error!(
                error = %self,
                status = status.as_u16(),
                "Server error"
            );
        }

        let body = Json(json!({
            "success": false,
            "error": {
                "code": self.error_code(),
                "message": self.client_message()
            }
        }));

        (status, body).into_response()
    }
}

/// Convenience type alias for handler results.
pub type AppResult<T> = Result<T, AppError>;
