//! Package builder background worker.
//! Phase 8 implementation.

use async_trait::async_trait;
use serde_json::Value;
use uuid::Uuid;
use crate::error::AppResult;
use super::JobHandler;

pub struct PackageWorker;

#[async_trait]
impl JobHandler for PackageWorker {
    fn worker_name(&self) -> &'static str {
        "package_builder"
    }

    async fn process(&self, _job_id: Uuid, _tenant_id: Option<Uuid>, _payload: Value) -> AppResult<Value> {
        todo!("PackageWorker::process")
    }
}
