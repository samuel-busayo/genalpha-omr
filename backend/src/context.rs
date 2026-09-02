//! Core Request Context.
//!
//! Groups all contextual information (Tenant, User, Request ID, Feature Flags)
//! into a single struct that can be extracted by any Axum handler.

use axum::{
    async_trait,
    extract::FromRequestParts,
    http::request::Parts,
};
use uuid::Uuid;

use crate::error::AppError;
use crate::middleware::auth::Claims;
use crate::middleware::tenant::ResolvedTenant;

/// The central context carried through every HTTP request.
#[derive(Debug, Clone)]
pub struct RequestContext {
    /// The globally unique request ID for tracing.
    pub request_id: Uuid,
    /// The correlation ID if this request is part of a larger distributed trace.
    pub correlation_id: Option<Uuid>,
    /// The resolved tenant from the Host header.
    pub tenant: ResolvedTenant,
    /// The authenticated user claims (if logged in).
    pub user: Option<Claims>,
}

#[async_trait]
impl<S> FromRequestParts<S> for RequestContext
where
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        // Extract Tenant (mandatory via TenantLayer)
        let tenant = parts
            .extensions
            .get::<ResolvedTenant>()
            .cloned()
            .unwrap_or(ResolvedTenant::SuperAdmin); // fallback or error

        // Extract User (optional, depends on AuthLayer)
        let user = parts.extensions.get::<Claims>().cloned();

        // Request ID (guaranteed by SetRequestIdLayer)
        let request_id = Uuid::new_v4();

        Ok(RequestContext {
            request_id,
            correlation_id: None, // Will extract x-correlation-id header later
            tenant,
            user,
        })
    }
}
