use axum::{extract::State, Json};
use uuid::Uuid;
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    features::academic::dto::{SubjectDto, CreateSubjectRequest},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<CreateSubjectRequest>,
) -> AppResult<Json<SubjectDto>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    let existing = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM subjects WHERE tenant_id = $1 AND name = $2",
        tenant_id,
        payload.name
    )
    .fetch_one(db)
    .await?;

    if existing.unwrap_or(0) > 0 {
        return Err(AppError::Validation(format!(
            "Subject '{}' already exists.",
            payload.name
        )));
    }

    let subject_id = Uuid::new_v4();

    sqlx::query!(
        r#"
        INSERT INTO subjects (id, tenant_id, name, code, status)
        VALUES ($1, $2, $3, $4, 'active')
        "#,
        subject_id,
        tenant_id,
        payload.name,
        payload.code
    )
    .execute(db)
    .await?;

    Ok(Json(SubjectDto {
        id: subject_id,
        name: payload.name,
        code: payload.code,
        status: "active".to_string(),
    }))
}
