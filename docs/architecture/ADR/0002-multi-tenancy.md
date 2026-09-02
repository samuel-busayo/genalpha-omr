# ADR 0002: Hard Multi-Tenancy via Row-Level Tenant Isolation

## Context
GenAlpha OMR serves thousands of schools. We need a way to isolate data between schools securely, ensuring no cross-school data leakage, while maintaining a unified database schema for simplified operations and reporting.

## Decision
We will implement **Row-Level Tenant Isolation** using a mandatory `tenant_id` column on every tenant-scoped table in the PostgreSQL database.
- A `TenantLayer` middleware in Axum will resolve the tenant context from the `Host` header (e.g., `greenfield-omr.genalphaedtech.com` maps to Greenfield's `tenant_id`).
- This resolved `tenant_id` is injected into the `RequestContext`.
- Every SQL query accessing domain data *must* include `WHERE tenant_id = $1`.

## Consequences
- **Positive:** Operational simplicity (one database pool, one migration track). Easy global reporting for Super Admins.
- **Negative:** Risk of data leakage if a developer forgets to include `WHERE tenant_id = $1` in a query. (We mitigate this via code review and CQRS query boundaries).

## Alternatives Considered
1. **Database-per-tenant:** Discarded because managing thousands of Postgres databases/schemas introduces immense operational overhead and connection pooling limits.
2. **Schema-per-tenant:** Discarded for similar pooling and migration overhead reasons.
