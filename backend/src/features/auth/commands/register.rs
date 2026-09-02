//! Register School Command
//!
//! Handles the creation of a new school (tenant) and its initial administrator.

use argon2::{
    password_hash::{rand_core::OsRng, PasswordHasher, SaltString},
    Argon2,
};
use axum::{extract::State, Json};
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    events::DomainEvent,
    features::auth::dto::{AuthTokens, AuthUser, LoginResponse, RegisterRequest},
    middleware::auth::{create_jwt_pair, UserRole},
    state::AppState,
};

/// Handles the POST /api/v1/auth/register route.
pub async fn handle(
    State(state): State<AppState>,
    Json(payload): Json<RegisterRequest>,
) -> AppResult<Json<LoginResponse>> {
    let pool = state.db();

    // 1. Validate duplicates (Slug and Email)
    validate_duplicates(pool, &payload.slug, &payload.email).await?;

    // 2. Hash Password
    let password_hash = hash_password(&payload.password)?;

    let tenant_id = Uuid::now_v7();
    let admin_id = Uuid::now_v7();

    // 3. Database Transaction
    let mut tx = pool.begin().await.map_err(AppError::Database)?;

    // 3a. Create Tenant
    sqlx::query!(
        r#"
        INSERT INTO tenants (id, name, slug, contact_email, plan, is_active)
        VALUES ($1, $2, $3, $4, 'free', true)
        "#,
        tenant_id,
        payload.school_name,
        payload.slug,
        payload.contact_email,
    )
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    // 3b. Create Admin User
    sqlx::query!(
        r#"
        INSERT INTO users (id, tenant_id, email, password_hash, full_name, role, is_active)
        VALUES ($1, $2, $3, $4, $5, 'admin', true)
        "#,
        admin_id,
        tenant_id,
        payload.email,
        password_hash,
        payload.full_name,
    )
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    // 3c. Initial Audit Log
    sqlx::query!(
        r#"
        INSERT INTO audit_logs (id, tenant_id, user_id, action, resource_type, resource_id)
        VALUES ($1, $2, $3, 'school_registered', 'tenant', $2)
        "#,
        Uuid::now_v7(),
        tenant_id,
        admin_id,
    )
    .execute(&mut *tx)
    .await
    .map_err(AppError::Database)?;

    // Commit Transaction
    tx.commit().await.map_err(AppError::Database)?;

    // 4. Emit Domain Event
    // This will trigger the notification worker to send the Welcome Email
    // and the tenant setup worker to provision default classes/subjects if needed.
    let event_bus = state.event_bus();
    event_bus.publish(DomainEvent::SchoolRegistered {
        tenant_id,
        admin_id,
    });

    // 5. Generate Initial Tokens to automatically log them in
    let config = state.config();
    let (access_token, refresh_token, expires_in) = create_jwt_pair(
        admin_id,
        UserRole::Admin,
        Some(tenant_id),
        &config.jwt_secret,
        config.jwt_access_token_ttl_secs as u64,
        config.jwt_refresh_token_ttl_secs as u64,
    ).map_err(|e| AppError::Internal(anyhow::anyhow!(e)))?;

    // Store refresh token
    let token_id = Uuid::now_v7();
    let expires_at = chrono::Utc::now() + chrono::Duration::seconds(config.jwt_refresh_token_ttl_secs as i64);
    
    // Hash the refresh token before storing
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
        admin_id,
        token_hash,
        expires_at
    )
    .execute(pool)
    .await
    .map_err(AppError::Database)?;

    let response = LoginResponse {
        user: AuthUser {
            id: admin_id,
            full_name: payload.full_name,
            email: payload.email,
            role: UserRole::Admin,
            tenant_id: Some(tenant_id),
        },
        tokens: AuthTokens {
            access_token,
            refresh_token,
            token_type: "Bearer".to_string(),
            expires_in: expires_in as i64,
        },
    };

    Ok(Json(response))
}

async fn validate_duplicates(pool: &PgPool, slug: &str, email: &str) -> AppResult<()> {
    let slug_exists = sqlx::query_scalar!(
        "SELECT EXISTS(SELECT 1 FROM tenants WHERE slug = $1)",
        slug
    )
    .fetch_one(pool)
    .await
    .unwrap_or(Some(false))
    .unwrap_or(false);

    if slug_exists {
        return Err(AppError::Validation("Workspace URL is already taken".to_string()));
    }

    let email_exists = sqlx::query_scalar!(
        "SELECT EXISTS(SELECT 1 FROM users WHERE email = $1)",
        email
    )
    .fetch_one(pool)
    .await
    .unwrap_or(Some(false))
    .unwrap_or(false);

    if email_exists {
        return Err(AppError::Validation("Email address is already registered".to_string()));
    }

    Ok(())
}

fn hash_password(password: &str) -> AppResult<String> {
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    let password_hash = argon2
        .hash_password(password.as_bytes(), &salt)
        .map_err(|_| AppError::Internal(anyhow::anyhow!("Failed to hash password".to_string())))?
        .to_string();
    Ok(password_hash)
}
