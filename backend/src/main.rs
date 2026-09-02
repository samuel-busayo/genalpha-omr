use std::net::SocketAddr;

use tokio::net::TcpListener;
use tracing::info;

use genalpha_omr_api::{config::Config, db, logging, router, state::AppState};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // Load .env file (no-op if absent in production)
    dotenvy::dotenv().ok();

    // Load and validate config first — fails fast if required env vars are missing
    let config = Config::from_env()?;

    // Initialize structured logging (pretty in dev, JSON in prod)
    logging::init(&config);

    info!(
        version = env!("CARGO_PKG_VERSION"),
        environment = %config.app_env,
        "GenAlpha OMR API starting"
    );

    // Initialize database connection pool
    let db_pool = db::create_pool(&config).await?;

    // Run pending migrations automatically on startup
    db::run_migrations(&db_pool).await?;

    info!("Database pool ready, migrations applied");

    // Build application state (Arc-wrapped, cheap to clone per request)
    let state = AppState::new(config.clone(), db_pool);

    // Start background tenant setup listener
    genalpha_omr_api::features::tenants::setup::start_listener(state.clone()).await;

    // Start background job workers polling loop
    genalpha_omr_api::workers::start_all(state.clone()).await;

    // Build the full Axum router with all middleware layers
    let app = router::build(state);

    // Bind and serve
    let addr: SocketAddr = config.bind_address.parse()?;
    let listener = TcpListener::bind(addr).await?;

    info!(address = %addr, "Server listening — ready to serve requests");

    axum::serve(listener, app).await?;

    Ok(())
}
