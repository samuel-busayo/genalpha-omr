//! Reset Password Command
//!
//! Validates a reset token and updates the user's password.

use argon2::{
    password_hash::{rand_core::OsRng, PasswordHasher, SaltString},
    Argon2,
};
use axum::{extract::State, Json};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::{
    error::{AppError, AppResult},
    features::auth::dto::ResetPasswordRequest,
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    Json(payload): Json<ResetPasswordRequest>,
) -> AppResult<Json<Value>> {
    let pool = state.db();

    // 1. Hash the incoming token
    let mut hasher = Sha256::new();
    hasher.update(payload.token.as_bytes());
    let token_hash = hex::encode(hasher.finalize());

    // 2. Look up token
    let token_record = sqlx::query!(
        r#"
        SELECT id, user_id, expires_at, used_at
        FROM password_resets
        WHERE token_hash = $1
        "#,
        token_hash
    )
    .fetch_optional(pool)
    .await
    .map_err(AppError::Database)?
    .ok_or_else(|| AppError::Validation("Invalid or expired reset token".to_string()))?;

    // 3. Validation
    if token_record.used_at.is_some() {
        return Err(AppError::Validation("Token has already been used".to_string()));
    }

    if chrono::Utc::now() > token_record.expires_at {
        return Err(AppError::Validation("Token has expired".to_string()));
    }

    // 4. Hash new password
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    let new_password_hash = argon2
        .hash_password(payload.new_password.as_bytes(), &salt)
        .map_err(|_| AppError::Internal(anyhow::anyhow!("Failed to hash password".to_string())))?
        .to_string();

    let mut tx = pool.begin().await.map_err(AppError::Database)?;

    // 5. Update user password
    sqlx::query!(
        "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
        new_password_hash,
        token_record.user_id
    )
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    // 6. Mark token as used
    sqlx::query!(
        "UPDATE password_resets SET used_at = NOW() WHERE id = $1",
        token_record.id
    )
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    tx.commit().await.map_err(AppError::Database)?;

    Ok(Json(json!({ "success": true })))
}
