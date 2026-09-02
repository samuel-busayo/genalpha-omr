//! Refresh Token Command
//!
//! Validates a refresh token and issues a new JWT access and refresh token pair.

use axum::{extract::State, Json};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    features::auth::dto::{AuthTokens, RefreshTokenRequest},
    middleware::auth::{create_jwt_pair, UserRole},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    Json(payload): Json<RefreshTokenRequest>,
) -> AppResult<Json<AuthTokens>> {
    let pool = state.db();

    // 1. Hash the incoming refresh token
    let mut hasher = Sha256::new();
    hasher.update(payload.refresh_token.as_bytes());
    let incoming_hash = hex::encode(hasher.finalize());

    // 2. Look up the token in the database
    let token_record = sqlx::query!(
        r#"
        SELECT rt.id, rt.user_id, rt.expires_at, rt.revoked_at, 
               u.tenant_id, u.role, u.is_active
        FROM refresh_tokens rt
        JOIN users u ON rt.user_id = u.id
        WHERE rt.token_hash = $1
        "#,
        incoming_hash
    )
    .fetch_optional(pool)
    .await
    .map_err(AppError::Database)?
    .ok_or(AppError::Unauthorized)?;

    // 3. Validation checks
    if token_record.revoked_at.is_some() {
        // Token was explicitly revoked (potential token theft?)
        // In a strict implementation, we might revoke ALL tokens for this user.
        return Err(AppError::Unauthorized);
    }

    if chrono::Utc::now() > token_record.expires_at {
        return Err(AppError::Unauthorized);
    }

    if !token_record.is_active {
        return Err(AppError::Unauthorized);
    }

    let role: UserRole = token_record.role.parse().map_err(|_| AppError::Unauthorized)?;

    // 4. Generate new tokens
    let config = state.config();
    let (new_access_token, new_refresh_token, expires_in) = create_jwt_pair(
        token_record.user_id,
        role,
        token_record.tenant_id,
        &config.jwt_secret,
        config.jwt_access_token_ttl_secs as u64,
        config.jwt_refresh_token_ttl_secs as u64,
    ).map_err(|e| AppError::Internal(anyhow::anyhow!(e)))?;

    // 5. Store the new refresh token
    let new_token_id = Uuid::now_v7();
    let new_expires_at = chrono::Utc::now() + chrono::Duration::seconds(config.jwt_refresh_token_ttl_secs as i64);
    
    let mut hasher = Sha256::new();
    hasher.update(new_refresh_token.as_bytes());
    let new_token_hash = hex::encode(hasher.finalize());

    let mut tx = pool.begin().await.map_err(AppError::Database)?;

    // Revoke the old token (Refresh Token Rotation)
    sqlx::query!(
        "UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1",
        token_record.id
    )
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    // Insert the new token
    sqlx::query!(
        r#"
        INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
        VALUES ($1, $2, $3, $4)
        "#,
        new_token_id,
        token_record.user_id,
        new_token_hash,
        new_expires_at
    )
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    tx.commit().await.map_err(AppError::Database)?;

    Ok(Json(AuthTokens {
        access_token: new_access_token,
        refresh_token: new_refresh_token,
        token_type: "Bearer".to_string(),
        expires_in: expires_in as i64,
    }))
}
