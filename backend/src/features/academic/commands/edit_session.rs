use axum::{extract::{Path, State}, Json};
use uuid::Uuid;
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    features::academic::dto::{AcademicSessionDto, EditSessionRequest},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(session_id): Path<Uuid>,
    Json(payload): Json<EditSessionRequest>,
) -> AppResult<Json<AcademicSessionDto>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    let current_session = sqlx::query!(
        "SELECT id, is_active, status FROM academic_sessions WHERE id = $1 AND tenant_id = $2",
        session_id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    let current = current_session.ok_or(AppError::NotFound("Academic session not found".into()))?;

    sqlx::query!(
        "UPDATE academic_sessions SET name = $1, start_date = $2, end_date = $3, updated_at = NOW() WHERE id = $4 AND tenant_id = $5",
        payload.name,
        payload.start_date,
        payload.end_date,
        session_id,
        tenant_id
    )
    .execute(db)
    .await?;

    Ok(Json(AcademicSessionDto {
        id: session_id,
        name: payload.name,
        is_active: current.is_active,
        status: current.status,
        start_date: payload.start_date,
        end_date: payload.end_date,
    }))
}
