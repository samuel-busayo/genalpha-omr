use axum::{
    extract::{Multipart, State},
    Json,
};
use sha2::{Digest, Sha256};
use serde_json::Value;
use uuid::Uuid;

use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    events::DomainEvent,
    state::AppState,
};

use crate::permissions::{Action, require_permission};

#[derive(serde::Serialize)]
pub struct IngestResponse {
    pub result_package_id: Uuid,
    pub status: String,
    pub checksum: String,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    mut multipart: Multipart,
) -> AppResult<Json<IngestResponse>> {
    require_permission(&user.claims.role, Action::SyncUpload)?;

    let db = state.db();
    let tenant_id = user.claims.tenant_id;

    // 1. Read the uploaded package bundle
    let mut package_bytes: Vec<u8> = Vec::new();
    let mut metadata: Option<Value> = None;

    while let Some(field) = multipart.next_field().await.map_err(|e| AppError::BadRequest(e.to_string()))? {
        match field.name() {
            Some("package") => {
                package_bytes = field.bytes().await.map_err(|e| AppError::BadRequest(e.to_string()))?.to_vec();
            }
            Some("metadata") => {
                let text = field.text().await.map_err(|e| AppError::BadRequest(e.to_string()))?;
                metadata = serde_json::from_str(&text).ok();
            }
            _ => {}
        }
    }

    if package_bytes.is_empty() {
        return Err(AppError::BadRequest("No package data received".into()));
    }

    let meta = metadata.ok_or_else(|| AppError::BadRequest("Missing metadata".into()))?;
    
    // 2. Verify SHA-256 checksum
    let mut hasher = Sha256::new();
    hasher.update(&package_bytes);
    let computed_hash = hex::encode(hasher.finalize());

    let client_hash = meta["manifest_hash"].as_str().unwrap_or("");
    if !client_hash.is_empty() && computed_hash != client_hash {
        return Err(AppError::BadRequest("Checksum mismatch — package may be corrupted".into()));
    }

    // 3. Validate student snapshot is present in the referenced exam package
    let exam_id: Uuid = meta["exam_id"].as_str()
        .and_then(|s| Uuid::parse_str(s).ok())
        .ok_or_else(|| AppError::BadRequest("Invalid exam_id".into()))?;

    // Start transaction
    let mut tx = db.begin().await?;

    let exam_exists = sqlx::query_scalar!(
        "SELECT COUNT(*) FROM exams WHERE id = $1 AND tenant_id = $2",
        exam_id, tenant_id
    )
    .fetch_one(&mut *tx)
    .await?
    .unwrap_or(0) > 0;

    if !exam_exists {
        return Err(AppError::NotFound("Exam not found for this tenant".into()));
    }

    // 4. Check for duplicate upload (conflict detection)
    let existing_pkg = sqlx::query!(
        "SELECT id FROM result_packages WHERE package_hash = $1 AND tenant_id = $2 LIMIT 1",
        computed_hash, tenant_id
    )
    .fetch_optional(&mut *tx)
    .await?;

    if let Some(existing) = existing_pkg {
        // Register conflict, never overwrite
        let conflict_id = Uuid::now_v7();
        sqlx::query!(
            "INSERT INTO result_conflicts (id, tenant_id, result_package_id, conflict_type, details)
             VALUES ($1, $2, $3, 'duplicate_result', $4::jsonb)",
            conflict_id, tenant_id, existing.id,
            serde_json::json!({ "hash": computed_hash })
        )
        .execute(&mut *tx)
        .await?;

        tx.commit().await?;

        return Err(AppError::Conflict("Duplicate result package detected".into()));
    }

    // 5. Insert into result_packages
    let result_package_id = Uuid::now_v7();
    let marker_name = meta["marker_name"].as_str().unwrap_or("Unknown").to_string();
    let device_id = meta["device_id"].as_str().unwrap_or("unknown").to_string();
    let signature = meta["signature"].as_str().unwrap_or("").to_string();

    sqlx::query!(
        "INSERT INTO result_packages (id, tenant_id, exam_id, marker_name, device_id, status, package_hash, digital_signature, metadata)
         VALUES ($1, $2, $3, $4, $5, 'verified', $6, $7, $8::jsonb)",
        result_package_id, tenant_id, exam_id,
        marker_name, device_id, computed_hash, signature, meta
    )
    .execute(&mut *tx)
    .await?;

    // 5.1 Parse sheets and insert into result_items
    if let Some(sheets) = meta.get("sheets").and_then(|s| s.as_array()) {
        for sheet in sheets {
            let student_id_str = sheet.get("student_id").and_then(|v| v.as_str()).unwrap_or("");
            if let Ok(student_id) = Uuid::parse_str(student_id_str) {
                if let Some(items) = sheet.get("items").and_then(|v| v.as_array()) {
                    for item in items {
                        let q_num = item.get("question_number").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
                        let orig_val = item.get("original_value").and_then(|v| v.as_str()).map(|s| s.to_string());
                        let corr_val = item.get("corrected_value").and_then(|v| v.as_str()).map(|s| s.to_string());
                        let confidence = item.get("confidence").and_then(|v| v.as_f64()).unwrap_or(1.0);
                        let bubble_state = item.get("bubble_state").and_then(|v| v.as_str()).map(|s| s.to_string());

                        let item_id = Uuid::now_v7();
                        sqlx::query!(
                            "INSERT INTO result_items (id, result_package_id, tenant_id, student_id, question_number, original_value, corrected_value, confidence, bubble_state)
                             VALUES ($1, $2, $3, $4, $5, $6, $7, $8::float8::numeric, $9)",
                            item_id, result_package_id, tenant_id, student_id, q_num,
                            orig_val, corr_val, confidence, bubble_state
                        )
                        .execute(&mut *tx)
                        .await?;
                    }
                }
            }
        }
    }

    tx.commit().await?;

    // 6. Publish events
    state.event_bus().publish(DomainEvent::ResultsUploaded { session_id: result_package_id, count: 1 });
    state.event_bus().publish(DomainEvent::ResultsVerified { result_package_id, tenant_id: tenant_id.expect("Tenant ID required") });

    Ok(Json(IngestResponse {
        result_package_id,
        status: "verified".to_string(),
        checksum: computed_hash,
    }))
}
