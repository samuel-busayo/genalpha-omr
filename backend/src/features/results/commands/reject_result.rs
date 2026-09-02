use axum::{extract::{Path, State}, Json};
use serde::Deserialize;
use uuid::Uuid;
use crate::{middleware::auth::AuthUser, error::{AppError, AppResult}, events::DomainEvent, state::AppState};

#[derive(Deserialize)]
pub struct RejectBody { pub reason: String }

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(result_package_id): Path<Uuid>,
    Json(body): Json<RejectBody>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db();

    sqlx::query!(
        "UPDATE result_packages SET status = 'rejected', rejected_reason = $1, updated_at = NOW()
         WHERE id = $2 AND tenant_id = $3",
        body.reason, result_package_id, user.claims.tenant_id
    )
    .execute(db)
    .await?;

    state.event_bus().publish(DomainEvent::ResultsRejected {
        result_package_id,
        reason: body.reason,
    });

    Ok(Json(serde_json::json!({ "status": "rejected" })))
}
