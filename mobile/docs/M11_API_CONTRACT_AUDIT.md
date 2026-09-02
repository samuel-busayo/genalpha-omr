# GENALPHA OMR MOBILE — M11 BACKEND ↔ MOBILE API CONTRACT AUDIT

---

## 1. Executive Summary
This document provides a canonical audit comparing the mobile API client calls ([endpoints.ts](file:///c:/Users/sammy_coord/genalpha_omr/mobile/src/services/api/endpoints.ts), [client.ts](file:///c:/Users/sammy_coord/genalpha_omr/mobile/src/services/api/client.ts)) against the backend Rust Axum endpoints ([router.rs](file:///c:/Users/sammy_coord/genalpha_omr/backend/src/router.rs), feature modules) and `openapi.yaml`.

---

## 2. API Endpoint Mapping & Audit Table

| Mobile Constant | Method | Endpoint Path | Backend Handler | Audit Status | Notes / Discrepancies |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `AUTH_LOGIN` | `POST` | `/api/v1/auth/login` | `features::auth::login::handle` | `VERIFIED MATCH` | Consumes `email`, `password`. Returns JWT `access_token`, `refresh_token`, `user` profile with `tenant_id`. |
| `AUTH_REFRESH` | `POST` | `/api/v1/auth/refresh` | `features::auth::refresh::handle` | `VERIFIED MATCH` | Consumes `{ refresh_token }`. Returns new `access_token` and `refresh_token`. |
| `AUTH_LOGOUT` | `POST` | `/api/v1/auth/logout` | `features::auth::logout::handle` | `VERIFIED MATCH` | Revokes `refresh_token` server-side. |
| `AUTH_ME` | `GET` | `/api/v1/auth/me` | `features::auth::me::handle` | `VERIFIED MATCH` | Protected route returning authenticated user context. |
| `DEVICE_REGISTER` | `POST` | `/api/v1/device/register` | `features::device::register::handle` | `VERIFIED MATCH` | Registers device hardware UUID & fingerprint. |
| `TENANT_GET` | `GET` | `/api/v1/tenants/:id` | `features::tenants::get_tenant::handle` | `VERIFIED MATCH` | Resolves tenant metadata and theme branding. |
| `PACKAGES_LIST` | `GET` | `/api/v1/packages` | `features::packages::queries::list_packages` | `ADDED M11` | Lists available exam packages for authenticated examiner's tenant. |
| `PACKAGE_GET` | `GET` | `/api/v1/packages/:id` | `features::packages::queries::get_package` | `ADDED M11` | Returns exam package metadata. |
| `PACKAGE_DOWNLOAD` | `GET` | `/api/v1/packages/:id/download` | `features::packages::commands::download_package` | `ADDED M11` | Returns download payload and updates status to `downloaded`. |
| `RESULTS_INGEST` | `POST` | `/api/v1/results/packages/ingest` | `features::results::commands::ingest_result_package` | `VERIFIED MATCH` | Multipart payload (`metadata` JSON + `package` binary). Returns status & checksum. |

---

## 3. Discrepancy Fixes Applied in M11
1. **Base URL Normalization**: Resolved base URL in `AppConfig` to `http://localhost:8000` to prevent duplicate `/api/v1/api/v1/` route generation in Axios.
2. **Missing Package Endpoints Added**: Registered `PACKAGES_LIST`, `PACKAGE_GET`, and `PACKAGE_DOWNLOAD` in [endpoints.ts](file:///c:/Users/sammy_coord/genalpha_omr/mobile/src/services/api/endpoints.ts).
3. **Idempotent 409 & 422 Handling**: `SyncEngine` handles server 409 responses as idempotent duplications without throwing uncaught exceptions.
