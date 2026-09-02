//! Export processor background worker.
//! Phase 10 implementation.

use async_trait::async_trait;
use serde_json::Value;
use uuid::Uuid;
use crate::error::AppResult;
use super::JobHandler;

pub struct ExportWorker;

#[async_trait]
impl JobHandler for ExportWorker {
    fn worker_name(&self) -> &'static str {
        "export_processor"
    }

    async fn process(&self, _job_id: Uuid, _tenant_id: Option<Uuid>, _payload: Value) -> AppResult<Value> {
        todo!("ExportWorker::process")
    }
}
