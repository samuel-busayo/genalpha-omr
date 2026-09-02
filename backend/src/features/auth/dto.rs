//! Auth DTOs — Request and response shapes for the auth module.
//!
//! These types are validated at the Axum extractor layer using `validator`.
//! No raw request data ever reaches the service layer.

use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

use crate::middleware::auth::UserRole;

// ── Requests ──────────────────────────────────────────────────────────────────

/// School self-registration request.
/// Creates the tenant + first admin user atomically.
#[derive(Debug, Deserialize, Validate)]
pub struct RegisterRequest {
    /// School name (becomes the tenant name)
    #[validate(length(min = 2, max = 120, message = "School name must be 2–120 characters"))]
    pub school_name: String,

    /// Subdomain slug — must be unique, URL-safe
    #[validate(
        length(min = 2, max = 40, message = "Slug must be 2–40 characters"),
        regex(path = *SLUG_REGEX, message = "Slug may only contain lowercase letters, numbers, and hyphens")
    )]
    pub slug: String,

    /// Admin's full name
    #[validate(length(min = 2, max = 100, message = "Full name must be 2–100 characters"))]
    pub full_name: String,

    /// Admin's email address
    #[validate(email(message = "A valid email address is required"))]
    pub email: String,

    /// Admin's password — minimum 8 characters
    #[validate(length(min = 8, message = "Password must be at least 8 characters"))]
    pub password: String,

    /// Contact email for the school (may differ from admin email)
    #[validate(email(message = "A valid contact email is required"))]
    pub contact_email: String,
}

lazy_static::lazy_static! {
    static ref SLUG_REGEX: regex::Regex =
        regex::Regex::new(r"^[a-z0-9][a-z0-9-]*[a-z0-9]$").unwrap();
}

/// Login request.
#[derive(Debug, Deserialize, Validate)]
pub struct LoginRequest {
    #[validate(email(message = "A valid email address is required"))]
    pub email: String,

    #[validate(length(min = 1, message = "Password is required"))]
    pub password: String,
}

/// Token refresh request.
#[derive(Debug, Deserialize)]
pub struct RefreshTokenRequest {
    pub refresh_token: String,
}

/// Password reset request (sends email).
#[derive(Debug, Deserialize, Validate)]
pub struct ForgotPasswordRequest {
    #[validate(email)]
    pub email: String,
}

/// Password reset confirmation.
#[derive(Debug, Deserialize, Validate)]
pub struct ResetPasswordRequest {
    pub token: String,
    #[validate(length(min = 8, message = "Password must be at least 8 characters"))]
    pub new_password: String,
}

/// Logout request — revoke a specific refresh token.
#[derive(Debug, Deserialize)]
pub struct LogoutRequest {
    pub refresh_token: String,
}

// ── Responses ─────────────────────────────────────────────────────────────────

/// Returned on successful login or token refresh.
#[derive(Debug, Serialize)]
pub struct AuthTokens {
    pub access_token: String,
    pub refresh_token: String,
    pub token_type: String,
    pub expires_in: i64,
}

/// The authenticated user's public profile.
#[derive(Debug, Serialize)]
pub struct AuthUser {
    pub id: Uuid,
    pub full_name: String,
    pub email: String,
    pub role: UserRole,
    pub tenant_id: Option<Uuid>,
}

/// Full login response.
#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub user: AuthUser,
    pub tokens: AuthTokens,
}
