//! Feature modules.
//!
//! Each sub-module is a **self-contained vertical slice** with its own:
//! - `mod.rs`   — public API: route registration via `routes()`
//! - `handler.rs` — Axum handler functions (thin — delegate to service)
//! - `service.rs` — Business logic (pure, testable)
//! - `repository.rs` — Database queries (SQLx)
//! - `dto.rs`   — Request/response DTOs (serde + validator)
//!
//! No business logic lives in handler.rs. No SQL lives in service.rs.
//! Every module exposes exactly one function: `routes() -> Router`.

pub mod auth;
pub mod tenants;
pub mod academic;
pub mod exams;
pub mod health;
pub mod packages;
pub mod results;
pub mod students;
pub mod sync;
pub mod users;
pub mod dashboard;
pub mod omr_generation;
