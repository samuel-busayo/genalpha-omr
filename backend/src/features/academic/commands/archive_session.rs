use axum::{extract::{Path, State}, Json};
use uuid::Uuid;
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(session_id): Path<Uuid>,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    let result = sqlx::query!(
        "UPDATE academic_sessions SET is_active = false, status = 'archived', updated_at = NOW() WHERE id = $1 AND tenant_id = $2",
        session_id,
        tenant_id
    )
    .execute(db)
    .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound("Academic session not found".into()));
    }

    Ok(Json(serde_json::json!({ "success": true })))
}
