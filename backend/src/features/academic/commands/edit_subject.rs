use axum::{extract::{Path, State}, Json};
use uuid::Uuid;
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    features::academic::dto::{SubjectDto, EditSubjectRequest},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(subject_id): Path<Uuid>,
    Json(payload): Json<EditSubjectRequest>,
) -> AppResult<Json<SubjectDto>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    let subject_exists = sqlx::query!(
        "SELECT status FROM subjects WHERE id = $1 AND tenant_id = $2",
        subject_id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    let current = subject_exists.ok_or(AppError::NotFound("Subject not found".into()))?;

    sqlx::query!(
        "UPDATE subjects SET name = $1, code = $2, updated_at = NOW() WHERE id = $3 AND tenant_id = $4",
        payload.name,
        payload.code,
        subject_id,
        tenant_id
    )
    .execute(db)
    .await?;

    Ok(Json(SubjectDto {
        id: subject_id,
        name: payload.name,
        code: payload.code,
        status: current.status,
    }))
}
