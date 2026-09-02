//! JWT authentication middleware and extractor.
//!
//! Provides:
//! - `AuthUser` — an Axum extractor that validates the Bearer JWT and
//!   returns the decoded claims for the authenticated user.
//! - `OptionalAuthUser` — same but allows unauthenticated requests through.
//!
//! # Token Format
//! Access tokens are signed with HS256. Claims:
//! ```json
//! {
//!   "sub": "uuid-of-user",
//!   "tenant_id": "uuid-of-tenant",
//!   "role": "admin",
//!   "exp": 1234567890,
//!   "iat": 1234567890
//! }
//! ```

use axum::{
    async_trait,
    extract::{FromRequestParts, State},
    http::{header::AUTHORIZATION, request::Parts, StatusCode},
    response::{IntoResponse, Response},
    RequestPartsExt,
};
use jsonwebtoken::{decode, DecodingKey, Validation};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use std::str::FromStr;

use crate::error::AppError;
use crate::middleware::tenant::ResolvedTenant;
pub use jwt::create_jwt_pair;

/// Role levels for RBAC.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum UserRole {
    SuperAdmin,
    Admin,
    Examiner,
    Viewer,
}

impl UserRole {
    /// Returns `true` if this role has at least admin-level access.
    pub fn is_admin_or_above(&self) -> bool {
        matches!(self, UserRole::SuperAdmin | UserRole::Admin)
    }

    /// Returns `true` if this role can mark exams.
    pub fn can_mark(&self) -> bool {
        matches!(
            self,
            UserRole::SuperAdmin | UserRole::Admin | UserRole::Examiner
        )
    }
}

impl FromStr for UserRole {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s {
            "super_admin" => Ok(UserRole::SuperAdmin),
            "admin" => Ok(UserRole::Admin),
            "examiner" => Ok(UserRole::Examiner),
            "viewer" => Ok(UserRole::Viewer),
            _ => Err(format!("Invalid role: {}", s)),
        }
    }
}

/// JWT claims stored inside the access token.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    /// Subject — the user's UUID
    pub sub: Uuid,
    /// Tenant UUID (None for super admins not tied to a school)
    pub tenant_id: Option<Uuid>,
    /// User role
    pub role: UserRole,
    /// Issued-at timestamp (Unix seconds)
    pub iat: i64,
    /// Expiry timestamp (Unix seconds)
    pub exp: i64,
}

/// The authenticated user extracted from the JWT.
/// Use this as an Axum extractor in handlers that require authentication.
///
/// ```rust
/// async fn protected_handler(auth: AuthUser) -> impl IntoResponse {
///     format!("Hello, user {}", auth.claims.sub)
/// }
/// ```
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub claims: Claims,
}

/// Extracts and validates the Bearer JWT from the Authorization header.
/// Reads the JWT secret directly from AppState.
#[async_trait]
impl FromRequestParts<crate::state::AppState> for AuthUser {
    type Rejection = Response;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &crate::state::AppState,
    ) -> Result<Self, Self::Rejection> {
        let jwt_secret = state.config().jwt_secret.clone();

        let auth_header = parts
            .headers
            .get(AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| AppError::Unauthorized.into_response())?;

        let token = auth_header
            .strip_prefix("Bearer ")
            .ok_or_else(|| AppError::Unauthorized.into_response())?;

        let token_data = decode::<Claims>(
            token,
            &DecodingKey::from_secret(jwt_secret.as_bytes()),
            &Validation::default(),
        )
        .map_err(|_| AppError::Unauthorized.into_response())?;

        // Extract tenant from extensions and verify it matches the token's tenant_id
        let resolved_tenant = parts.extensions.get::<ResolvedTenant>();
        if let Some(ResolvedTenant::School(ref tenant_info)) = resolved_tenant {
            if token_data.claims.tenant_id != Some(tenant_info.id) {
                tracing::warn!(
                    token_tenant = ?token_data.claims.tenant_id,
                    resolved_tenant = ?tenant_info.id,
                    resolved_slug = %tenant_info.slug,
                    "Tenant ID mismatch in AuthUser extraction"
                );
                return Err(AppError::Unauthorized.into_response());
            }
        }

        Ok(AuthUser {
            claims: token_data.claims,
        })
    }
}

/// JWT utility functions used by the auth feature module.
pub mod jwt {
    use chrono::Utc;
    use jsonwebtoken::{encode, EncodingKey, Header};
    use uuid::Uuid;

    use super::{Claims, UserRole};

    /// Generate a signed JWT access token.
    pub fn generate_access_token(
        user_id: Uuid,
        tenant_id: Option<Uuid>,
        role: UserRole,
        secret: &str,
        ttl_secs: i64,
    ) -> Result<String, jsonwebtoken::errors::Error> {
        let now = Utc::now().timestamp();
        let claims = Claims {
            sub: user_id,
            tenant_id,
            role,
            iat: now,
            exp: now + ttl_secs,
        };

        encode(
            &Header::default(),
            &claims,
            &EncodingKey::from_secret(secret.as_bytes()),
        )
    }

    /// Validate a JWT and return its claims.
    pub fn validate_token(
        token: &str,
        secret: &str,
    ) -> Result<Claims, jsonwebtoken::errors::Error> {
        let token_data = jsonwebtoken::decode::<Claims>(
            token,
            &jsonwebtoken::DecodingKey::from_secret(secret.as_bytes()),
            &jsonwebtoken::Validation::default(),
        )?;
        Ok(token_data.claims)
    }

    /// Generates both access and refresh tokens
    pub fn create_jwt_pair(
        user_id: Uuid,
        role: UserRole,
        tenant_id: Option<Uuid>,
        secret: &str,
        access_ttl_secs: u64,
        refresh_ttl_secs: u64,
    ) -> Result<(String, String, u64), jsonwebtoken::errors::Error> {
        let access_token = generate_access_token(
            user_id,
            tenant_id,
            role,
            secret,
            access_ttl_secs as i64,
        )?;
        
        // Simple refresh token generator for now (in real life, maybe JWT or opaque)
        use rand::RngCore;
        let mut key = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut key);
        let refresh_token = hex::encode(key);

        Ok((access_token, refresh_token, access_ttl_secs))
    }
}
