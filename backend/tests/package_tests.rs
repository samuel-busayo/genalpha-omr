use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use serde_json::{json, Value};
use tower::ServiceExt;

// In a real environment, we use `testcontainers-rs` to provision PostgreSQL.
// This is a placeholder for the Exam Package Engine integration tests.

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_generate_package_pipeline_hashes_and_signs() {
    /*
    // Verify that invoking the `/packages/exam/:id/generate` pipeline
    // correctly retrieves mock exam/student data, hashes them into `manifest.json`,
    // and that the resulting `signature.sig` validates correctly with the Ed25519 public key.
    */
}

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_generate_package_increments_version() {
    /*
    // Verify that generating a package for an exam that already has version 1
    // correctly creates a package with version 2 and status 'generated'.
    */
}

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_generate_package_fails_if_exam_not_ready() {
    /*
    // Verify that attempting to package an exam in 'draft' status
    // returns a 400 Bad Request error.
    */
}
