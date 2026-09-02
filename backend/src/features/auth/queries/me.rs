use axum::{extract::State, Json};
use serde::Serialize;
use crate::{
    error::{AppError, AppResult},
    middleware::auth::AuthUser,
    state::AppState,
};

#[derive(Serialize)]
pub struct UserMeResponse {
    pub id: uuid::Uuid,
    pub email: String,
    pub full_name: String,
    pub role: String,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<UserMeResponse>> {
    let pool = state.db();
    let user_record = sqlx::query!(
        r#"
        SELECT id, email, full_name, role
        FROM users
        WHERE id = $1
        "#,
        user.claims.sub
    )
    .fetch_optional(pool)
    .await
    .map_err(AppError::Database)?;

    let record = user_record.ok_or(AppError::Unauthorized)?;

    Ok(Json(UserMeResponse {
        id: record.id,
        email: record.email,
        full_name: record.full_name,
        role: record.role,
    }))
}
