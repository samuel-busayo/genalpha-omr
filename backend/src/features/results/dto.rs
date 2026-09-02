use serde::{Deserialize, Serialize};
use uuid::Uuid;
use chrono::{DateTime, Utc};

#[derive(Debug, Serialize)]
pub struct ResultPackageListDto {
    pub id: Uuid,
    pub exam_title: String,
    pub student_count: i64,
    pub marker_name: String,
    pub status: String,
    pub revision: i32,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct ResultItemDto {
    pub id: Uuid,
    pub student_id: Uuid,
    pub student_name: String,
    pub omr_id: String,
    pub question_number: i32,
    pub original_value: Option<String>,
    pub corrected_value: Option<String>,
    pub confidence: f64,
    pub bubble_state: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ResultPackageDetailDto {
    pub id: Uuid,
    pub exam_title: String,
    pub marker_name: String,
    pub device_id: String,
    pub status: String,
    pub revision: i32,
    pub created_at: DateTime<Utc>,
    pub items: Vec<ResultItemDto>,
}
