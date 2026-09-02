use axum::{extract::State, Json};
use uuid::Uuid;

use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    events::DomainEvent,
    features::students::dto::{CreateStudentRequest, StudentDto},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<CreateStudentRequest>,
) -> AppResult<Json<StudentDto>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    // Verify class exists and belongs to tenant
    let class_exists = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM classes WHERE id = $1 AND tenant_id = $2",
        payload.class_id,
        tenant_id
    )
    .fetch_one(db)
    .await?;

    if class_exists.unwrap_or(0) == 0 {
        return Err(AppError::Validation("Invalid class specified.".into()));
    }

    let mut tx = db.begin().await?;

    // 1. Get Active Session Year Suffix (e.g. "2025/2026" -> "26")
    let session_record = sqlx::query!(
        "SELECT id, name FROM academic_sessions WHERE tenant_id = $1 AND is_active = true LIMIT 1",
        tenant_id
    )
    .fetch_optional(&mut *tx)
    .await?;

    let (session_id, year_suffix) = if let Some(ref record) = session_record {
        let parts: Vec<&str> = record.name.split(|c| c == '/' || c == '-').collect();
        let target_year = if parts.len() > 1 {
            parts[1].trim()
        } else {
            parts[0].trim()
        };
        let suffix = if target_year.len() >= 2 {
            target_year[target_year.len() - 2..].to_string()
        } else {
            target_year.to_string()
        };
        (Some(record.id), suffix)
    } else {
        (None, chrono::Utc::now().format("%y").to_string())
    };

    // 2. Safely increment sequence for this tenant
    let sequence_record = sqlx::query!(
        r#"
        INSERT INTO tenant_sequences (tenant_id, sequence_name, current_value)
        VALUES ($1, 'student_omr_id', 1)
        ON CONFLICT (tenant_id, sequence_name) 
        DO UPDATE SET current_value = tenant_sequences.current_value + 1, updated_at = NOW()
        RETURNING current_value
        "#,
        tenant_id
    )
    .fetch_one(&mut *tx)
    .await?;

    let sequence_number = sequence_record.current_value;
    
    // Format: OMR/26/0001
    let omr_id = format!("OMR/{}/{:04}", year_suffix, sequence_number);

    let student_id = Uuid::new_v4();

    // 3. Insert Student
    sqlx::query!(
        r#"
        INSERT INTO students (id, tenant_id, omr_id, full_name, admission_number, gender, class_id, arm, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
        "#,
        student_id,
        tenant_id,
        omr_id,
        payload.full_name,
        payload.admission_number,
        payload.gender,
        payload.class_id,
        payload.arm
    )
    .execute(&mut *tx)
    .await?;

    // 4. Query active exams in current session for this class
    let mut active_exams = Vec::new();
    if let Some(s_id) = session_id {
        let exams = sqlx::query!(
            "SELECT id, title FROM exams WHERE tenant_id = $1 AND class_id = $2 AND session_id = $3 AND status IN ('ready', 'generated')",
            tenant_id,
            payload.class_id,
            s_id
        )
        .fetch_all(&mut *tx)
        .await?;

        for exam in exams {
            active_exams.push(crate::features::students::dto::ActiveExamRef {
                exam_id: exam.id,
                title: exam.title,
            });
        }
    }

    tx.commit().await?;

    // Publish event
    state.event_bus().publish(DomainEvent::StudentCreated {
        student_id,
        tenant_id: tenant_id.expect("Tenant ID required"),
    });

    Ok(Json(StudentDto {
        id: student_id,
        omr_id,
        full_name: payload.full_name,
        admission_number: payload.admission_number,
        gender: payload.gender,
        class_id: payload.class_id,
        class_name: None, // Will be populated in List queries
        arm: payload.arm,
        status: "active".to_string(),
        notes: None,
        created_at: chrono::Utc::now(),
        active_exams,
    }))
}
