use axum::{extract::State, Json};
use uuid::Uuid;
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    features::users::dto::{CreateUserRequest, CreateUserResponse, UserDto},
    state::AppState,
};
use argon2::{
    password_hash::{rand_core::OsRng, PasswordHasher, SaltString},
    Argon2,
};
use rand::distributions::{Alphanumeric, DistString};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<CreateUserRequest>,
) -> AppResult<Json<CreateUserResponse>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    // Check if email already registered within this tenant context
    let email_taken = sqlx::query!(
        "SELECT id FROM users WHERE email = $1 AND tenant_id = $2",
        payload.email.trim(),
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    if email_taken.is_some() {
        return Err(AppError::Validation("Email address is already in use".to_string()));
    }

    // Generate a random temporary password (alphanumeric 8-char code)
    let temp_password = format!("Temp@{}", Alphanumeric.sample_string(&mut rand::thread_rng(), 6));

    // Hash it
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    let password_hash = argon2
        .hash_password(temp_password.as_bytes(), &salt)
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Failed to hash password: {}", e)))?
        .to_string();

    let user_id = Uuid::new_v4();

    sqlx::query!(
        r#"
        INSERT INTO users (id, tenant_id, email, password_hash, full_name, role, is_active)
        VALUES ($1, $2, $3, $4, $5, $6, true)
        "#,
        user_id,
        tenant_id,
        payload.email.trim(),
        password_hash,
        payload.full_name.trim(),
        payload.role
    )
    .execute(db)
    .await?;

    Ok(Json(CreateUserResponse {
        user: UserDto {
            id: user_id,
            email: payload.email.trim().to_string(),
            full_name: payload.full_name.trim().to_string(),
            role: payload.role,
            is_active: true,
        },
        temp_password,
    }))
}
