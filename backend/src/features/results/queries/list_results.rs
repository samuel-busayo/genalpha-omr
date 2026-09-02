use axum::{extract::State, Json};
use crate::{
    state::AppState, 
    error::AppResult, 
    middleware::auth::AuthUser,
    features::results::dto::ResultPackageListDto,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<Vec<ResultPackageListDto>>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    let rows = sqlx::query!(
        r#"
        SELECT 
            rp.id, 
            e.title as exam_title, 
            rp.marker_name, 
            rp.status, 
            rp.package_version as revision, 
            rp.created_at,
            (SELECT COUNT(DISTINCT student_id) FROM result_items WHERE result_package_id = rp.id) as "student_count!"
        FROM result_packages rp
        JOIN exams e ON rp.exam_id = e.id
        WHERE rp.tenant_id = $1
        ORDER BY rp.created_at DESC
        "#,
        tenant_id
    )
    .fetch_all(db)
    .await?;

    let dtos = rows.into_iter().map(|r| ResultPackageListDto {
        id: r.id,
        exam_title: r.exam_title,
        student_count: r.student_count,
        marker_name: r.marker_name,
        status: r.status,
        revision: r.revision,
        created_at: r.created_at,
    }).collect();

    Ok(Json(dtos))
}
