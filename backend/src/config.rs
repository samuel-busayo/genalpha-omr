//! Application configuration.
//!
//! All configuration is loaded from environment variables at startup.
//! Use `Config::from_env()` after calling `dotenvy::dotenv().ok()`.
//!
//! Never hardcode values. All secrets must come from environment.

use serde::Deserialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum ConfigError {
    #[error("Missing or invalid environment variable: {0}")]
    Env(#[from] envy::Error),
}

/// Full application configuration resolved from environment variables.
#[derive(Debug, Clone, Deserialize)]
pub struct Config {
    // ── Server ──────────────────────────────────────────────────────────────
    /// Socket address to bind the HTTP server. Default: `0.0.0.0:8080`
    #[serde(default = "default_bind_address")]
    pub bind_address: String,

    /// Application environment: `development` | `staging` | `production`
    #[serde(default = "default_app_env")]
    pub app_env: String,

    // ── Database ─────────────────────────────────────────────────────────────
    /// Full PostgreSQL connection string.
    /// Example: `postgres://user:password@host:5432/genalpha_omr`
    pub database_url: String,

    /// Maximum number of connections in the pool.
    #[serde(default = "default_db_max_connections")]
    pub database_max_connections: u32,

    // ── JWT ──────────────────────────────────────────────────────────────────
    /// Secret key for signing JWT access tokens. Must be ≥ 32 chars.
    pub jwt_secret: String,

    /// Access token lifetime in seconds. Default: 900 (15 minutes)
    #[serde(default = "default_access_token_ttl")]
    pub jwt_access_token_ttl_secs: i64,

    /// Refresh token lifetime in seconds. Default: 604800 (7 days)
    #[serde(default = "default_refresh_token_ttl")]
    pub jwt_refresh_token_ttl_secs: i64,

    // ── Package Signing ──────────────────────────────────────────────────────
    /// Master HMAC secret for exam package signing (per-tenant secrets are
    /// derived from this using the tenant ID as a context key).
    pub package_signing_secret: String,

    // ── Email (Resend) ────────────────────────────────────────────────────────
    /// Resend API key.
    #[serde(default)]
    pub resend_api_key: String,

    /// From address for all transactional emails.
    #[serde(default = "default_email_from")]
    pub email_from: String,

    // ── SchMgtPortal Bridge (optional) ────────────────────────────────────────
    /// Base URL of SchMgtPortal API. Used for student import and result push.
    pub schmgt_portal_api_url: Option<String>,

    /// Internal API secret for SchMgtPortal service-to-service calls.
    pub schmgt_portal_api_secret: Option<String>,

    // ── Frontend ─────────────────────────────────────────────────────────────
    /// Comma-separated list of allowed CORS origins.
    /// Example: `https://app.omr.genalphaedtech.com,http://localhost:5173`
    #[serde(default = "default_cors_origins")]
    pub cors_allowed_origins: String,

    // ── Super Admin Domain ───────────────────────────────────────────────────
    /// The host for the super admin panel. Default: `admin-omr.genalphaedtech.com`
    #[serde(default = "default_super_admin_host")]
    pub super_admin_host: String,
}

impl Config {
    /// Load configuration from environment variables.
    ///
    /// # Errors
    /// Returns `ConfigError::Env` if any required variable is missing or invalid.
    pub fn from_env() -> Result<Self, ConfigError> {
        envy::from_env::<Config>().map_err(ConfigError::Env)
    }

    /// Returns `true` if running in development mode.
    pub fn is_development(&self) -> bool {
        self.app_env == "development"
    }

    /// Returns `true` if running in production mode.
    pub fn is_production(&self) -> bool {
        self.app_env == "production"
    }

    /// Returns the list of allowed CORS origins as a `Vec<String>`.
    pub fn cors_origins(&self) -> Vec<String> {
        self.cors_allowed_origins
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect()
    }
}

// ── Defaults ──────────────────────────────────────────────────────────────────

fn default_bind_address() -> String {
    "0.0.0.0:8080".to_string()
}

fn default_app_env() -> String {
    "development".to_string()
}

fn default_db_max_connections() -> u32 {
    10
}

fn default_access_token_ttl() -> i64 {
    900 // 15 minutes
}

fn default_refresh_token_ttl() -> i64 {
    604_800 // 7 days
}

fn default_email_from() -> String {
    "GenAlpha OMR <noreply@omr.genalphaedtech.com>".to_string()
}

fn default_cors_origins() -> String {
    "http://localhost:5173".to_string()
}

fn default_super_admin_host() -> String {
    "admin-omr.genalphaedtech.com".to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cors_origins_parsing() {
        let mut config = Config {
            bind_address: "0.0.0.0:8080".to_string(),
            app_env: "development".to_string(),
            database_url: "postgres://localhost/test".to_string(),
            database_max_connections: 5,
            jwt_secret: "supersecretkey1234567890123456789012".to_string(),
            jwt_access_token_ttl_secs: 900,
            jwt_refresh_token_ttl_secs: 604_800,
            package_signing_secret: "packagesecret".to_string(),
            resend_api_key: "re_test".to_string(),
            email_from: "test@example.com".to_string(),
            schmgt_portal_api_url: None,
            schmgt_portal_api_secret: None,
            cors_allowed_origins: "https://app.example.com, http://localhost:5173".to_string(),
            super_admin_host: "admin-omr.genalphaedtech.com".to_string(),
        };

        let origins = config.cors_origins();
        assert_eq!(origins.len(), 2);
        assert_eq!(origins[0], "https://app.example.com");
        assert_eq!(origins[1], "http://localhost:5173");

        config.app_env = "production".to_string();
        assert!(config.is_production());
        assert!(!config.is_development());
    }
}
