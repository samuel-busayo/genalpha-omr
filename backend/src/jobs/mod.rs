//! Background Job Infrastructure.
//!
//! Provides a PostgreSQL-backed job queue utilizing `UPDATE ... FOR UPDATE SKIP LOCKED`
//! to ensure atomic fetching of jobs without deadlocks.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum JobStatus {
    #[serde(rename = "queued")]
    Queued,
    #[serde(rename = "running")]
    Running,
    #[serde(rename = "completed")]
    Completed,
    #[serde(rename = "failed")]
    Failed,
    #[serde(rename = "cancelled")]
    Cancelled,
}

impl std::fmt::Display for JobStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let s = match self {
            JobStatus::Queued => "queued",
            JobStatus::Running => "running",
            JobStatus::Completed => "completed",
            JobStatus::Failed => "failed",
            JobStatus::Cancelled => "cancelled",
        };
        write!(f, "{}", s)
    }
}

/// Represents a single background job record from the database.
#[derive(Debug, Serialize, Deserialize)]
pub struct Job {
    pub id: Uuid,
    pub tenant_id: Option<Uuid>,
    pub worker_name: String,
    pub payload: Value,
    pub status: String,
    pub progress: i32,
    pub result: Option<Value>,
    pub error: Option<String>,
    pub retries: i32,
    pub max_retries: i32,
    pub locked_at: Option<DateTime<Utc>>,
    pub started_at: Option<DateTime<Utc>>,
    pub completed_at: Option<DateTime<Utc>>,
    pub failed_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

// ── Database Engine (Stubbed for Phase 1.5) ────────────────────────────────

/// Job engine trait for enqueueing and polling jobs.
#[async_trait::async_trait]
pub trait JobEngine: Send + Sync {
    /// Enqueue a new job.
    async fn enqueue(
        &self,
        worker_name: &str,
        payload: Value,
        tenant_id: Option<Uuid>,
    ) -> crate::error::AppResult<Uuid>;

    /// Fetch the next available job, locking it atomically.
    async fn fetch_next(&self, worker_name: &str) -> crate::error::AppResult<Option<Job>>;
    
    /// Mark a job as completed.
    async fn complete(&self, job_id: Uuid, result: Option<Value>) -> crate::error::AppResult<()>;
    
    /// Mark a job as failed (handling retries internally).
    async fn fail(&self, job_id: Uuid, error: &str) -> crate::error::AppResult<()>;
}
