use axum::{extract::State, Json};
use serde::Deserialize;
use validator::Validate;
use crate::{
    state::AppState,
    error::{AppError, AppResult},
    middleware::auth::AuthUser,
};

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateProfileRequest {
    #[validate(length(min = 3, message = "School name must be at least 3 characters"))]
    pub name: String,
    pub theme_primary: Option<String>,
    pub theme_secondary: Option<String>,
    pub address: Option<String>,
    pub contact_email: Option<String>,
    pub contact_phone: Option<String>,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<UpdateProfileRequest>,
) -> AppResult<Json<serde_json::Value>> {
    payload.validate()?;
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    sqlx::query!(
        r#"
        UPDATE tenants
        SET name = $1,
            theme_primary = COALESCE($2, theme_primary),
            theme_secondary = COALESCE($3, theme_secondary),
            address = $4,
            contact_email = COALESCE($5, contact_email),
            contact_phone = $6,
            updated_at = NOW()
        WHERE id = $7
        "#,
        payload.name.trim(),
        payload.theme_primary,
        payload.theme_secondary,
        payload.address,
        payload.contact_email,
        payload.contact_phone,
        tenant_id
    )
    .execute(db)
    .await?;

    Ok(Json(serde_json::json!({ "success": true })))
}
