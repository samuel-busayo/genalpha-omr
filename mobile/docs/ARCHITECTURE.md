# GenAlpha OMR Mobile Companion — Architecture Guide

## Overview

The GenAlpha OMR Mobile Companion application is built on top of Expo (React Native) utilizing a feature-centric structure and offline-first principles.

### Key Pillars

1. **Deterministic Design System Tokens**:
   - Styling parameters (Colors, Typography scales, Spacings, Radius dimensions, Layering Elevations, Motion Durations, etc.) are strictly centralized under `src/theme/tokens/`.
   - Hardcoded visual styles inside views are prohibited. NativeWind utility definitions or standard StyleSheet selectors are built from token configurations.

2. **Decoupled Local DB Schema & Storage**:
   - Local state is backed by SQLite (`expo-sqlite`) using a structured transaction migration framework.
   - Database WAL configuration ensures performant concurrent read/write locks, keeping thread overhead off UI layouts.

3. **Asynchronous Startup Pipeline**:
   - The root initialization gate (`app/_layout.tsx`) holds splash visibility until environment checks, filesystem directories initialization, SQLite migration validation, and auth sessions verification resolve successfully.

4. **Cryptographic Package Security**:
   - Transacted OMR package ZIP files will have double-hashed signatures validation (using `tweetnacl` Ed25519) to enforce immutable results packages.

---

## Startup Pipeline

```mermaid
graph TD
    AppLaunch[Application Launch] --> PreventHide[Prevent Splash Hide]
    PreventHide --> InitEnv[Load & Validate Environment Configuration]
    InitEnv --> InitFS[Initialise Filesystem Directory Mappings]
    InitFS --> InitDB[Initialize SQLite Client & run WAL synchronous mode]
    InitDB --> RunMigrations[Validate & Apply Migration Registry]
    RunMigrations --> LoadTheme[Restore persists school theme parameters]
    LoadTheme --> VerifyAuth[Check secure storage auth tokens & user profiles]
    VerifyAuth --> InitDevice[Initialise Device Identity & build fingerprint]
    InitDevice --> InitServices[Initialise Connectivity, Biometrics & Permissions stores]
    InitServices --> GateReady{Pipeline Complete?}
    GateReady -- Yes --> HideSplash[Hide Splash Screen & render Routes]
    GateReady -- No --> GateReady
```

---

## Navigation & Security Guards

The application uses standard navigation guards located under `src/components/guards/` to declare security and networking rules on layouts:

1. **`AuthGuard`**: Redirects to `/(auth)/login` if the user session is not authenticated.
2. **`GuestGuard`**: Redirects authenticated users from `/(auth)/*` screens to `/(app)/dashboard`.
3. **`SessionGuard`**: Validates the access token status. If expired with no refresh capability, forces logout redirect.
4. **`NetworkGuard`**: Renders a custom offline notice banner or blocks operations requiring internet access.
5. **`PermissionGuard`**: Validates dynamic hardware permissions (e.g. Camera, Storage) and requests them if needed.
6. **`DeviceTrustGuard`**: Ensures the device identity and registration status are fully validated on start.

