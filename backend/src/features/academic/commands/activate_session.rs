use axum::{
    extract::{Path, State},
    Json,
};
use uuid::Uuid;

use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    events::DomainEvent,
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(session_id): Path<Uuid>,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    // Start transaction
    let mut tx = db.begin().await?;

    // Check if session exists and is not archived
    let session_exists = sqlx::query_scalar!(
        "SELECT status FROM academic_sessions WHERE id = $1 AND tenant_id = $2",
        session_id,
        tenant_id
    )
    .fetch_optional(&mut *tx)
    .await?;

    match session_exists {
        Some(status) => {
            if status == "archived" {
                return Err(AppError::Validation("Cannot activate an archived session.".into()));
            }
        }
        None => return Err(AppError::NotFound("Session not found".into())),
    }

    // Deactivate all active sessions for this tenant
    sqlx::query!(
        "UPDATE academic_sessions SET is_active = false, status = 'draft' WHERE tenant_id = $1 AND is_active = true",
        tenant_id
    )
    .execute(&mut *tx)
    .await?;

    // Activate the target session
    sqlx::query!(
        "UPDATE academic_sessions SET is_active = true, status = 'active' WHERE id = $1 AND tenant_id = $2",
        session_id,
        tenant_id
    )
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    // Publish event
    state.event_bus().publish(DomainEvent::AcademicSessionActivated {
        tenant_id: tenant_id.expect("Tenant ID required"),
        session_id,
    });

    Ok(Json(serde_json::json!({"success": true, "message": "Session activated successfully"})))
}
