//! Login Command
//!
//! Handles user authentication via email and password.

use argon2::{Argon2, PasswordHash, PasswordVerifier};
use axum::{extract::State, Json};
use uuid::Uuid;

use crate::{
    context::RequestContext,
    error::{AppError, AppResult},
    features::auth::dto::{AuthTokens, AuthUser, LoginRequest, LoginResponse},
    middleware::{
        auth::{create_jwt_pair, UserRole},
        tenant::ResolvedTenant,
    },
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    ctx: RequestContext,
    Json(payload): Json<LoginRequest>,
) -> AppResult<Json<LoginResponse>> {
    let pool = state.db();

    let tenant_id = match ctx.tenant {
        ResolvedTenant::School(info) => Some(info.id),
        ResolvedTenant::SuperAdmin => None,
    };

    // 1. Fetch user by email within the resolved tenant context
    let user_record = sqlx::query!(
        r#"
        SELECT id, tenant_id, password_hash, full_name, role, is_active
        FROM users
        WHERE email = $1 AND (tenant_id = $2 OR (tenant_id IS NULL AND $2 IS NULL))
        "#,
        payload.email,
        tenant_id
    )
    .fetch_optional(pool)
    .await
    .map_err(AppError::Database)?;

    let user_record = user_record.ok_or(AppError::Unauthorized)?;

    if !user_record.is_active {
        return Err(AppError::Validation("User account is inactive".to_string()));
    }

    // 2. Verify password
    verify_password(&payload.password, &user_record.password_hash)?;

    // 3. Parse role
    let role: UserRole = user_record.role.parse().map_err(|_| {
        AppError::Internal(anyhow::anyhow!("Invalid role in database".to_string()))
    })?;

    // 4. Generate Tokens
    let config = state.config();
    let (access_token, refresh_token, expires_in) = create_jwt_pair(
        user_record.id,
        role.clone(),
        user_record.tenant_id,
        &config.jwt_secret,
        config.jwt_access_token_ttl_secs as u64,
        config.jwt_refresh_token_ttl_secs as u64,
    ).map_err(|e| AppError::Internal(anyhow::anyhow!(e)))?;

    // 5. Store Refresh Token
    let token_id = Uuid::now_v7();
    let expires_at = chrono::Utc::now() + chrono::Duration::seconds(config.jwt_refresh_token_ttl_secs as i64);
    
    use sha2::{Sha256, Digest};
    let mut hasher = Sha256::new();
    hasher.update(refresh_token.as_bytes());
    let token_hash = hex::encode(hasher.finalize());

    sqlx::query!(
        r#"
        INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
        VALUES ($1, $2, $3, $4)
        "#,
        token_id,
        user_record.id,
        token_hash,
        expires_at
    )
    .execute(pool)
    .await
    .map_err(AppError::Database)?;

    // 6. Update last_login_at (fire and forget / ignore error if it fails)
    let _ = sqlx::query!(
        "UPDATE users SET last_login_at = NOW() WHERE id = $1",
        user_record.id
    )
    .execute(pool)
    .await;

    // 7. Audit Log
    let _ = sqlx::query!(
        r#"
        INSERT INTO audit_logs (id, tenant_id, user_id, action, resource_type, resource_id)
        VALUES ($1, $2, $3, 'user_login', 'user', $3)
        "#,
        Uuid::now_v7(),
        user_record.tenant_id,
        user_record.id,
    )
    .execute(pool)
    .await;

    Ok(Json(LoginResponse {
        user: AuthUser {
            id: user_record.id,
            full_name: user_record.full_name,
            email: payload.email,
            role,
            tenant_id: user_record.tenant_id,
        },
        tokens: AuthTokens {
            access_token,
            refresh_token,
            token_type: "Bearer".to_string(),
            expires_in: expires_in as i64,
        },
    }))
}

fn verify_password(password: &str, hash: &str) -> AppResult<()> {
    let parsed_hash = PasswordHash::new(hash)
        .map_err(|_| AppError::Internal(anyhow::anyhow!("Invalid password hash format in DB".to_string())))?;
    
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed_hash)
        .map_err(|_| AppError::Unauthorized)
}
