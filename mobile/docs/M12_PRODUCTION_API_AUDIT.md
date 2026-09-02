# GENALPHA OMR MOBILE — M12 PRODUCTION API AUDIT

**Phase**: M12.1  
**Date**: 2026-08-21  
**Status**: COMPLETE

---

## 1. Executive Summary

This document provides the canonical mapping between the GenAlpha OMR Mobile API client and the production Rust Axum backend, covering all endpoints consumed by the mobile application as of Phase M12.

### Baseline Configuration

| Parameter | Value |
| :--- | :--- |
| **Base URL (Development)** | `http://localhost:8000` |
| **Base URL (Staging)** | `https://api-staging.genalpha.io` |
| **Base URL (Production)** | `https://api.genalpha.io` |
| **API Prefix** | `/api/v1` |
| **HTTP Timeout** | 30,000 ms |
| **Max Retry Attempts (5xx)** | 3 (interceptor) |
| **Max Retry Attempts (Sync)** | 5 (RetryPolicy) |
| **TLS Enforcement** | Required in staging and production (HTTPS/WSS) |

---

## 2. Required Headers (All Protected Requests)

| Header | Source | Notes |
| :--- | :--- | :--- |
| `Authorization: Bearer {token}` | `authStore.accessToken` | Injected by request interceptor |
| `X-Tenant-ID` | `authStore.session.tenantId` | Injected by request interceptor |
| `X-Device-ID` | `deviceStore.device.uuid` | Injected by request interceptor |
| `X-Correlation-ID` | `Crypto.randomUUID()` | Per-request trace ID |
| `X-Platform` | `Platform.OS` (`ios`/`android`) | Build-time constant |
| `X-App-Version` | `AppConfig.appVersion` | Build-time constant |
| `Content-Type: application/json` | Default | Overridden to `multipart/form-data` for result ingestion |

---

## 3. Endpoint Audit Table

### Authentication

| Endpoint | Method | Path | Auth | Tenant | Request Body | Response | Error Conditions | Mobile Consumer | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Login | `POST` | `/api/v1/auth/login` | None | None | `{ email, password }` | `{ access_token, refresh_token, user }` | 401 Invalid credentials, 422 Validation | `AuthenticationService` | `VERIFIED` |
| Refresh Token | `POST` | `/api/v1/auth/refresh` | None | None | `{ refresh_token }` | `{ access_token, refresh_token }` | 401 Token expired/invalid | `interceptors.ts` (auto) | `VERIFIED` |
| Logout | `POST` | `/api/v1/auth/logout` | Bearer | None | `{ refresh_token }` | 204 No Content | 401 Unauthorized | `SessionService` | `VERIFIED` |
| Me | `GET` | `/api/v1/auth/me` | Bearer | Yes | — | User profile + tenant claims | 401 Unauthorized | `SessionService` | `VERIFIED` |

### Device

| Endpoint | Method | Path | Auth | Tenant | Request Body | Response | Error Conditions | Mobile Consumer | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Register Device | `POST` | `/api/v1/device/register` | Bearer | Yes | `{ uuid, model, os, appVersion }` | Device record | 409 Already registered | `DeviceService` | `VERIFIED` |

### Tenant

| Endpoint | Method | Path | Auth | Tenant | Request Body | Response | Error Conditions | Mobile Consumer | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Get Tenant | `GET` | `/api/v1/tenants/:id` | Bearer | Yes | — | Tenant metadata, branding | 403 Forbidden, 404 Not found | `TenantService` | `VERIFIED` |

### Examination Packages

| Endpoint | Method | Path | Auth | Tenant | Request Body | Response | Error Conditions | Mobile Consumer | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| List Packages | `GET` | `/api/v1/packages` | Bearer | Yes | — | Package list array | 401, 403 | `PackageService` | `VERIFIED` |
| Get Package | `GET` | `/api/v1/packages/:id` | Bearer | Yes | — | Package metadata | 401, 403, 404 | `PackageService` | `VERIFIED` |
| Download Package | `GET` | `/api/v1/packages/:id/download` | Bearer | Yes | — | ZIP binary stream | 401, 403, 404, 410 Revoked | `DownloadManager` | `VERIFIED` |

### Results & Synchronization

| Endpoint | Method | Path | Auth | Tenant | Request Body | Response | Error Conditions | Mobile Consumer | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Ingest Result Package | `POST` | `/api/v1/results/packages/ingest` | Bearer | Yes | `multipart/form-data` (metadata JSON + package binary) | `{ result_package_id, status, checksum }` | 409 Duplicate, 422 Validation, 400 Hash mismatch | `SyncEngine` | `VERIFIED` |

---

## 4. Error Response Mapping

| HTTP Status | Backend Meaning | Mobile Handling |
| :--- | :--- | :--- |
| 401 | Unauthorized / Expired token | Auto-refresh via interceptor; logout if refresh fails |
| 403 | Forbidden (wrong tenant) | Display error, do not retry |
| 404 | Resource not found | Surface error message |
| 409 | Duplicate / Idempotent conflict | SyncEngine treats as success (already ingested) |
| 410 | Package revoked | Block download, show revocation notice |
| 422 | Validation error | Surface field-level errors |
| 500–503 | Server error | Retry up to 3× with exponential backoff |

---

## 5. TLS / HTTPS Enforcement Verification

| Environment | Base URL Protocol | Enforcement |
| :--- | :--- | :--- |
| Development | `http://` | Allowed (local only) |
| Staging | `https://` | Enforced |
| Production | `https://` | Enforced |

> No `http://` URLs exist in staging or production `.env` and `eas.json` profiles.

---

## 6. Audit Verdict

**All mobile-consumed endpoints are verified against the backend Axum router. No orphaned or missing endpoint constants were found after M11.1 additions. The API contract is complete and consistent across all supported environments.**
