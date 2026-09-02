use axum::{extract::State, Json};
use serde::{Deserialize, Serialize};
use crate::{
    error::{AppError, AppResult},
    middleware::auth::AuthUser,
    state::AppState,
};
use argon2::{
    password_hash::{rand_core::OsRng, PasswordHasher, SaltString},
    Argon2,
};
use validator::Validate;

#[derive(Deserialize, Validate)]
pub struct UpdateProfileRequest {
    #[validate(length(min = 2, message = "Name must be at least 2 characters"))]
    pub name: String,
    #[validate(email(message = "Invalid email format"))]
    pub email: String,
    pub password: Option<String>,
}

#[derive(Serialize)]
pub struct UpdateProfileResponse {
    pub success: bool,
    pub user: crate::features::auth::dto::AuthUser,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<UpdateProfileRequest>,
) -> AppResult<Json<UpdateProfileResponse>> {
    payload.validate().map_err(|e| AppError::Validation(e.to_string()))?;
    
    let pool = state.db();

    // Check if email is already taken by another user in the same tenant
    let email_taken = sqlx::query!(
        r#"
        SELECT id FROM users
        WHERE email = $1 AND tenant_id = $2 AND id != $3
        "#,
        payload.email,
        user.claims.tenant_id,
        user.claims.sub
    )
    .fetch_optional(pool)
    .await
    .map_err(AppError::Database)?;

    if email_taken.is_some() {
        return Err(AppError::Validation("Email address is already in use".to_string()));
    }

    if let Some(new_password) = payload.password.filter(|p| !p.trim().is_empty()) {
        // Hash the new password
        let salt = SaltString::generate(&mut OsRng);
        let argon2 = Argon2::default();
        let password_hash = argon2
            .hash_password(new_password.as_bytes(), &salt)
            .map_err(|e| AppError::Internal(anyhow::anyhow!("Failed to hash password: {}", e)))?
            .to_string();

        sqlx::query!(
            r#"
            UPDATE users
            SET full_name = $1, email = $2, password_hash = $3, updated_at = NOW()
            WHERE id = $4
            "#,
            payload.name,
            payload.email,
            password_hash,
            user.claims.sub
        )
        .execute(pool)
        .await
        .map_err(AppError::Database)?;
    } else {
        sqlx::query!(
            r#"
            UPDATE users
            SET full_name = $1, email = $2, updated_at = NOW()
            WHERE id = $3
            "#,
            payload.name,
            payload.email,
            user.claims.sub
        )
        .execute(pool)
        .await
        .map_err(AppError::Database)?;
    };

    // Query the updated user details
    let updated_user = sqlx::query!(
        r#"
        SELECT id, full_name, email, role, tenant_id
        FROM users
        WHERE id = $1
        "#,
        user.claims.sub
    )
    .fetch_one(pool)
    .await
    .map_err(AppError::Database)?;

    let parsed_role: crate::middleware::auth::UserRole = updated_user.role.parse().map_err(|_| {
        AppError::Internal(anyhow::anyhow!("Invalid role in database".to_string()))
    })?;

    Ok(Json(UpdateProfileResponse {
        success: true,
        user: crate::features::auth::dto::AuthUser {
            id: updated_user.id,
            full_name: updated_user.full_name,
            email: updated_user.email,
            role: parsed_role,
            tenant_id: updated_user.tenant_id,
        },
    }))
}
