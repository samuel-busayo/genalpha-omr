use axum::{extract::State, Json};
use crate::{state::AppState, error::AppResult, middleware::auth::AuthUser};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    let subjects = sqlx::query!(
        r#"
        SELECT id, name, code, status
        FROM subjects
        WHERE tenant_id = $1
        ORDER BY name ASC
        "#,
        tenant_id
    )
    .fetch_all(db)
    .await?;

    let dto_list: Vec<serde_json::Value> = subjects
        .into_iter()
        .map(|r| {
            serde_json::json!({
                "id": r.id,
                "name": r.name,
                "code": r.code,
                "status": r.status,
            })
        })
        .collect();

    Ok(Json(serde_json::json!(dto_list)))
}
