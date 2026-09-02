use axum::{
    extract::{Path, State},
    Json,
};
use serde_json::{json, Value};
use tokio::task;
use uuid::Uuid;

use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    events::DomainEvent,
    features::packages::generator::generate_and_sign_package,
    state::AppState,
};

#[derive(serde::Serialize)]
pub struct GeneratePackageResponse {
    pub package_id: Uuid,
    pub status: String,
    pub message: String,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(exam_id): Path<Uuid>,
) -> AppResult<Json<GeneratePackageResponse>> {
    let db = state.db();
    let tenant_id = user.claims.tenant_id;

    // 1. Verify Exam is Ready
    let exam_status = sqlx::query_scalar!(
        "SELECT status FROM exams WHERE id = $1 AND tenant_id = $2",
        exam_id,
        tenant_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::NotFound("Exam not found".into()))?;

    if exam_status != "ready" && exam_status != "generated" {
        return Err(AppError::BadRequest("Exam must be in 'ready' status to generate a package.".into()));
    }

    // 2. Fetch required data (Mocked JSONs for this prototype)
    let exam_json = json!({ "id": exam_id, "title": "Exam Blueprint" });
    let students_json = json!([{ "id": Uuid::now_v7(), "name": "Jane Doe" }]);
    let layout_json = json!({ "paper": "A4 Portrait", "bubbles": [] });

    // 3. Determine new package version
    let current_max_version = sqlx::query_scalar!(
        "SELECT COALESCE(MAX(version), 0) FROM exam_packages WHERE exam_id = $1 AND tenant_id = $2",
        exam_id,
        tenant_id
    )
    .fetch_one(db)
    .await?
    .unwrap_or(0);
    
    let new_version = (current_max_version + 1) as u32;
    let package_id = Uuid::now_v7();

    // 4. Dispatch Generation Pipeline to blocking thread (CPU Bound zip + sign)
    let generated = task::spawn_blocking(move || {
        generate_and_sign_package(
            package_id,
            exam_id,
            tenant_id.expect("Tenant ID required"),
            new_version,
            exam_json,
            students_json,
            layout_json,
        )
    })
    .await
    .map_err(|e| AppError::Internal(anyhow::anyhow!("Background task panicked: {}", e)))?  // unwrap JoinError
    .map_err(|e| AppError::Internal(anyhow::anyhow!("Package generation failed: {}", e)))?; // unwrap inner Result

    let (_zip_bytes, package_hash, digital_signature) = generated;

    // 5. In a real system, save `zip_bytes` to S3 and get the URL. We mock the URL.
    let file_url = format!("s3://genalpha-packages/{}/v{}.zip", exam_id, new_version);

    // 6. Insert Record
    sqlx::query!(
        "INSERT INTO exam_packages (id, tenant_id, exam_id, version, status, file_url, package_hash, digital_signature, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
        package_id,
        tenant_id.expect("Tenant ID required"),
        exam_id,
        new_version as i32,
        "generated",
        file_url,
        package_hash,
        digital_signature,
        user.claims.sub
    )
    .execute(db)
    .await?;

    // Update Exam status to generated if it was ready
    if exam_status == "ready" {
        sqlx::query!("UPDATE exams SET status = 'generated' WHERE id = $1", exam_id)
            .execute(db)
            .await?;
    }

    // 7. Publish Event
    if new_version == 1 {
        state.event_bus().publish(DomainEvent::PackageGenerated { package_id, exam_id });
    } else {
        state.event_bus().publish(DomainEvent::PackageRegenerated { package_id, exam_id });
    }

    Ok(Json(GeneratePackageResponse {
        package_id,
        status: "generated".to_string(),
        message: format!("Package version {} successfully generated.", new_version),
    }))
}
