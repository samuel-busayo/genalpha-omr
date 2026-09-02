//! Forgot Password Command
//!
//! Generates a secure reset token and queues a password reset email.

use axum::{extract::State, Json};
use rand_core::{OsRng, RngCore};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    features::auth::dto::ForgotPasswordRequest,
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    Json(payload): Json<ForgotPasswordRequest>,
) -> AppResult<Json<Value>> {
    let pool = state.db();

    // 1. Find the user
    let user_record = sqlx::query!(
        "SELECT id FROM users WHERE email = $1",
        payload.email
    )
    .fetch_optional(pool)
    .await
    .map_err(AppError::Database)?;

    // We ALWAYS return success to prevent email enumeration attacks
    let user_id = match user_record {
        Some(u) => u.id,
        None => return Ok(Json(json!({ "success": true }))),
    };

    // 2. Generate a secure random token (32 bytes -> hex)
    let mut token_bytes = [0u8; 32];
    OsRng.fill_bytes(&mut token_bytes);
    let raw_token = hex::encode(token_bytes);

    // Hash it for DB storage
    let mut hasher = Sha256::new();
    hasher.update(raw_token.as_bytes());
    let token_hash = hex::encode(hasher.finalize());

    let token_id = Uuid::now_v7();
    let expires_at = chrono::Utc::now() + chrono::Duration::hours(2);

    // 3. Store the reset token in the database
    sqlx::query!(
        r#"
        INSERT INTO password_resets (id, user_id, token_hash, expires_at)
        VALUES ($1, $2, $3, $4)
        "#,
        token_id,
        user_id,
        token_hash,
        expires_at
    )
    .execute(pool)
    .await
    .map_err(AppError::Database)?;

    // 4. Emit a Domain Event or queue a Job for the email
    // For simplicity, we queue the job directly since we need to pass the raw token
    use crate::jobs::JobEngine;
    
    // Convert email job payload to JSON
    let job_payload = serde_json::json!({
        "type": "password_reset",
        "email": payload.email,
        "token": raw_token
    });

    state.job_engine().enqueue(
        "notification",
        job_payload,
        None
    )
    .await
    .map_err(|e| {
        tracing::error!("Failed to queue password reset email: {}", e);
        AppError::Internal(anyhow::anyhow!("Failed to queue email".to_string()))
    })?;

    Ok(Json(json!({ "success": true })))
}
