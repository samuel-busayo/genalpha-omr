# Authentication Infrastructure (Phase M2)

## Overview

GenAlpha OMR Mobile Companion supports two main authentication modes:
1. **Teacher Login**: Direct institutional authentication using `email + password`.
2. **Shared Marker Login**: A multi-user mode where markers sign in with institutional credentials and are then prompted for their name and optional marker ID.

All communications go through the Axum-based Rust backend.

---

## Identity Flow

```mermaid
sequenceDiagram
    participant UI as LoginScreen
    participant AS as AuthenticationService
    participant C as ApiClient
    participant B as Rust Backend

    UI->>AS: login(email, password, mode)
    AS->>C: POST /api/v1/auth/login
    C->>B: Send credentials
    B-->>C: Return AuthTokens & AuthUser profile
    C-->>AS: Parse payload
    AS->>AS: Decrypt JWT Expiry & Save UserSession
    AS-->>UI: Return session
    rect purple
        Note over UI,AS: If Shared Marker Mode
        UI->>UI: Prompt for Marker Name / ID
        UI->>AS: setMarkerIdentity(name, id)
    end
```

---

## JWT Lifecycle & Rotation

- **Access Token**: Short-lived, passed in the `Authorization` header as `Bearer <token>`.
- **Refresh Token**: Long-lived, stored securely, used to request new tokens.
- **Refresh Rotation Queue**: Multiple concurrent API failures on `401 Unauthorized` are queued. Only a single refresh request (`POST /api/v1/auth/refresh`) is dispatched. Upon success, queued requests are resolved and retried with the new access token.

---

## Offline Authentication

1. **Restoration**: On app startup, `SessionService` checks for cached user profile and tokens. If present and not expired, the session is restored.
2. **Offline Session capability**: A session is offline-capable if a valid refresh token exists in secure storage.
3. **Session Expiry**: If a token expires while offline, the app displays a warning banner. Access to offline resources (such as downloaded exam packages) is allowed based on cached session validation.
