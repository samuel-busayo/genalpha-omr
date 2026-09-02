use axum::{extract::{State, Path}, Json};
use uuid::Uuid;
use crate::{
    state::AppState, 
    error::{AppError, AppResult}, 
    middleware::auth::AuthUser,
    features::exams::dto::ExamDto,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ExamDto>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    let r = sqlx::query!(
        r#"
        SELECT 
            id, 
            title, 
            session_id, 
            class_id, 
            subject_id, 
            question_count, 
            option_mode, 
            score_per_question::float8 as "score_per_question!", 
            answer_key, 
            status, 
            instructions, 
            package_version, 
            created_at, 
            updated_at,
            exam_date,
            duration_mins,
            term
        FROM exams
        WHERE id = $1 AND tenant_id = $2
        "#,
        id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    match r {
        Some(row) => Ok(Json(ExamDto {
            id: row.id,
            title: row.title,
            session_id: row.session_id,
            class_id: row.class_id,
            subject_id: row.subject_id,
            question_count: row.question_count,
            option_mode: row.option_mode,
            score_per_question: row.score_per_question,
            answer_key: row.answer_key,
            status: row.status,
            instructions: row.instructions,
            package_version: row.package_version,
            created_at: row.created_at,
            updated_at: row.updated_at,
            exam_date: Some(row.exam_date),
            duration_mins: row.duration_mins,
            term: row.term,
        })),
        None => Err(AppError::NotFound("Exam not found".to_string())),
    }
}
