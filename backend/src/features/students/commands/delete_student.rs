use axum::{extract::{State, Path}, Json};
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<uuid::Uuid>,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    let deleted = sqlx::query!(
        r#"
        DELETE FROM students
        WHERE id = $1 AND tenant_id = $2
        RETURNING id
        "#,
        id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    if deleted.is_none() {
        return Err(AppError::NotFound("Student not found".to_string()));
    }

    Ok(Json(serde_json::json!({ "success": true })))
}
