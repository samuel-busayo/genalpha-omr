# Synchronization Engine Architecture (Phase M9)

## Overview
The Synchronization Engine manages offline result queues, network connectivity detection, background job scheduling, exponential backoff retries, and server acknowledgement verification.

## Core Services
- **`SyncQueueEngine`**: SQLite queue management with deterministic idempotency keys (`tenant:exam:student:revision:device`).
- **`SyncEngine`**: Handles API requests via `apiClient`, server acknowledgement verification, and background synchronization.
- **`RetryPolicy`**: Exponential backoff (`base: 2s`, `max: 300s`, `maxAttempts: 5`). Classifies errors into retryable (network timeout, 5xx, 429) vs non-retryable (400, 401, 403, 404).
- **`BackgroundTaskManager`**: Periodic background task runner executing queue uploads every 60s when connected.

## API Endpoint Contract
- **POST** `/api/v1/results/packages/ingest`
- **Headers**: `Content-Type: multipart/form-data`, `X-Idempotency-Key`
- **Response**: `200 OK` (`{ result_package_id, status: "verified", checksum }`) or `409 Conflict` (idempotent duplicate upload handling).
