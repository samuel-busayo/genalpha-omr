//! GenAlpha OMR API — Library root
//!
//! Exposes all internal modules for use by `main.rs` and integration tests.
//!
//! Module responsibilities:
//! - `config`      — Environment-driven configuration
//! - `db`          — SQLx pool factory + migration runner + seed
//! - `error`       — AppError enum → HTTP responses
//! - `logging`     — Structured tracing initialization
//! - `middleware`  — Tower middleware (tenant, auth, audit, request_id)
//! - `permissions` — RBAC permission matrix
//! - `response`    — API response wrappers (ApiSuccess, Paginated, etc.)
//! - `router`      — Route assembly
//! - `state`       — AppState (Arc-wrapped shared resources)
//! - `features`    — Feature-based vertical slice modules

pub mod config;
pub mod db;
pub mod error;
pub mod logging;
pub mod middleware;
pub mod permissions;
pub mod response;
pub mod router;
pub mod state;
pub mod storage;
pub mod cache;
pub mod jobs;
pub mod workers;
pub mod events;
pub mod metrics;
pub mod context;
pub mod flags;
pub mod signing;
pub mod features;
