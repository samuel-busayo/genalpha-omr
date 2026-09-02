use axum::{extract::{State, Path}, Json};
use uuid::Uuid;
use crate::{
    state::AppState, 
    error::{AppError, AppResult}, 
    middleware::auth::AuthUser,
    features::results::dto::{ResultPackageDetailDto, ResultItemDto},
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<ResultPackageDetailDto>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    let pkg = sqlx::query!(
        r#"
        SELECT 
            rp.id, 
            e.title as exam_title, 
            rp.marker_name, 
            rp.device_id, 
            rp.status, 
            rp.package_version as revision, 
            rp.created_at
        FROM result_packages rp
        JOIN exams e ON rp.exam_id = e.id
        WHERE rp.id = $1 AND rp.tenant_id = $2
        "#,
        id,
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    let row = match pkg {
        Some(r) => r,
        None => return Err(AppError::NotFound("Result package not found".to_string())),
    };

    let items_rows = sqlx::query!(
        r#"
        SELECT 
            ri.id, 
            ri.student_id, 
            s.full_name as student_name, 
            s.omr_id, 
            ri.question_number, 
            ri.original_value, 
            ri.corrected_value, 
            ri.confidence::float8 as "confidence!",
            ri.bubble_state
        FROM result_items ri
        JOIN students s ON ri.student_id = s.id
        WHERE ri.result_package_id = $1 AND ri.tenant_id = $2
        ORDER BY s.full_name ASC, ri.question_number ASC
        "#,
        id,
        tenant_id
    )
    .fetch_all(db)
    .await?;

    let items = items_rows.into_iter().map(|r| ResultItemDto {
        id: r.id,
        student_id: r.student_id,
        student_name: r.student_name,
        omr_id: r.omr_id,
        question_number: r.question_number,
        original_value: r.original_value,
        corrected_value: r.corrected_value,
        confidence: r.confidence,
        bubble_state: r.bubble_state,
    }).collect();

    Ok(Json(ResultPackageDetailDto {
        id: row.id,
        exam_title: row.exam_title,
        marker_name: row.marker_name,
        device_id: row.device_id,
        status: row.status,
        revision: row.revision,
        created_at: row.created_at,
        items,
    }))
}
