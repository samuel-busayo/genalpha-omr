use axum::{extract::{State, Path}, Json};
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    features::students::dto::{EditStudentRequest, StudentDto},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<uuid::Uuid>,
    Json(payload): Json<EditStudentRequest>,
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

    let status_to_set = payload.status.unwrap_or_else(|| "active".to_string());

    let updated = sqlx::query!(
        r#"
        UPDATE students
        SET full_name = $1, admission_number = $2, gender = $3, class_id = $4, arm = $5, notes = $6, status = $7, updated_at = NOW()
        WHERE id = $8 AND tenant_id = $9
        RETURNING id, omr_id, full_name, admission_number, gender, class_id, arm, status, notes, created_at
        "#,
        payload.full_name,
        payload.admission_number,
        payload.gender,
        payload.class_id,
        payload.arm,
        payload.notes,
        status_to_set,
        id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    let r = updated.ok_or(AppError::NotFound("Student not found".to_string()))?;

    let class_name = sqlx::query_scalar!(
        "SELECT name FROM classes WHERE id = $1",
        r.class_id
    )
    .fetch_one(db)
    .await?;

    Ok(Json(StudentDto {
        id: r.id,
        omr_id: r.omr_id,
        full_name: r.full_name,
        admission_number: r.admission_number,
        gender: r.gender,
        class_id: r.class_id,
        class_name: Some(class_name),
        arm: r.arm,
        status: r.status,
        notes: r.notes,
        created_at: r.created_at,
        active_exams: Vec::new(),
    }))
}
