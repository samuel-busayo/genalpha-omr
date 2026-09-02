use axum::{extract::{Path, State}, Json};
use uuid::Uuid;
use crate::{middleware::auth::AuthUser, error::{AppError, AppResult}, events::DomainEvent, state::AppState};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(result_package_id): Path<Uuid>,
) -> AppResult<Json<serde_json::Value>> {
    let db = state.db();

    sqlx::query!(
        "UPDATE result_packages SET status = 'published', published_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND tenant_id = $2 AND status = 'approved'",
        result_package_id, user.claims.tenant_id
    )
    .execute(db)
    .await?;

    state.event_bus().publish(DomainEvent::ResultsPublished {
        result_package_id,
        tenant_id: user.claims.tenant_id.expect("Tenant ID required"),
    });

    Ok(Json(serde_json::json!({ "status": "published" })))
}
