//! Data Transfer Objects for the Academic Management Engine

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

// ── Sessions ─────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreateSessionRequest {
    #[validate(length(min = 1, message = "Session name cannot be empty"))]
    pub name: String,
    pub start_date: Option<NaiveDate>,
    pub end_date: Option<NaiveDate>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct EditSessionRequest {
    #[validate(length(min = 1, message = "Session name cannot be empty"))]
    pub name: String,
    pub start_date: Option<NaiveDate>,
    pub end_date: Option<NaiveDate>,
}

#[derive(Debug, Serialize)]
pub struct AcademicSessionDto {
    pub id: Uuid,
    pub name: String,
    pub is_active: bool,
    pub status: String,
    pub start_date: Option<NaiveDate>,
    pub end_date: Option<NaiveDate>,
}

// ── Classes ──────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreateClassRequest {
    #[validate(length(min = 1, message = "Class name cannot be empty"))]
    pub name: String,
    pub arms: Option<Vec<String>>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct EditClassRequest {
    #[validate(length(min = 1, message = "Class name cannot be empty"))]
    pub name: String,
    pub arms: Option<Vec<String>>,
}

#[derive(Debug, Serialize)]
pub struct ClassDto {
    pub id: Uuid,
    pub name: String,
    pub arms: Vec<String>,
    pub status: String,
}

// ── Subjects ─────────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreateSubjectRequest {
    #[validate(length(min = 1, message = "Subject name cannot be empty"))]
    pub name: String,
    pub code: Option<String>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct EditSubjectRequest {
    #[validate(length(min = 1, message = "Subject name cannot be empty"))]
    pub name: String,
    pub code: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct SubjectDto {
    pub id: Uuid,
    pub name: String,
    pub code: Option<String>,
    pub status: String,
}

// ── Assignments ──────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize)]
pub struct AssignSubjectsRequest {
    pub subject_ids: Vec<Uuid>,
}
