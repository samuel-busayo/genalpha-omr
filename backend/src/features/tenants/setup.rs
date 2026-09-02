//! Workspace Provisioning / Setup Listener
//!
//! Listens for `SchoolRegistered` events and performs any asynchronous 
//! setup operations required before the user's first login.

use tracing::{error, info};
use crate::{events::DomainEvent, state::AppState};

pub async fn start_listener(state: AppState) {
    let mut receiver = state.event_bus().subscribe();
    let pool = state.db().clone();

    info!("Starting Tenant Setup event listener");

    tokio::spawn(async move {
        while let Ok(event) = receiver.recv().await {
            match event {
                DomainEvent::SchoolRegistered { tenant_id, admin_id } => {
                    info!(%tenant_id, %admin_id, "Processing SchoolRegistered event for provisioning");
                    
                    // Here we can automatically create default classes, subjects, 
                    // or other workspace configuration records.
                    // For now, we just log it as a stub. In the future:
                    /*
                    let result = sqlx::query!(
                        "INSERT INTO classes (tenant_id, name) VALUES ($1, 'Default Class')",
                        tenant_id
                    ).execute(&pool).await;
                    */
                    
                    // We can also queue an email job. We already did that in the Forgot Password command.
                    // For Welcome Email, we queue it here:
                    let admin_record = sqlx::query!(
                        "SELECT email FROM users WHERE id = $1", admin_id
                    ).fetch_optional(&pool).await;
                    
                    if let Ok(Some(u)) = admin_record {
                        let job_payload = serde_json::json!({
                            "type": "welcome_email",
                            "email": u.email
                        });

                        let _ = state.job_engine().enqueue(
                            "notification",
                            job_payload,
                            Some(tenant_id)
                        ).await.map_err(|e| error!("Failed to queue welcome email: {}", e));
                    }
                }
                _ => {} // Ignore other events
            }
        }
    });
}
