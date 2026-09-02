//! Notification Worker
//!
//! Processes email and SMS background jobs using Resend.

use async_trait::async_trait;
use resend_rs::{Client as Resend, types::SendEmail};
use serde::Deserialize;
use serde_json::Value;
use tracing::{error, info};
use uuid::Uuid;

use crate::{
    config::Config,
    error::{AppError, AppResult},
    workers::JobHandler,
};

#[derive(Deserialize)]
#[serde(tag = "type")]
enum NotificationPayload {
    #[serde(rename = "welcome_email")]
    WelcomeEmail { email: String },
    #[serde(rename = "password_reset")]
    PasswordReset { email: String, token: String },
}

pub struct NotificationWorker {
    config: Config,
    resend: Option<Resend>,
}

impl NotificationWorker {
    pub fn new(config: Config) -> Self {
        let resend = if !config.resend_api_key.is_empty() {
            Some(Resend::new(&config.resend_api_key))
        } else {
            None
        };
        Self { config, resend }
    }
}

#[async_trait]
impl JobHandler for NotificationWorker {
    fn worker_name(&self) -> &'static str {
        "notification"
    }

    async fn process(&self, job_id: Uuid, _tenant_id: Option<Uuid>, payload: Value) -> AppResult<Value> {
        let notification: NotificationPayload = serde_json::from_value(payload.clone())
            .map_err(|e| AppError::Validation(format!("Invalid notification payload: {}", e)))?;

        let resend = match &self.resend {
            Some(r) => r,
            None => {
                info!("RESEND_API_KEY not set. Mocking email delivery for job {}.", job_id);
                return Ok(serde_json::json!({"status": "mocked"}));
            }
        };

        let from = if self.config.email_from.is_empty() { "GenAlpha OMR <noreply@omr.genalphaedtech.com>".to_string() } else { self.config.email_from.clone() };

        match notification {
            NotificationPayload::WelcomeEmail { email } => {
                info!(%email, "Sending welcome email");
                let email_options = SendEmail::new(from, vec![email.clone()], "Welcome to GenAlpha OMR!")
                .with_html(
                    "<h1>Welcome to GenAlpha OMR</h1><p>We are excited to have your school on board. Log in to complete your setup.</p>",
                );

                resend.emails.send(email_options).await.map_err(|e| {
                    error!("Resend API error: {}", e);
                    AppError::Internal(anyhow::anyhow!("Email delivery failed".to_string()))
                })?;
            }
            NotificationPayload::PasswordReset { email, token } => {
                info!(%email, "Sending password reset email");
                let reset_link = format!("https://app.omr.genalphaedtech.com/reset-password?token={}", token);
                
                let email_options = SendEmail::new(from, vec![email.clone()], "Reset your GenAlpha OMR password")
                .with_html(
                    &format!("<h1>Password Reset</h1><p>Click <a href='{}'>here</a> to reset your password.</p>", reset_link),
                );

                resend.emails.send(email_options).await.map_err(|e| {
                    error!("Resend API error: {}", e);
                    AppError::Internal(anyhow::anyhow!("Email delivery failed".to_string()))
                })?;
            }
        }

        Ok(serde_json::json!({"status": "sent"}))
    }
}
