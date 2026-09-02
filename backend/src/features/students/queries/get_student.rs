use axum::{extract::{State, Path}, Json};
use crate::{state::AppState, error::AppResult, middleware::auth::AuthUser, features::students::dto::StudentDto};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<uuid::Uuid>,
) -> AppResult<Json<StudentDto>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    let student = sqlx::query!(
        r#"
        SELECT s.id, s.omr_id, s.full_name, s.admission_number, s.gender, s.class_id, c.name as class_name, s.arm, s.status, s.notes, s.created_at
        FROM students s
        JOIN classes c ON s.class_id = c.id
        WHERE s.id = $1 AND s.tenant_id = $2
        "#,
        id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    let r = student.ok_or(crate::error::AppError::NotFound("Student not found".to_string()))?;

    Ok(Json(StudentDto {
        id: r.id,
        omr_id: r.omr_id,
        full_name: r.full_name,
        admission_number: r.admission_number,
        gender: r.gender,
        class_id: r.class_id,
        class_name: Some(r.class_name),
        arm: r.arm,
        status: r.status,
        notes: r.notes,
        created_at: r.created_at,
        active_exams: Vec::new(),
    }))
}
