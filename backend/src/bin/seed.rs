//! Seed binary — run with `cargo run --bin seed`
//!
//! Populates the database with development/test data.
//! Only intended for non-production environments.

use genalpha_omr_api::{config::Config, db, logging};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    dotenvy::dotenv().ok();

    let config = Config::from_env()?;

    if config.is_production() {
        eprintln!("ERROR: Seed binary must not run in production. APP_ENV=production detected.");
        std::process::exit(1);
    }

    logging::init(&config);

    let pool = db::create_pool(&config).await?;
    db::run_migrations(&pool).await?;
    db::seed::run(&pool).await?;

    println!("\n✅  Database seeded successfully!\n");
    println!("  Super Admin:    superadmin@omr.genalphaedtech.com / password123");
    println!("  Greenfield:     admin@greenfield.edu.ng / password123");
    println!("  StMarys:        admin@stmarys.edu.ng / password123");

    Ok(())
}
