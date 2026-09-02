//! Shared application state.
//!
//! `AppState` is Arc-cloned into every request handler by Axum.
//! It is the single source of truth for cross-cutting dependencies:
//! database pool, config, and any initialized service clients.

use std::sync::Arc;

use sqlx::PgPool;

use crate::config::Config;
use crate::events::EventBus;
use crate::jobs::{JobEngine, Job};
use serde_json::Value;
use uuid::Uuid;

#[derive(Clone)]
struct MockJobEngine;

#[async_trait::async_trait]
impl JobEngine for MockJobEngine {
    async fn enqueue(
        &self,
        _worker_name: &str,
        _payload: Value,
        _tenant_id: Option<Uuid>,
    ) -> crate::error::AppResult<Uuid> {
        Ok(Uuid::now_v7())
    }

    async fn fetch_next(&self, _worker_name: &str) -> crate::error::AppResult<Option<Job>> {
        Ok(None)
    }
    
    async fn complete(&self, _job_id: Uuid, _result: Option<Value>) -> crate::error::AppResult<()> {
        Ok(())
    }
    
    async fn fail(&self, _job_id: Uuid, _error: &str) -> crate::error::AppResult<()> {
        Ok(())
    }
}

/// Inner state — holds all shared resources.
struct Inner {
    config: Config,
    db_pool: PgPool,
    event_bus: EventBus,
    job_engine: Arc<dyn JobEngine>,
}

/// Application state shared across all request handlers.
///
/// Cheaply cloneable via `Arc` — Axum does this internally per request.
#[derive(Clone)]
pub struct AppState {
    inner: Arc<Inner>,
}

impl AppState {
    /// Construct a new `AppState` from config and a database pool.
    pub fn new(config: Config, db_pool: PgPool) -> Self {
        Self {
            inner: Arc::new(Inner { 
                config, 
                db_pool,
                event_bus: EventBus::new(),
                job_engine: Arc::new(MockJobEngine),
            }),
        }
    }

    /// Access application configuration.
    pub fn config(&self) -> &Config {
        &self.inner.config
    }

    /// Access the PostgreSQL connection pool.
    pub fn db(&self) -> &PgPool {
        &self.inner.db_pool
    }

    /// Access the Event Bus
    pub fn event_bus(&self) -> &EventBus {
        &self.inner.event_bus
    }

    /// Access the Job Engine
    pub fn job_engine(&self) -> &dyn JobEngine {
        self.inner.job_engine.as_ref()
    }
}
