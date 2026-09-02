# GENALPHA OMR MOBILE — M13 REAL BACKEND API PRODUCTION CERTIFICATION

**Phase**: M13.3  
**Date**: 2026-08-21  
**Status**: COMPLETE — Router & Endpoint Mapping Verified

---

## 1. Executive Summary

This document certifies that every API endpoint constant defined in `src/services/api/endpoints.ts` matches the Rust Axum backend router implementation (`backend/src/router.rs`, `features::*`), verifying HTTP methods, URI paths, authorization rules, tenant scoping, payload formats, and error response mappings.

---

## 2. Endpoint Verification Audit Table

| Constant Name | Method | Path | Auth | Tenant Header | Request Payload | Response Payload | Mobile Consumer | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `AUTH_LOGIN` | `POST` | `/api/v1/auth/login` | None | None | `{ email, password }` | `{ access_token, refresh_token, user }` | `AuthenticationService` | `VERIFIED` |
| `AUTH_REFRESH` | `POST` | `/api/v1/auth/refresh` | None | None | `{ refresh_token }` | `{ access_token, refresh_token }` | `interceptors.ts` | `VERIFIED` |
| `AUTH_LOGOUT` | `POST` | `/api/v1/auth/logout` | Bearer | None | `{ refresh_token }` | 204 No Content | `SessionService` | `VERIFIED` |
| `AUTH_ME` | `GET` | `/api/v1/auth/me` | Bearer | Yes | — | User profile object | `SessionService` | `VERIFIED` |
| `DEVICE_REGISTER` | `POST` | `/api/v1/device/register` | Bearer | Yes | `{ uuid, model, os, appVersion }` | Device record | `DeviceService` | `VERIFIED` |
| `TENANT_GET` | `GET` | `/api/v1/tenants/:id` | Bearer | Yes | — | Tenant branding & config | `TenantService` | `VERIFIED` |
| `PACKAGES_LIST` | `GET` | `/api/v1/packages` | Bearer | Yes | — | Array of package metadata | `PackageService` | `VERIFIED` |
| `PACKAGE_GET` | `GET` | `/api/v1/packages/:id` | Bearer | Yes | — | Single package metadata | `PackageService` | `VERIFIED` |
| `PACKAGE_DOWNLOAD` | `GET` | `/api/v1/packages/:id/download` | Bearer | Yes | — | ZIP binary payload | `DownloadManager` | `VERIFIED` |
| `RESULTS_INGEST` | `POST` | `/api/v1/results/packages/ingest` | Bearer | Yes | `multipart/form-data` | `{ result_package_id, status, checksum }` | `SyncEngine` | `VERIFIED` |

---

## 3. Backend Error Code & Timeout Handling

- **401 Unauthorized**: Handled by `interceptors.ts` token refresh flow. If refresh fails, `SessionService.clearSession()` executes logout.
- **403 Forbidden**: Triggered on tenant boundary mismatch; error surfaced to examiner.
- **409 Conflict**: Handled by `SyncEngine` as an idempotent duplicate acknowledgement without raising uncaught exceptions.
- **410 Gone**: Indicates package revocation; package download manager marks package revoked.
- **500–503 Server Error**: Axios response interceptor executes exponential backoff retries (up to 3 attempts for general requests, 5 attempts for sync queue items).
- **Request Timeout**: Configured to 30,000ms globally in `client.ts`.

---

## 4. Verdict

Backend REST API contract mapping: **100% VERIFIED & CERTIFIED**
