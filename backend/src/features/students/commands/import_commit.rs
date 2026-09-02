use axum::{extract::State, Json};
use uuid::Uuid;
use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    features::students::dto::CsvImportRow,
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Json(payload): Json<Vec<CsvImportRow>>,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    let mut imported_count = 0;
    
    // Get Active Session Year Suffix (e.g. "2025/2026" -> "26")
    let session_name = sqlx::query_scalar!(
        "SELECT name FROM academic_sessions WHERE tenant_id = $1 AND is_active = true LIMIT 1",
        tenant_id
    )
    .fetch_optional(db)
    .await?;

    let year_suffix = if let Some(ref name) = session_name {
        let parts: Vec<&str> = name.split(|c| c == '/' || c == '-').collect();
        let target_year = if parts.len() > 1 {
            parts[1].trim()
        } else {
            parts[0].trim()
        };
        if target_year.len() >= 2 {
            target_year[target_year.len() - 2..].to_string()
        } else {
            target_year.to_string()
        }
    } else {
        chrono::Utc::now().format("%y").to_string()
    };

    for row in payload {
        let class_id = sqlx::query_scalar!(
            "SELECT id FROM classes WHERE name = $1 AND tenant_id = $2",
            row.class_name.trim(),
            tenant_id
        )
        .fetch_optional(db)
        .await?;

        if let Some(class_id) = class_id {
            let mut tx = db.begin().await?;

            // Increment sequence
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

            let omr_id = format!("OMR/{}/{:04}", year_suffix, sequence_record.current_value);
            let student_id = Uuid::new_v4();

            sqlx::query!(
                r#"
                INSERT INTO students (id, tenant_id, omr_id, full_name, admission_number, gender, class_id, arm, status)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
                "#,
                student_id,
                tenant_id,
                omr_id,
                row.full_name.trim(),
                row.admission_number,
                row.gender,
                class_id,
                row.arm
            )
            .execute(&mut *tx)
            .await?;

            tx.commit().await?;
            imported_count += 1;
        }
    }

    Ok(Json(serde_json::json!({
        "success": true,
        "imported_count": imported_count
    })))
}
