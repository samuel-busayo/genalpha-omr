use axum::{extract::{State, Query}, Json};
use crate::{
    state::AppState, 
    error::AppResult, 
    middleware::auth::AuthUser,
    features::exams::dto::ExamListDto,
};

#[derive(Debug, serde::Deserialize)]
pub struct ListExamsParams {
    pub active_session_only: Option<bool>,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Query(params): Query<ListExamsParams>,
) -> AppResult<Json<Vec<ExamListDto>>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    let rows = sqlx::query!(
        r#"
        SELECT 
            e.id, 
            e.title, 
            e.session_id, 
            s.name as session_name,
            e.class_id, 
            c.name as class_name,
            e.subject_id, 
            sub.name as subject_name,
            e.question_count, 
            e.option_mode, 
            e.score_per_question::float8 as "score_per_question!",
            e.status, 
            e.created_at,
            e.exam_date,
            e.duration_mins,
            e.term
        FROM exams e
        JOIN academic_sessions s ON e.session_id = s.id
        JOIN classes c ON e.class_id = c.id
        JOIN subjects sub ON e.subject_id = sub.id
        WHERE e.tenant_id = $1
          AND ($2::boolean IS NOT TRUE OR s.is_active = true)
        ORDER BY e.created_at DESC
        "#,
        tenant_id,
        params.active_session_only
    )
    .fetch_all(db)
    .await?;

    let dtos = rows.into_iter().map(|r| ExamListDto {
        id: r.id,
        title: r.title,
        session_id: r.session_id,
        session_name: r.session_name,
        class_id: r.class_id,
        class_name: r.class_name,
        subject_id: r.subject_id,
        subject_name: r.subject_name,
        question_count: r.question_count,
        option_mode: r.option_mode,
        score_per_question: r.score_per_question,
        status: r.status,
        created_at: r.created_at,
        exam_date: Some(r.exam_date),
        duration_mins: r.duration_mins,
        term: r.term,
    }).collect();

    Ok(Json(dtos))
}
