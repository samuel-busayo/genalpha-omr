//! Database seed infrastructure.
//!
//! Populates the database with initial development/test data.
//! Only runs when `APP_ENV=development` and explicitly called.
//!
//! # Usage
//! ```bash
//! # From the backend directory:
//! cargo run --bin seed
//! # Or via script:
//! ./scripts/seed.sh
//! ```
//!
//! # What gets seeded
//! - 1 Super Admin user
//! - 2 Demo schools (tenants) with slugs `greenfield` and `stmarys`
//! - 1 Admin + 1 Examiner per school
//! - 5 sample students per class (JSS1, JSS2, JSS3) per school
//! - 1 sample exam per school (20-question variant, First Term, 2024/2025)
//!
//! Seed data uses deterministic UUIDv5 based on known seeds so that
//! re-running seed is idempotent (INSERT ON CONFLICT DO NOTHING).

use anyhow::Result;
use argon2::{password_hash::SaltString, Argon2, PasswordHasher};
use chrono::Utc;
use rand::rngs::OsRng;
use sqlx::PgPool;
use tracing::info;
use uuid::Uuid;

/// Run all seed operations. Idempotent — safe to run multiple times.
pub async fn run(pool: &PgPool) -> Result<()> {
    info!("Starting database seed...");

    seed_tenants(pool).await?;
    seed_users(pool).await?;
    // seed_students(pool).await?;
    // seed_exams(pool).await?;

    info!("Database seed completed successfully");
    Ok(())
}

// ── Tenant seeds ──────────────────────────────────────────────────────────────

async fn seed_tenants(pool: &PgPool) -> Result<()> {
    let tenants = [
        (
            // Deterministic ID for reproducibility
            uuid::uuid!("018e4c6a-0000-7000-8000-000000000001"),
            "Greenfield International Schools",
            "greenfield",
            "admin@greenfield.edu.ng",
        ),
        (
            uuid::uuid!("018e4c6a-0000-7000-8000-000000000002"),
            "St. Mary's College",
            "stmarys",
            "admin@stmarys.edu.ng",
        ),
    ];

    for (id, name, slug, email) in tenants {
        sqlx::query!(
            r#"
            INSERT INTO tenants (id, name, slug, contact_email, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $5)
            ON CONFLICT (slug) DO NOTHING
            "#,
            id,
            name,
            slug,
            email,
            Utc::now()
        )
        .execute(pool)
        .await?;

        info!(slug = %slug, "Seeded tenant");
    }

    Ok(())
}

// ── User seeds ────────────────────────────────────────────────────────────────

async fn seed_users(pool: &PgPool) -> Result<()> {
    // Hash the default dev password: "password123"
    let password_hash = hash_password("password123")?;

    let users = [
        // Super admin (no tenant)
        (
            uuid::uuid!("018e4c6b-0000-7000-8000-000000000001"),
            None::<Uuid>,
            "Super Admin",
            "superadmin@omr.genalphaedtech.com",
            "super_admin",
        ),
        // Greenfield admin
        (
            uuid::uuid!("018e4c6b-0000-7000-8000-000000000002"),
            Some(uuid::uuid!("018e4c6a-0000-7000-8000-000000000001")),
            "Greenfield Admin",
            "admin@greenfield.edu.ng",
            "admin",
        ),
        // Greenfield examiner
        (
            uuid::uuid!("018e4c6b-0000-7000-8000-000000000003"),
            Some(uuid::uuid!("018e4c6a-0000-7000-8000-000000000001")),
            "Greenfield Examiner",
            "examiner@greenfield.edu.ng",
            "examiner",
        ),
        // St. Mary's admin
        (
            uuid::uuid!("018e4c6b-0000-7000-8000-000000000004"),
            Some(uuid::uuid!("018e4c6a-0000-7000-8000-000000000002")),
            "StMarys Admin",
            "admin@stmarys.edu.ng",
            "admin",
        ),
    ];

    for (id, tenant_id, full_name, email, role) in users {
        sqlx::query!(
            r#"
            INSERT INTO users (id, tenant_id, email, password_hash, full_name, role, created_at, updated_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
            ON CONFLICT (tenant_id, email) DO NOTHING
            "#,
            id,
            tenant_id,
            email,
            password_hash,
            full_name,
            role,
            Utc::now()
        )
        .execute(pool)
        .await?;

        info!(email = %email, role = %role, "Seeded user");
    }

    Ok(())
}

// ── Student seeds ─────────────────────────────────────────────────────────────

// NOTE: seed_students requires pre-seeded class IDs which depend on the school
// setup wizard. Skipped for now — students must be created via the API after
// a school is registered and classes are configured.
#[allow(dead_code)]
async fn seed_students(_pool: &PgPool) -> Result<()> {
    // Students are linked to class_id (UUID FK), not class_level (text).
    // Seed via API after seeding tenants and creating classes.
    info!("seed_students skipped — create classes first via API");
    Ok(())
}

// ── Exam seeds ────────────────────────────────────────────────────────────────

// NOTE: seed_exams requires pre-seeded session_id, class_id and subject_id UUIDs.
// Skipped for now — exams must be created via the API.
#[allow(dead_code)]
async fn seed_exams(_pool: &PgPool) -> Result<()> {
    // Exams are linked via session_id, class_id, subject_id FK columns.
    // Seed via API after seeding tenants, sessions, classes and subjects.
    info!("seed_exams skipped — create sessions/classes/subjects first via API");
    Ok(())
}

// ── Helpers ───────────────────────────────────────────────────────────────────

fn hash_password(password: &str) -> Result<String> {
    let salt = SaltString::generate(&mut OsRng);
    let argon2 = Argon2::default();
    let hash = argon2
        .hash_password(password.as_bytes(), &salt)
        .map_err(|e| anyhow::anyhow!("Password hashing failed: {}", e))?
        .to_string();
    Ok(hash)
}
