use axum::{extract::State, Json};
use crate::{
    state::AppState,
    error::AppResult,
    middleware::auth::AuthUser,
    features::dashboard::dto::{DashboardStatsResponse, ActivityItemDto, RecentStudentDto},
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<DashboardStatsResponse>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    // 1. Fetch Active Session
    let active_session = sqlx::query_scalar!(
        "SELECT name FROM academic_sessions WHERE tenant_id = $1 AND is_active = TRUE LIMIT 1",
        tenant_id
    )
    .fetch_optional(db)
    .await?
    .unwrap_or_else(|| "Not Set".to_string());

    // 2. Fetch counts
    let student_count = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM students WHERE tenant_id = $1 AND status = 'active'",
        tenant_id
    )
    .fetch_one(db)
    .await?
    .unwrap_or(0);

    let class_count = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM classes WHERE tenant_id = $1 AND status = 'active'",
        tenant_id
    )
    .fetch_one(db)
    .await?
    .unwrap_or(0);

    let subject_count = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM subjects WHERE tenant_id = $1 AND status = 'active'",
        tenant_id
    )
    .fetch_one(db)
    .await?
    .unwrap_or(0);

    let exam_count = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM exams WHERE tenant_id = $1 AND status != 'archived'",
        tenant_id
    )
    .fetch_one(db)
    .await?
    .unwrap_or(0);

    // 3. Fetch recent students
    let recent_students_rows = sqlx::query!(
        r#"
        SELECT s.full_name, c.name as class_name, s.status 
        FROM students s 
        JOIN classes c ON s.class_id = c.id 
        WHERE s.tenant_id = $1
        ORDER BY s.created_at DESC 
        LIMIT 4
        "#,
        tenant_id
    )
    .fetch_all(db)
    .await?;

    let recent_students = recent_students_rows.into_iter().map(|row| RecentStudentDto {
        name: row.full_name,
        class_name: row.class_name,
        status: row.status,
    }).collect();

    // 4. Fetch recent activity (recent exams created + recent student additions)
    let recent_exams = sqlx::query!(
        "SELECT title, created_at FROM exams WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 3",
        tenant_id
    )
    .fetch_all(db)
    .await?;

    let mut recent_activity = Vec::new();
    for ex in recent_exams {
        recent_activity.push(ActivityItemDto {
            action: format!("Exam Created: {}", ex.title),
            user: "Admin".to_string(),
            date: "Recently".to_string(),
        });
    }

    if recent_activity.is_empty() {
        recent_activity.push(ActivityItemDto {
            action: "School workspace initialized".to_string(),
            user: "System".to_string(),
            date: "Recently".to_string(),
        });
    }

    Ok(Json(DashboardStatsResponse {
        active_session,
        active_term: "First Term".to_string(),
        student_count,
        class_count,
        subject_count,
        exam_count,
        recent_activity,
        recent_students,
    }))
}
