use axum::{extract::State, Json};
use uuid::Uuid;
use crate::{
    state::AppState, 
    error::{AppError, AppResult}, 
    middleware::auth::AuthUser,
    features::exams::dto::{CreateExamRequest, ExamDto},
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<CreateExamRequest>,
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

    let exam_id = Uuid::new_v4();
    let exam_date_parsed = payload.exam_date.as_deref()
        .and_then(|d| chrono::NaiveDate::parse_from_str(d, "%Y-%m-%d").ok());

    sqlx::query!(
        r#"
        INSERT INTO exams (
            id, tenant_id, session_id, class_id, subject_id, 
            title, question_count, option_mode, score_per_question, 
            answer_key, qr_configuration, instructions, status, package_version,
            exam_date, duration_mins, term
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::float8::numeric, '{}'::jsonb, '{}'::jsonb, $10, 'draft', 1, $11, $12, $13)
        "#,
        exam_id,
        tenant_id,
        payload.session_id,
        payload.class_id,
        payload.subject_id,
        payload.title.trim(),
        payload.question_count,
        payload.option_mode,
        payload.score_per_question,
        payload.instructions,
        exam_date_parsed,
        payload.duration_mins,
        payload.term
    )
    .execute(db)
    .await?;

    let now = chrono::Utc::now();
    Ok(Json(ExamDto {
        id: exam_id,
        title: payload.title.trim().to_string(),
        session_id: payload.session_id,
        class_id: payload.class_id,
        subject_id: payload.subject_id,
        question_count: payload.question_count,
        option_mode: payload.option_mode,
        score_per_question: payload.score_per_question,
        answer_key: serde_json::json!({}),
        status: "draft".to_string(),
        instructions: payload.instructions,
        package_version: 1,
        created_at: now,
        updated_at: now,
        exam_date: Some(exam_date_parsed),
        duration_mins: payload.duration_mins,
        term: payload.term,
    }))
}
