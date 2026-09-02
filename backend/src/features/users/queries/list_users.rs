use axum::{extract::{State, Query}, Json};
use crate::{state::AppState, error::AppResult, middleware::auth::AuthUser, features::users::dto::UserDto};
use serde::Deserialize;

#[derive(Deserialize)]
pub struct ListUsersParams {
    pub role: Option<String>,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Query(params): Query<ListUsersParams>,
) -> AppResult<Json<Vec<UserDto>>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    let users = sqlx::query!(
        r#"
        SELECT id, email, full_name, role, is_active
        FROM users
        WHERE tenant_id = $1 AND ($2::text IS NULL OR role = $2)
        ORDER BY created_at DESC
        "#,
        tenant_id,
        params.role
    )
    .fetch_all(db)
    .await?;

    let dtos = users.into_iter().map(|r| UserDto {
        id: r.id,
        email: r.email,
        full_name: r.full_name,
        role: r.role,
        is_active: r.is_active,
    }).collect();

    Ok(Json(dtos))
}
