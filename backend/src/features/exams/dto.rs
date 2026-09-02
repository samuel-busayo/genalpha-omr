use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

// ── Requests ─────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreateExamRequest {
    #[validate(length(min = 3, message = "Title must be at least 3 characters"))]
    pub title: String,
    pub session_id: Uuid,
    pub class_id: Uuid,
    pub subject_id: Uuid,
    #[validate(range(min = 5, max = 100, message = "Question count must be between 5 and 100"))]
    pub question_count: i32,
    pub option_mode: String,
    pub score_per_question: f64,
    pub instructions: Option<String>,
    pub exam_date: Option<String>,
    pub duration_mins: Option<i32>,
    pub term: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateAnswerKeyRequest {
    pub answer_key: serde_json::Value,
}

// ── Responses ────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct ExamDto {
    pub id: Uuid,
    pub title: String,
    pub session_id: Uuid,
    pub class_id: Uuid,
    pub subject_id: Uuid,
    pub question_count: i32,
    pub option_mode: String,
    pub score_per_question: f64,
    pub answer_key: serde_json::Value,
    pub status: String,
    pub instructions: Option<String>,
    pub package_version: i32,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub exam_date: Option<Option<chrono::NaiveDate>>,
    pub duration_mins: Option<i32>,
    pub term: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ValidationChecklist {
    pub session_valid: bool,
    pub subject_valid: bool,
    pub class_valid: bool,
    pub students_available: bool,
    pub answer_key_ready: bool,
    pub question_configuration_valid: bool,
    pub all_passed: bool,
}

#[derive(Debug, Serialize)]
pub struct ValidateExamResponse {
    pub checklist: ValidationChecklist,
    pub new_status: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateStatusRequest {
    pub new_status: String,
}

#[derive(Debug, Serialize)]
pub struct ExamListDto {
    pub id: Uuid,
    pub title: String,
    pub session_id: Uuid,
    pub session_name: String,
    pub class_id: Uuid,
    pub class_name: String,
    pub subject_id: Uuid,
    pub subject_name: String,
    pub question_count: i32,
    pub option_mode: String,
    pub score_per_question: f64,
    pub status: String,
    pub created_at: DateTime<Utc>,
    pub exam_date: Option<Option<chrono::NaiveDate>>,
    pub duration_mins: Option<i32>,
    pub term: Option<String>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateExamRequest {
    #[validate(length(min = 3, message = "Title must be at least 3 characters"))]
    pub title: String,
    pub session_id: Uuid,
    pub class_id: Uuid,
    pub subject_id: Uuid,
    #[validate(range(min = 5, max = 100, message = "Question count must be between 5 and 100"))]
    pub question_count: i32,
    pub option_mode: String,
    pub score_per_question: f64,
    pub instructions: Option<String>,
    pub exam_date: Option<String>,
    pub duration_mins: Option<i32>,
    pub term: Option<String>,
}
