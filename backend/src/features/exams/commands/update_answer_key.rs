use axum::{extract::{State, Path}, Json};
use uuid::Uuid;
use crate::{
    state::AppState, 
    error::{AppError, AppResult}, 
    middleware::auth::AuthUser,
    features::exams::dto::{UpdateAnswerKeyRequest, ExamDto},
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateAnswerKeyRequest>,
) -> AppResult<Json<ExamDto>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    // Verify exam belongs to tenant and get its basic properties (cast DECIMAL to float8)
    let exam = sqlx::query!(
        r#"
        SELECT id, title, session_id, class_id, subject_id, question_count, option_mode, score_per_question::float8 as "score_per_question!", instructions, status, package_version, created_at, exam_date, duration_mins, term
        FROM exams
        WHERE id = $1 AND tenant_id = $2
        "#,
        id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    let row = match exam {
        Some(r) => r,
        None => return Err(AppError::NotFound("Exam not found".to_string())),
    };

    // Update the answer key and set status to "ready" once answer key is defined
    let new_status = if row.status == "draft" { "ready" } else { &row.status };

    let updated = sqlx::query!(
        r#"
        UPDATE exams
        SET 
            answer_key = $1, 
            status = $2,
            updated_at = NOW()
        WHERE id = $3 AND tenant_id = $4
        RETURNING updated_at
        "#,
        payload.answer_key,
        new_status,
        id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    let updated_row = match updated {
        Some(r) => r,
        None => return Err(AppError::NotFound("Failed to update answer key".to_string())),
    };

    Ok(Json(ExamDto {
        id,
        title: row.title,
        session_id: row.session_id,
        class_id: row.class_id,
        subject_id: row.subject_id,
        question_count: row.question_count,
        option_mode: row.option_mode,
        score_per_question: row.score_per_question,
        answer_key: payload.answer_key,
        status: new_status.to_string(),
        instructions: row.instructions,
        package_version: row.package_version,
        created_at: row.created_at,
        updated_at: updated_row.updated_at,
        exam_date: Some(row.exam_date),
        duration_mins: row.duration_mins,
        term: row.term,
    }))
}
