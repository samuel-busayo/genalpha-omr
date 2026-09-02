//! Worker Infrastructure.
//!
//! Provides the base traits and registers the specific feature workers.
//! Workers implement the `JobHandler` trait to process jobs fetched from the `JobEngine`.

use async_trait::async_trait;
use serde_json::Value;
use uuid::Uuid;
use crate::error::AppResult;

pub mod package_worker;
pub mod sync_worker;
pub mod export_worker;
pub mod notification_worker;

/// A handler that processes a specific type of background job.
#[async_trait]
pub trait JobHandler: Send + Sync {
    /// The name of the worker queue this handler processes (e.g., "package_builder").
    fn worker_name(&self) -> &'static str;

    /// Process the job payload.
    async fn process(&self, job_id: Uuid, tenant_id: Option<Uuid>, payload: Value) -> AppResult<Value>;
}

pub async fn start_all(state: crate::state::AppState) {
    tracing::info!("Starting background job workers...");
    // In a real implementation, we would spawn a tokio task per worker that continuously
    // polls the job engine using `state.job_engine().fetch_next(...)`.
    // For Phase 2, we just register them so they can be triggered manually or in tests.
}
