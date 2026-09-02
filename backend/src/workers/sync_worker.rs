//! Sync processor background worker.
//! Phase 10 implementation.

use async_trait::async_trait;
use serde_json::Value;
use uuid::Uuid;
use crate::error::AppResult;
use super::JobHandler;

pub struct SyncWorker;

#[async_trait]
impl JobHandler for SyncWorker {
    fn worker_name(&self) -> &'static str {
        "sync_processor"
    }

    async fn process(&self, _job_id: Uuid, _tenant_id: Option<Uuid>, _payload: Value) -> AppResult<Value> {
        todo!("SyncWorker::process")
    }
}
