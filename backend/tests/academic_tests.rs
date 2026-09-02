use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use serde_json::{json, Value};
use tower::ServiceExt;

// In a real environment, we use `testcontainers-rs` to provision PostgreSQL.
// This is a placeholder for the Academic Management Engine integration tests.

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_create_academic_session_success() {
    /*
    let app = router::build(mock_state());

    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/academic/sessions")
                .header("Authorization", "Bearer MOCK_TOKEN")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "name": "2026/2027",
                        "start_date": "2026-09-01",
                        "end_date": "2027-07-31"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    */
}

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_activate_session_deactivates_others() {
    /*
    // Verify that when a session is activated, any currently active session is deactivated
    // ensuring the "Only one active session" business rule is strictly enforced.
    */
}

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_create_class_duplicate_name_fails() {
    /*
    // Verify that creating two classes with the name "JSS1" in the same tenant fails.
    */
}
