use axum::{extract::State, Json};
use uuid::Uuid;
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    features::academic::dto::{ClassDto, CreateClassRequest},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<CreateClassRequest>,
) -> AppResult<Json<ClassDto>> {
    let tenant_id = user.claims.tenant_id.expect("Tenant ID required");
    let db = state.db();

    let existing = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM classes WHERE tenant_id = $1 AND name = $2",
        tenant_id,
        payload.name
    )
    .fetch_one(db)
    .await?;

    if existing.unwrap_or(0) > 0 {
        return Err(AppError::Validation(format!(
            "Class '{}' already exists.",
            payload.name
        )));
    }

    let class_id = Uuid::new_v4();
    let arms = payload.arms.unwrap_or_default();

    sqlx::query!(
        r#"
        INSERT INTO classes (id, tenant_id, name, arms, status)
        VALUES ($1, $2, $3, $4, 'active')
        "#,
        class_id,
        tenant_id,
        payload.name,
        &arms
    )
    .execute(db)
    .await?;

    Ok(Json(ClassDto {
        id: class_id,
        name: payload.name,
        arms,
        status: "active".to_string(),
    }))
}
