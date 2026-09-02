use axum::{extract::State, Json};
use crate::{state::AppState, error::AppResult, middleware::auth::AuthUser};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    let sessions = sqlx::query!(
        r#"
        SELECT id, name, is_active, status, start_date, end_date
        FROM academic_sessions
        WHERE tenant_id = $1
        ORDER BY start_date DESC
        "#,
        tenant_id
    )
    .fetch_all(db)
    .await?;

    let dto_list: Vec<serde_json::Value> = sessions
        .into_iter()
        .map(|r| {
            serde_json::json!({
                "id": r.id,
                "name": r.name,
                "is_active": r.is_active,
                "status": r.status,
                "start_date": r.start_date,
                "end_date": r.end_date,
            })
        })
        .collect();

    Ok(Json(serde_json::json!(dto_list)))
}
