//! Database module.
//!
//! Provides the SQLx connection pool factory, migration runner, and seed helper.
//! All database interactions happen through the pool — never raw connections.

pub mod seed;

use sqlx::{postgres::PgPoolOptions, PgPool};
use tracing::info;

use crate::config::Config;

/// Create and verify a PostgreSQL connection pool.
///
/// Uses `PgPoolOptions` configured from `Config`. Verifies the connection
/// by pinging the server before returning.
///
/// # Errors
/// Returns a `sqlx::Error` if the database is unreachable or credentials are wrong.
pub async fn create_pool(config: &Config) -> Result<PgPool, sqlx::Error> {
    let pool = PgPoolOptions::new()
        .max_connections(config.database_max_connections)
        .acquire_timeout(std::time::Duration::from_secs(5))
        .connect(&config.database_url)
        .await?;

    // Verify connectivity
    sqlx::query("SELECT 1").execute(&pool).await?;

    info!(
        max_connections = config.database_max_connections,
        "Database pool created successfully"
    );

    Ok(pool)
}

/// Run all pending SQLx migrations.
///
/// Migrations are embedded at compile time from the `migrations/` directory.
/// This is safe to call on every startup — SQLx tracks applied migrations.
pub async fn run_migrations(pool: &PgPool) -> Result<(), sqlx::migrate::MigrateError> {
    sqlx::migrate!("./migrations").run(pool).await?;
    info!("Database migrations applied successfully");
    Ok(())
}
