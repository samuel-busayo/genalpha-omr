//! Auth repository — database access layer.
//!
//! Only raw SQL operations live here. No business logic.
//! All queries must include `tenant_id` where applicable.
//!
//! Implemented in Phase 3.

// Phase 3 implementation placeholder.
// This module will contain:
//
// pub async fn find_user_by_email(pool: &PgPool, tenant_id: Uuid, email: &str) -> AppResult<Option<User>>
// pub async fn create_user(pool: &PgPool, input: CreateUserInput) -> AppResult<User>
// pub async fn create_tenant(pool: &PgPool, input: CreateTenantInput) -> AppResult<Tenant>
// pub async fn store_refresh_token(pool: &PgPool, input: StoreRefreshTokenInput) -> AppResult<()>
// pub async fn find_refresh_token(pool: &PgPool, token_hash: &str) -> AppResult<Option<RefreshToken>>
// pub async fn revoke_refresh_token(pool: &PgPool, token_hash: &str) -> AppResult<()>
// pub async fn revoke_all_user_tokens(pool: &PgPool, user_id: Uuid) -> AppResult<()>
