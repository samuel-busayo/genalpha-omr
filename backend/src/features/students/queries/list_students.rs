use axum::{extract::{State, Query}, Json};
use crate::{state::AppState, error::AppResult, middleware::auth::AuthUser};
use serde::Deserialize;

#[derive(Deserialize)]
pub struct ListStudentsParams {
    pub q: Option<String>,
    pub class_id: Option<uuid::Uuid>,
    pub status: Option<String>,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Query(params): Query<ListStudentsParams>,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    // Default status to active if not specified
    let status_filter = params.status.unwrap_or_else(|| "active".to_string());
    let q_pattern = params.q.map(|q| format!("%{}%", q.to_lowercase()));
    
    let students = sqlx::query!(
        r#"
        SELECT s.id, s.omr_id, s.full_name, s.admission_number, s.gender, s.class_id, c.name as class_name, s.arm, s.status, s.notes, s.created_at
        FROM students s
        JOIN classes c ON s.class_id = c.id
        WHERE s.tenant_id = $1 
          AND s.status = $2
          AND ($3::uuid IS NULL OR s.class_id = $3)
          AND ($4::text IS NULL OR LOWER(s.full_name) LIKE $4 OR LOWER(s.omr_id) LIKE $4 OR LOWER(s.admission_number) LIKE $4)
        ORDER BY s.created_at DESC
        "#,
        tenant_id,
        status_filter,
        params.class_id,
        q_pattern
    )
    .fetch_all(db)
    .await?;

    let list: Vec<serde_json::Value> = students.into_iter().map(|r| {
        serde_json::json!({
            "id": r.id,
            "omr_id": r.omr_id,
            "full_name": r.full_name,
            "admission_number": r.admission_number,
            "gender": r.gender,
            "class_id": r.class_id,
            "class_name": r.class_name,
            "arm": r.arm,
            "status": r.status,
            "notes": r.notes,
            "created_at": r.created_at,
        })
    }).collect();

    Ok(Json(serde_json::json!(list)))
}
