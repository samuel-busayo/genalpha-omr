use axum::{extract::{Path, State}, Json};
use uuid::Uuid;
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    features::academic::dto::AssignSubjectsRequest,
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(class_id): Path<Uuid>,
    Json(payload): Json<AssignSubjectsRequest>,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    let mut tx = db.begin().await?;

    let class_exists = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM classes WHERE id = $1 AND tenant_id = $2",
        class_id,
        tenant_id
    )
    .fetch_one(&mut *tx)
    .await?;

    if class_exists.unwrap_or(0) == 0 {
        return Err(AppError::NotFound("Class not found".into()));
    }

    sqlx::query!(
        "DELETE FROM subject_assignments WHERE class_id = $1",
        class_id
    )
    .execute(&mut *tx)
    .await?;

    for subject_id in payload.subject_ids {
        let subject_exists = sqlx::query_scalar!(
            "SELECT COUNT(*) FROM subjects WHERE id = $1 AND tenant_id = $2",
            subject_id,
            tenant_id
        )
        .fetch_one(&mut *tx)
        .await?;

        if subject_exists.unwrap_or(0) == 0 {
            return Err(AppError::NotFound(format!("Subject '{}' not found", subject_id)));
        }

        sqlx::query!(
            "INSERT INTO subject_assignments (class_id, subject_id) VALUES ($1, $2)",
            class_id,
            subject_id
        )
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;

    Ok(Json(serde_json::json!({ "success": true })))
}
