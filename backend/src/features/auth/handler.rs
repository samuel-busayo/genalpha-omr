//! Auth handlers — thin Axum route handlers.
//!
//! Handlers ONLY:
//! 1. Extract + validate the request body
//! 2. Call the service layer
//! 3. Return the response wrapped in `ApiSuccess`
//!
//! No business logic. No database calls. No conditional branching.

use axum::{extract::State, Json};

use crate::{
    error::AppResult,
    response::ApiSuccess,
    state::AppState,
};

use super::dto::{
    AuthTokens, ForgotPasswordRequest, LoginRequest, LoginResponse, LogoutRequest,
    RefreshTokenRequest, RegisterRequest, ResetPasswordRequest,
};

/// `POST /api/v1/auth/register`
/// Register a new school and create the first admin user.
pub async fn register(
    State(_state): State<AppState>,
    Json(_body): Json<RegisterRequest>,
) -> AppResult<Json<ApiSuccess<LoginResponse>>> {
    // Phase 3: Implement service::register()
    todo!("Phase 3: auth registration")
}

/// `POST /api/v1/auth/login`
/// Authenticate a user and issue JWT + refresh token.
pub async fn login(
    State(_state): State<AppState>,
    Json(_body): Json<LoginRequest>,
) -> AppResult<Json<ApiSuccess<LoginResponse>>> {
    // Phase 3: Implement service::login()
    todo!("Phase 3: auth login")
}

/// `POST /api/v1/auth/refresh`
/// Exchange a valid refresh token for new access + refresh tokens.
pub async fn refresh_token(
    State(_state): State<AppState>,
    Json(_body): Json<RefreshTokenRequest>,
) -> AppResult<Json<ApiSuccess<AuthTokens>>> {
    // Phase 3: Implement service::refresh_token()
    todo!("Phase 3: token refresh")
}

/// `POST /api/v1/auth/logout`
/// Revoke the provided refresh token (server-side).
pub async fn logout(
    State(_state): State<AppState>,
    Json(_body): Json<LogoutRequest>,
) -> AppResult<Json<ApiSuccess<()>>> {
    // Phase 3: Implement service::logout()
    todo!("Phase 3: logout")
}

/// `POST /api/v1/auth/forgot-password`
/// Send a password reset email.
pub async fn forgot_password(
    State(_state): State<AppState>,
    Json(_body): Json<ForgotPasswordRequest>,
) -> AppResult<Json<ApiSuccess<()>>> {
    // Phase 3: Implement service::forgot_password()
    todo!("Phase 3: forgot password")
}

/// `POST /api/v1/auth/reset-password`
/// Confirm a password reset using a token from email.
pub async fn reset_password(
    State(_state): State<AppState>,
    Json(_body): Json<ResetPasswordRequest>,
) -> AppResult<Json<ApiSuccess<()>>> {
    // Phase 3: Implement service::reset_password()
    todo!("Phase 3: reset password")
}
