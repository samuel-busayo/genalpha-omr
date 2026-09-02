# Changelog

All notable changes to GenAlpha OMR will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Phase 1.5 — Enterprise Infrastructure Completion
#### Added
- **CQRS:** Restructured feature modules around Commands and Queries.
- **Event Bus:** Asynchronous internal domain events via `tokio::sync::broadcast`.
- **Storage Abstraction:** Pluggable `StorageProvider` for Local/S3/MinIO/Supabase.
- **Cache Abstraction:** Pluggable `CacheProvider` for Memory/Redis.
- **Background Jobs:** PostgreSQL-backed background job queue utilizing `SKIP LOCKED`.
- **Workers:** Base infrastructure for async background processing.
- **Observability:** OpenTelemetry and Prometheus metric stubs.
- **Security:** Global security headers (CSP, HSTS, X-Frame-Options) mounted in Axum Router.
- **Feature Flags:** Environment-driven toggles via `FeatureFlagProvider`.
- **Request Context:** Global Axum extractor injecting Tenant, Auth, and Tracing metadata into handlers.
- **Package Signing:** Ed25519 digital signature infrastructure via `ed25519-dalek`.
- **ADRs:** Architecture Decision Records for offline-first design, jobs, API, and multi-tenancy.

### Phase 1 — Project Scaffold & DevOps
#### Added
- Root workspace structure (`backend/`, `frontend/`, `mobile/`, `docs/`)
- Rust/Axum backend scaffold with Cargo workspace manifest
- AppState, AppError, Config, DB pool factory
- Middleware tower stack: tenant resolver, JWT auth guard, audit logger
- Initial PostgreSQL schema migration (tenants, users, refresh_tokens, audit_logs, exams, students)
- React + Vite + TypeScript frontend scaffold
- TailwindCSS with GenAlpha Design System tokens
- shadcn/ui component library initialization
- TanStack Query + React Router setup
- OpenAPI 3.1 specification skeleton
- GitHub Actions CI workflow
- Render deployment configuration
- Vercel deployment configuration
- Root README, CHANGELOG, .gitignore

---

## [0.1.0] — TBD
### Notes
- Phase 1 completion: fully working scaffold with database connection, tenant resolution, and hello-world endpoint.
