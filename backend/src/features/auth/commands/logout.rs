//! Logout Command
//!
//! Revokes a refresh token to end a user's session.

use axum::{extract::State, Json};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::{
    error::{AppError, AppResult},
    features::auth::dto::LogoutRequest,
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    Json(payload): Json<LogoutRequest>,
) -> AppResult<Json<Value>> {
    let pool = state.db();

    // Hash the refresh token to find it in the DB
    let mut hasher = Sha256::new();
    hasher.update(payload.refresh_token.as_bytes());
    let token_hash = hex::encode(hasher.finalize());

    // Soft delete / revoke by setting revoked_at
    let result = sqlx::query!(
        "UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL",
        token_hash
    )
    .execute(pool)
    .await
    .map_err(AppError::Database)?;

    // We don't error if the token wasn't found or was already revoked,
    // to prevent timing/oracle attacks, but we log it internally if we want.

    Ok(Json(json!({ "success": true })))
}
