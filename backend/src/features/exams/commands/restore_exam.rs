use axum::{extract::State, Json};
use crate::{state::AppState, error::AppResult, middleware::auth::AuthUser};

pub async fn handle(
    State(_state): State<AppState>,
    user: AuthUser,
) -> AppResult<Json<serde_json::Value>> {
    Ok(Json(serde_json::json!({})))
}
