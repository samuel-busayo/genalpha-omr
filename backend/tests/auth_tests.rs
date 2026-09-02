use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use serde_json::{json, Value};
use tower::ServiceExt; // for `oneshot`

// In a real testing environment, we would use `testcontainers-rs` to spin up
// an ephemeral PostgreSQL database and pass it into `AppState`.
// Here we mock the integration test layout.

// use genalpha_omr_api::{config::Config, router, state::AppState};

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_registration_flow_success() {
    /*
    // 1. Setup mock AppState & DB
    let app = router::build(mock_state());

    // 2. Perform registration
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/auth/register")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "school_name": "Test Academy",
                        "slug": "test-academy",
                        "full_name": "John Doe",
                        "email": "admin@testacademy.edu",
                        "password": "SecurePassword123!",
                        "contact_email": "hello@testacademy.edu"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);

    let body = axum::body::to_bytes(response.into_body(), usize::MAX).await.unwrap();
    let body: Value = serde_json::from_slice(&body).unwrap();

    // 3. Verify Tokens
    assert!(body["tokens"]["access_token"].is_string());
    assert!(body["tokens"]["refresh_token"].is_string());

    // 4. Verify DB State (Tenant, User, Audit)
    let pool = mock_db_pool();
    let tenant_count = sqlx::query_scalar!("SELECT COUNT(*) FROM tenants WHERE slug = 'test-academy'")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(tenant_count, Some(1));
    */
}

#[tokio::test]
#[ignore = "Requires live database"]
async fn test_registration_duplicate_slug_rejected() {
    /*
    let app = router::build(mock_state());

    // Insert existing tenant
    // ...

    // Perform registration with same slug
    let response = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/auth/register")
                .header("Content-Type", "application/json")
                .body(Body::from(
                    json!({
                        "school_name": "Another Academy",
                        "slug": "existing-slug",
                        "full_name": "Jane Doe",
                        "email": "jane@another.edu",
                        "password": "SecurePassword123!",
                        "contact_email": "contact@another.edu"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    */
}
