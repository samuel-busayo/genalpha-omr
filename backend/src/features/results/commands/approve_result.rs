use axum::{extract::{Path, State}, Json};
use uuid::Uuid;
use crate::{middleware::auth::AuthUser, error::{AppError, AppResult}, events::DomainEvent, state::AppState};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(result_package_id): Path<Uuid>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db();
    let tenant_id = user.claims.tenant_id;

    // Fetch the package and verify ownership
    let pkg = sqlx::query!(
        "SELECT id, exam_id, status FROM result_packages WHERE id = $1 AND tenant_id = $2",
        result_package_id, tenant_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::NotFound("Result package not found".into()))?;

    if !["verified", "validated", "awaiting_approval"].contains(&pkg.status.as_str()) {
        return Err(AppError::BadRequest(format!("Cannot approve package in '{}' status", pkg.status)));
    }

    sqlx::query!(
        "UPDATE result_packages SET status = 'approved', approved_by = $1, approved_at = NOW(), updated_at = NOW()
         WHERE id = $2",
        user.claims.sub, result_package_id
    )
    .execute(db)
    .await?;

    state.event_bus().publish(DomainEvent::ResultsApproved {
        result_package_id,
        exam_id: pkg.exam_id,
        approved_by: user.claims.sub,
    });

    Ok(Json(serde_json::json!({ "status": "approved" })))
}
