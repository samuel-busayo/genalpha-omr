use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct DashboardStatsResponse {
    pub active_session: String,
    pub active_term: String,
    pub student_count: i64,
    pub class_count: i64,
    pub subject_count: i64,
    pub exam_count: i64,
    pub recent_activity: Vec<ActivityItemDto>,
    pub recent_students: Vec<RecentStudentDto>,
}

#[derive(Debug, Serialize)]
pub struct ActivityItemDto {
    pub action: String,
    pub user: String,
    pub date: String,
}

#[derive(Debug, Serialize)]
pub struct RecentStudentDto {
    pub name: String,
    pub class_name: String,
    pub status: String,
}
