use axum::{extract::State, Json};
use crate::{
    middleware::auth::AuthUser,
    error::AppResult,
    features::students::dto::{CsvImportRow, ValidationResult, ImportPreviewResponse},
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<Vec<CsvImportRow>>,
) -> AppResult<Json<ImportPreviewResponse>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    let mut preview = Vec::new();
    let mut valid_rows = 0;
    let mut invalid_rows = 0;

    for row in payload {
        let mut errors = Vec::new();
        let mut warnings = Vec::new();

        if row.full_name.trim().len() < 2 {
            errors.push("Full name must be at least 2 characters long.".to_string());
        }

        // Verify class exists
        let class_id = sqlx::query_scalar!(
            "SELECT id FROM classes WHERE name = $1 AND tenant_id = $2",
            row.class_name.trim(),
            tenant_id
        )
        .fetch_optional(db)
        .await?;

        if class_id.is_none() {
            errors.push(format!("Class '{}' does not exist.", row.class_name));
        }

        let valid = errors.is_empty();
        if valid {
            valid_rows += 1;
        } else {
            invalid_rows += 1;
        }

        preview.push(ValidationResult {
            valid,
            warnings,
            errors,
            data: row,
        });
    }

    Ok(Json(ImportPreviewResponse {
        total_rows: preview.len(),
        valid_rows,
        invalid_rows,
        preview,
    }))
}
