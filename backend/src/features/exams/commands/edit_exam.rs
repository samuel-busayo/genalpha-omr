use axum::{extract::{State, Path}, Json};
use uuid::Uuid;
use crate::{
    state::AppState, 
    error::{AppError, AppResult}, 
    middleware::auth::AuthUser,
    features::exams::dto::{UpdateExamRequest, ExamDto},
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateExamRequest>,
) -> AppResult<Json<ExamDto>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    // Verify session, class, subject exist and belong to the tenant
    let session_exists = sqlx::query!("SELECT id FROM academic_sessions WHERE id = $1 AND tenant_id = $2", payload.session_id, tenant_id)
        .fetch_optional(db).await?;
    if session_exists.is_none() {
        return Err(AppError::Validation("Academic session not found".to_string()));
    }

    let class_exists = sqlx::query!("SELECT id FROM classes WHERE id = $1 AND tenant_id = $2", payload.class_id, tenant_id)
        .fetch_optional(db).await?;
    if class_exists.is_none() {
        return Err(AppError::Validation("Class placement not found".to_string()));
    }

    let subject_exists = sqlx::query!("SELECT id FROM subjects WHERE id = $1 AND tenant_id = $2", payload.subject_id, tenant_id)
        .fetch_optional(db).await?;
    if subject_exists.is_none() {
        return Err(AppError::Validation("Subject not found".to_string()));
    }

    let exam_date_parsed = payload.exam_date.as_deref()
        .and_then(|d| chrono::NaiveDate::parse_from_str(d, "%Y-%m-%d").ok());

    let updated = sqlx::query!(
        r#"
        UPDATE exams
        SET 
            title = $1, 
            session_id = $2, 
            class_id = $3, 
            subject_id = $4, 
            question_count = $5, 
            option_mode = $6, 
            score_per_question = $7::float8::numeric, 
            instructions = $8,
            exam_date = $9,
            duration_mins = $10,
            term = $11,
            updated_at = NOW()
        WHERE id = $12 AND tenant_id = $13
        RETURNING answer_key, status, package_version, created_at, updated_at
        "#,
        payload.title.trim(),
        payload.session_id,
        payload.class_id,
        payload.subject_id,
        payload.question_count,
        payload.option_mode,
        payload.score_per_question,
        payload.instructions,
        exam_date_parsed,
        payload.duration_mins,
        payload.term,
        id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    match updated {
        Some(row) => Ok(Json(ExamDto {
            id,
            title: payload.title.trim().to_string(),
            session_id: payload.session_id,
            class_id: payload.class_id,
            subject_id: payload.subject_id,
            question_count: payload.question_count,
            option_mode: payload.option_mode,
            score_per_question: payload.score_per_question,
            answer_key: row.answer_key,
            status: row.status,
            instructions: payload.instructions,
            package_version: row.package_version,
            created_at: row.created_at,
            updated_at: row.updated_at,
            exam_date: Some(exam_date_parsed),
            duration_mins: payload.duration_mins,
            term: payload.term,
        })),
        None => Err(AppError::NotFound("Exam not found".to_string())),
    }
}
