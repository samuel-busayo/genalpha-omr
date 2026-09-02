use axum::{extract::State, Json};
use crate::{
    state::AppState, 
    error::AppResult, 
    middleware::auth::AuthUser,
};
use serde::Serialize;
use uuid::Uuid;
use chrono::{DateTime, Utc};

#[derive(Serialize)]
pub struct PackageListDto {
    pub id: Uuid,
    pub exam_title: String,
    pub version: i32,
    pub status: String,
    pub created_at: DateTime<Utc>,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<Vec<PackageListDto>>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    let rows = sqlx::query!(
        r#"
        SELECT 
            ep.id,
            e.title as exam_title,
            ep.version,
            ep.status,
            ep.created_at
        FROM exam_packages ep
        JOIN exams e ON ep.exam_id = e.id
        WHERE ep.tenant_id = $1
        ORDER BY ep.created_at DESC
        "#,
        tenant_id
    )
    .fetch_all(db)
    .await?;

    let dtos = rows.into_iter().map(|r| PackageListDto {
        id: r.id,
        exam_title: r.exam_title,
        version: r.version,
        status: r.status,
        created_at: r.created_at,
    }).collect();

    Ok(Json(dtos))
}
