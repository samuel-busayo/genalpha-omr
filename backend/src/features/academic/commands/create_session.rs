use axum::{extract::State, Json};
use chrono::Utc;
use serde_json::json;
use uuid::Uuid;

use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    events::DomainEvent,
    features::academic::dto::{AcademicSessionDto, CreateSessionRequest},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<CreateSessionRequest>,
) -> AppResult<Json<AcademicSessionDto>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    // Enforce uniqueness for session name within tenant
    let existing = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM academic_sessions WHERE tenant_id = $1 AND name = $2",
        tenant_id,
        payload.name
    )
    .fetch_one(db)
    .await?;

    if existing.unwrap_or(0) > 0 {
        return Err(AppError::Validation(format!(
            "Session '{}' already exists for this school.",
            payload.name
        )));
    }

    let session_id = Uuid::new_v4();

    sqlx::query!(
        r#"
        INSERT INTO academic_sessions (id, tenant_id, name, is_active, status, start_date, end_date)
        VALUES ($1, $2, $3, false, 'draft', $4, $5)
        "#,
        session_id,
        tenant_id.expect("Tenant ID required"),
        payload.name,
        payload.start_date,
        payload.end_date
    )
    .execute(db)
    .await?;

    // Publish event
    state.event_bus().publish(DomainEvent::AcademicSessionCreated {
        session_id,
        tenant_id: tenant_id.expect("Tenant ID required"),
    });

    Ok(Json(AcademicSessionDto {
        id: session_id,
        name: payload.name,
        is_active: false,
        status: "draft".to_string(),
        start_date: payload.start_date,
        end_date: payload.end_date,
    }))
}
