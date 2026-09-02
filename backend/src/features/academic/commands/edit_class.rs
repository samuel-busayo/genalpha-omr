use axum::{extract::{Path, State}, Json};
use uuid::Uuid;
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    features::academic::dto::{ClassDto, EditClassRequest},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(class_id): Path<Uuid>,
    Json(payload): Json<EditClassRequest>,
) -> AppResult<Json<ClassDto>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    let class_exists = sqlx::query!(
        "SELECT status FROM classes WHERE id = $1 AND tenant_id = $2",
        class_id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    let current = class_exists.ok_or(AppError::NotFound("Class not found".into()))?;
    let arms = payload.arms.unwrap_or_default();

    sqlx::query!(
        "UPDATE classes SET name = $1, arms = $2, updated_at = NOW() WHERE id = $3 AND tenant_id = $4",
        payload.name,
        &arms,
        class_id,
        tenant_id
    )
    .execute(db)
    .await?;

    Ok(Json(ClassDto {
        id: class_id,
        name: payload.name,
        arms,
        status: current.status,
    }))
}
