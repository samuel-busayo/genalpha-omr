use axum::{extract::State, Json};
use crate::{state::AppState, error::AppResult, middleware::auth::AuthUser};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    let classes = sqlx::query!(
        r#"
        SELECT id, name, arms, status
        FROM classes
        WHERE tenant_id = $1
        ORDER BY name ASC
        "#,
        tenant_id
    )
    .fetch_all(db)
    .await?;

    let mut dto_list = Vec::new();
    for r in classes {
        let subject_ids = sqlx::query_scalar!(
            "SELECT subject_id FROM subject_assignments WHERE class_id = $1",
            r.id
        )
        .fetch_all(db)
        .await?;

        dto_list.push(serde_json::json!({
            "id": r.id,
            "name": r.name,
            "arms": r.arms.unwrap_or_default(),
            "status": r.status,
            "subject_ids": subject_ids
        }));
    }

    Ok(Json(serde_json::json!(dto_list)))
}
