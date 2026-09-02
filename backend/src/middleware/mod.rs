//! Middleware module.
//!
//! This tower middleware stack is applied globally to all requests:
//!
//! 1. `tenant` — Resolves the school tenant from the `Host` header.
//! 2. `auth`   — Validates JWT and populates the authenticated user context.
//! 3. `audit`  — Writes audit log entries for mutating operations.

pub mod audit;
pub mod auth;
pub mod tenant;
