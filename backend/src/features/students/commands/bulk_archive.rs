use axum::{extract::State, Json};
use crate::{
    middleware::auth::AuthUser,
    error::AppResult,
    features::students::dto::BulkActionRequest,
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<BulkActionRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    sqlx::query!(
        r#"
        UPDATE students
        SET status = 'archived', updated_at = NOW()
        WHERE tenant_id = $1 AND id = ANY($2)
        "#,
        tenant_id,
        &payload.student_ids
    )
    .execute(db)
    .await?;

    Ok(Json(serde_json::json!({ "success": true })))
}
