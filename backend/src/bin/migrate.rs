use sqlx::postgres::PgPoolOptions;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let database_url = "postgres://postgres:passwordmay27@localhost:5432/genalpha_omr";
    println!("Connecting to database...");
    let pool = PgPoolOptions::new()
        .max_connections(1)
        .connect(database_url)
        .await?;

    println!("Applying migration...");
    sqlx::query(
        "ALTER TABLE exams
         ADD COLUMN IF NOT EXISTS exam_date     DATE,
         ADD COLUMN IF NOT EXISTS duration_mins INTEGER CHECK (duration_mins > 0),
         ADD COLUMN IF NOT EXISTS term          TEXT CHECK (term IN ('First Term', 'Second Term', 'Third Term'));"
    )
    .execute(&pool)
    .await?;

    println!("Migration applied successfully!");
    Ok(())
}
