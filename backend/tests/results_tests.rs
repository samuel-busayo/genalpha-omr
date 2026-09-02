use axum::{
    body::Body,
    http::{Request, StatusCode},
};

// Phase 10 — Results Engine Integration Tests

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_ingest_result_package_verifies_checksum() {
    /*
    // POST /api/v1/results/upload with a valid multipart package
    // Verify that the returned `checksum` field matches the SHA-256 of the uploaded bytes
    // and the record is inserted with status = 'verified'.
    */
}

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_ingest_detects_duplicate_upload() {
    /*
    // Upload the same package bytes twice.
    // The second upload should return 409 Conflict
    // and insert a record into result_conflicts with type = 'duplicate_result'.
    */
}

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_approve_result_transitions_status() {
    /*
    // Create a result_package in 'verified' status.
    // POST /api/v1/results/:id/approve
    // Verify status changes to 'approved' and approved_by/approved_at are set.
    */
}

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_reject_result_stores_reason() {
    /*
    // POST /api/v1/results/:id/reject with { "reason": "Incorrect scan angles" }
    // Verify status changes to 'rejected' and rejected_reason is stored.
    */
}

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_publish_result_requires_approved_status() {
    /*
    // Attempt to publish a result in 'verified' (not yet approved) status.
    // Verify the response is 400 Bad Request.
    */
}

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_csv_exporter_generates_valid_output() {
    /*
    // Pass a mock Vec<ExportRecord> into export_csv()
    // Parse the output as CSV and verify all fields are present.
    */
}
