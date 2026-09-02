use axum::{
    extract::{Multipart, State},
    Json,
};
use std::path::Path;
use tokio::fs::{create_dir_all, File};
use tokio::io::AsyncWriteExt;
use uuid::Uuid;
use crate::{
    state::AppState,
    error::{AppError, AppResult},
    middleware::auth::AuthUser,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    mut multipart: Multipart,
) -> AppResult<Json<serde_json::Value>> {
    let tenant_id = user.claims.tenant_id;
    let db = state.db();

    let mut logo_url = None;

    while let Some(field) = multipart.next_field().await.map_err(anyhow::Error::from)? {
        let name = field.name().unwrap_or("").to_string();
        if name == "logo" || name == "file" {
            let file_name = field.file_name().unwrap_or("logo.png").to_string();
            let content_type = field.content_type().unwrap_or("image/png").to_string();
            
            if !content_type.starts_with("image/") {
                return Err(AppError::Validation("Logo must be an image file".into()));
            }

            let data = field.bytes().await.map_err(anyhow::Error::from)?;
            if data.len() > 2 * 1024 * 1024 {
                return Err(AppError::Validation("Logo size cannot exceed 2MB".into()));
            }

            // Resolve upload directory relative to root if running in backend directory
            let current_dir = std::env::current_dir().unwrap_or_default();
            let upload_dir = if current_dir.ends_with("backend") {
                "../frontend/public/uploads/logos"
            } else {
                "frontend/public/uploads/logos"
            };
            create_dir_all(upload_dir).await.map_err(anyhow::Error::from)?;

            let ext = Path::new(&file_name)
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("png");
                
            let tenant_id_str = tenant_id.map(|id| id.to_string()).unwrap_or_else(|| Uuid::new_v4().to_string());
            let unique_filename = format!("{}-logo-{}.{}", tenant_id_str, Uuid::new_v4().simple(), ext);
            let file_path = format!("{}/{}", upload_dir, unique_filename);

            let mut file = File::create(&file_path).await.map_err(anyhow::Error::from)?;
            file.write_all(&data).await.map_err(anyhow::Error::from)?;

            let url = format!("/uploads/logos/{}", unique_filename);
            logo_url = Some(url);
            break;
        }
    }

    if let Some(ref url) = logo_url {
        sqlx::query!(
            "UPDATE tenants SET logo_url = $1, updated_at = NOW() WHERE id = $2",
            url,
            tenant_id
        )
        .execute(db)
        .await?;
        
        Ok(Json(serde_json::json!({ "success": true, "url": url })))
    } else {
        Err(AppError::Validation("No logo file found in multipart upload".into()))
    }
}
