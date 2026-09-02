use axum::{extract::{State, Path}, Json};
use crate::{
    state::AppState, 
    error::{AppError, AppResult}, 
    middleware::auth::AuthUser,
};
use serde::Serialize;
use uuid::Uuid;
use chrono::{DateTime, Utc};

#[derive(Serialize)]
pub struct PackageDetailDto {
    pub id: Uuid,
    pub exam_title: String,
    pub version: i32,
    pub status: String,
    pub hash: String,
    pub signature: String,
    pub created_at: DateTime<Utc>,
    pub student_count: i64,
    pub file_url: String,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<PackageDetailDto>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    let row = sqlx::query!(
        r#"
        SELECT 
            ep.id,
            e.title as exam_title,
            ep.version,
            ep.status,
            ep.package_hash,
            ep.digital_signature,
            ep.created_at,
            ep.file_url,
            (SELECT COUNT(*) FROM students s WHERE s.class_id = e.class_id AND s.tenant_id = ep.tenant_id AND s.status = 'active') as "student_count!"
        FROM exam_packages ep
        JOIN exams e ON ep.exam_id = e.id
        WHERE ep.id = $1 AND ep.tenant_id = $2
        "#,
        id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    let r = match row {
        Some(val) => val,
        None => return Err(AppError::NotFound("Package not found".to_string())),
    };

    Ok(Json(PackageDetailDto {
        id: r.id,
        exam_title: r.exam_title,
        version: r.version,
        status: r.status,
        hash: r.package_hash.unwrap_or_default(),
        signature: r.digital_signature.unwrap_or_default(),
        created_at: r.created_at,
        student_count: r.student_count,
        file_url: r.file_url.unwrap_or_default(),
    }))
}
