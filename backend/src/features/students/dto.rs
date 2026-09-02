use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

// ── Requests ─────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreateStudentRequest {
    #[validate(length(min = 2, message = "Full name must be at least 2 characters"))]
    pub full_name: String,
    pub admission_number: Option<String>,
    pub gender: Option<String>,
    pub class_id: Uuid,
    pub arm: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct EditStudentRequest {
    #[validate(length(min = 2, message = "Full name must be at least 2 characters"))]
    pub full_name: String,
    pub admission_number: Option<String>,
    pub gender: Option<String>,
    pub class_id: Uuid,
    pub arm: Option<String>,
    pub notes: Option<String>,
    pub status: Option<String>, // allow manual status override if needed
}

#[derive(Debug, Deserialize)]
pub struct BulkActionRequest {
    pub student_ids: Vec<Uuid>,
}

#[derive(Debug, Deserialize)]
pub struct BulkMoveRequest {
    pub student_ids: Vec<Uuid>,
    pub to_class_id: Uuid,
}

// ── Responses ────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct ActiveExamRef {
    pub exam_id: Uuid,
    pub title: String,
}

#[derive(Debug, Serialize)]
pub struct StudentDto {
    pub id: Uuid,
    pub omr_id: String,
    pub full_name: String,
    pub admission_number: Option<String>,
    pub gender: Option<String>,
    pub class_id: Uuid,
    pub class_name: Option<String>, // Joined from classes table
    pub arm: Option<String>,
    pub status: String,
    pub notes: Option<String>,
    pub created_at: DateTime<Utc>,
    pub active_exams: Vec<ActiveExamRef>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct CsvImportRow {
    pub full_name: String,
    pub admission_number: Option<String>,
    pub class_name: String,
    pub arm: Option<String>,
    pub gender: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ValidationResult {
    pub valid: bool,
    pub warnings: Vec<String>,
    pub errors: Vec<String>,
    pub data: CsvImportRow,
}

#[derive(Debug, Serialize)]
pub struct ImportPreviewResponse {
    pub total_rows: usize,
    pub valid_rows: usize,
    pub invalid_rows: usize,
    pub preview: Vec<ValidationResult>,
}
