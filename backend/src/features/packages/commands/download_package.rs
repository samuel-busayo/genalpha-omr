use axum::{extract::{State, Path}, Json};
use uuid::Uuid;
use crate::{
    state::AppState, 
    error::{AppError, AppResult}, 
    middleware::auth::AuthUser,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db();
    let tenant_id = user.claims.tenant_id;

    let pkg = sqlx::query!(
        "SELECT id, status FROM exam_packages WHERE id = $1 AND tenant_id = $2",
        id,
        tenant_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::NotFound("Package not found".into()))?;

    if pkg.status == "generated" {
        sqlx::query!(
            "UPDATE exam_packages SET status = 'downloaded', updated_at = NOW() WHERE id = $1",
            id
        )
        .execute(db)
        .await?;
    }

    Ok(Json(serde_json::json!({ "success": true, "message": "Package status updated to downloaded" })))
}
