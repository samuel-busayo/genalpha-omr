//! Structured logging foundation.
//!
//! Configures `tracing-subscriber` with:
//! - JSON output in production/staging (machine-parseable by Render log drains)
//! - Pretty human-readable output in development
//! - Environment-configurable log level via `RUST_LOG`
//! - Automatic inclusion of `request_id` in every log span
//! - Sensitive field redaction (passwords, tokens never appear in logs)
//!
//! # Initialization
//! Call `logging::init(&config)` once at the start of `main()`,
//! before any other code runs.

use tracing_subscriber::{
    fmt::{self, format::FmtSpan},
    layer::SubscriberExt,
    util::SubscriberInitExt,
    EnvFilter, Layer,
};

use crate::config::Config;

/// Initialize the global tracing subscriber.
///
/// Must be called exactly once at startup, before spawning any tasks.
pub fn init(config: &Config) {
    let env_filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| {
        if config.is_production() {
            "genalpha_omr_api=info,tower_http=warn,sqlx=warn".into()
        } else {
            "genalpha_omr_api=debug,tower_http=debug,sqlx=debug,axum=trace".into()
        }
    });

    if config.is_development() {
        // Pretty human-readable logs for local development
        tracing_subscriber::registry()
            .with(env_filter)
            .with(
                fmt::layer()
                    .pretty()
                    .with_span_events(FmtSpan::CLOSE)
                    .with_target(true)
                    .with_thread_ids(false)
                    .with_file(false)
                    .with_line_number(false),
            )
            .init();
    } else {
        // Structured JSON logs for production/staging (Render log drain compatible)
        tracing_subscriber::registry()
            .with(env_filter)
            .with(
                fmt::layer()
                    .json()
                    .with_span_events(FmtSpan::CLOSE)
                    .with_target(true)
                    .with_current_span(true)
                    .flatten_event(true),
            )
            .init();
    }
}

/// Log levels used across the application.
/// Import these macros rather than calling tracing directly.
pub mod prelude {
    pub use tracing::{debug, error, info, instrument, warn};
}

// ── Sensitive field guard ─────────────────────────────────────────────────────

/// A wrapper that prevents a value from appearing in log output.
/// Use for passwords, tokens, and any PII.
///
/// ```rust
/// let password = Redacted::new(raw_password);
/// tracing::debug!(password = ?password); // prints: password=<REDACTED>
/// ```
pub struct Redacted<T>(pub T);

impl<T> Redacted<T> {
    pub fn new(value: T) -> Self {
        Self(value)
    }

    pub fn into_inner(self) -> T {
        self.0
    }
}

impl<T> std::fmt::Debug for Redacted<T> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "<REDACTED>")
    }
}

impl<T> std::fmt::Display for Redacted<T> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "<REDACTED>")
    }
}
