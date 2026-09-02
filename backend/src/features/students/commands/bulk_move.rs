use axum::{extract::State, Json};
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    features::students::dto::BulkMoveRequest,
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<BulkMoveRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    // Verify class exists and belongs to tenant
    let class_exists = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM classes WHERE id = $1 AND tenant_id = $2",
        payload.to_class_id,
        tenant_id
    )
    .fetch_one(db)
    .await?;

    if class_exists.unwrap_or(0) == 0 {
        return Err(AppError::Validation("Invalid destination class specified.".into()));
    }

    sqlx::query!(
        r#"
        UPDATE students
        SET class_id = $1, arm = NULL, updated_at = NOW()
        WHERE tenant_id = $2 AND id = ANY($3)
        "#,
        payload.to_class_id,
        tenant_id,
        &payload.student_ids
    )
    .execute(db)
    .await?;

    Ok(Json(serde_json::json!({ "success": true })))
}
