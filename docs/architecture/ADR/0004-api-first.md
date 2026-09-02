# ADR 0004: API-First Architecture

## Context
GenAlpha OMR will have a web dashboard, an iOS app, an Android app, and future integrations (like SchMgtPortal). The platform must act as the central source of truth for all of these clients without duplicating business logic.

## Decision
The backend will be strictly **API-First**, implemented in Rust using the Axum framework. 
- It will serve JSON exclusively over REST (under `/api/v1`).
- All clients (Web, iOS, Android) consume the exact same API.
- We will maintain shared TypeScript interfaces (via `@genalpha-omr/types`) mapped directly to the Rust DTOs.
- OpenAPI specification will act as the contract.

## Consequences
- **Positive:** Complete decoupling of frontend and backend. Reusability of endpoints across web and mobile. Fast performance characteristics from Rust.
- **Negative:** Requires rigorous API versioning (v1, v2) to avoid breaking mobile clients which might be running older application versions.

## Alternatives Considered
1. **Server-Side Rendering (SSR) / HTMX:** Discarded because mobile applications require a raw JSON API anyway; SSR would mean building the UI logic twice.
2. **GraphQL:** Discarded in favor of REST to keep the caching layer simple and HTTP-native, which aligns better with our offline sync batching strategy.
