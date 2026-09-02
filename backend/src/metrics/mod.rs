//! Metrics Infrastructure.
//!
//! Exposes OpenTelemetry metrics for Prometheus scraping.
//! Includes standard request counters, job processing metrics, and synchronization histograms.

use metrics::{counter, histogram};
use std::time::Duration;

/// Initialize the global metrics recorder and Prometheus exporter.
pub fn init() {
    // In a full implementation, this sets up `opentelemetry_prometheus::exporter()`
    // and registers it with the `metrics` facade.
    // For now, this is the infrastructure stub.
}

// ── Application Metric Helpers ────────────────────────────────────────────────

/// Record an HTTP request count and duration.
pub fn record_request(method: &str, path: &str, status: u16, duration: Duration) {
    let labels = [
        ("method", method.to_string()),
        ("path", path.to_string()),
        ("status", status.to_string()),
    ];
    counter!("http_requests_total", &labels).increment(1);
    histogram!("http_request_duration_seconds", &labels).record(duration.as_secs_f64());
}

/// Record a background job execution.
pub fn record_job(worker_name: &str, status: &str, duration: Duration) {
    let labels = [
        ("worker", worker_name.to_string()),
        ("status", status.to_string()),
    ];
    counter!("background_jobs_total", &labels).increment(1);
    histogram!("background_job_duration_seconds", &labels).record(duration.as_secs_f64());
}

/// Record an OMR offline synchronization event.
pub fn record_sync(tenant_id: &str, sheet_count: usize) {
    let labels = [("tenant_id", tenant_id.to_string())];
    counter!("omr_syncs_total", &labels).increment(1);
    counter!("omr_sheets_synced_total", &labels).increment(sheet_count as u64);
}
