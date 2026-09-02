use axum::{
    extract::{Path, State},
    Json,
};
use uuid::Uuid;

use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    events::DomainEvent,
    features::exams::dto::{ValidateExamResponse, ValidationChecklist},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(exam_id): Path<Uuid>,
) -> AppResult<Json<ValidateExamResponse>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    // 1. Fetch Exam
    let exam = sqlx::query!(
        "SELECT session_id, class_id, subject_id, question_count, answer_key FROM exams WHERE id = $1 AND tenant_id = $2",
        exam_id,
        tenant_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::NotFound("Exam not found".into()))?;

    // 2. Perform Checks
    let mut checklist = ValidationChecklist {
        session_valid: false,
        subject_valid: false,
        class_valid: false,
        students_available: false,
        answer_key_ready: false,
        question_configuration_valid: true, // simplified for now
        all_passed: false,
    };

    // Session valid?
    let session_active = sqlx::query_scalar!(
        "SELECT is_active FROM academic_sessions WHERE id = $1 AND tenant_id = $2",
        exam.session_id,
        tenant_id
    )
    .fetch_one(db)
    .await
    .unwrap_or(false);
    
    checklist.session_valid = session_active;

    // Class and Students valid?
    let student_count = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM students WHERE class_id = $1 AND tenant_id = $2 AND status != 'soft_deleted'",
        exam.class_id,
        tenant_id
    )
    .fetch_one(db)
    .await
    .unwrap_or(Some(0));

    if student_count.unwrap_or(0) > 0 {
        checklist.class_valid = true;
        checklist.students_available = true;
    }

    // Subject valid?
    let subject_assigned = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM subject_assignments WHERE class_id = $1 AND subject_id = $2",
        exam.class_id,
        exam.subject_id
    )
    .fetch_one(db)
    .await
    .unwrap_or(Some(0));

    checklist.subject_valid = subject_assigned.unwrap_or(0) > 0;

    // Answer Key Ready?
    let ak_obj = exam.answer_key.as_object();
    if let Some(ak) = ak_obj {
        // Must have exactly `question_count` entries
        if ak.len() == exam.question_count as usize {
            checklist.answer_key_ready = true;
        }
    }

    // 3. Evaluate Status
    checklist.all_passed = checklist.session_valid
        && checklist.subject_valid
        && checklist.class_valid
        && checklist.students_available
        && checklist.answer_key_ready
        && checklist.question_configuration_valid;

    let new_status = if checklist.all_passed {
        "ready".to_string()
    } else {
        "draft".to_string()
    };

    // 4. Update Exam if status changed
    sqlx::query!(
        "UPDATE exams SET status = $1 WHERE id = $2",
        new_status,
        exam_id
    )
    .execute(db)
    .await?;

    if checklist.all_passed {
        state.event_bus().publish(DomainEvent::ExamReady {
            tenant_id: tenant_id.expect("Tenant ID required"),
            exam_id,
        });
    }

    Ok(Json(ValidateExamResponse {
        checklist,
        new_status,
    }))
}
