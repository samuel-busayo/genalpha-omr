# GenAlpha OMR Mobile Companion — Environment Setup

## Environment Variable Schema

This mobile app uses **Expo Environment Variables**. Every client-side configuration variable must be prefixed with `EXPO_PUBLIC_`.

The environment properties are validated at build time/runtime boot via Zod inside `src/config/env.ts`.

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `EXPO_PUBLIC_API_BASE_URL` | URL | `http://localhost:8000/api/v1` | Target URL for Axum REST API endpoints |
| `EXPO_PUBLIC_SYNC_URL` | WS URL | `ws://localhost:8000/ws/sync` | Realtime sync WebSocket endpoints |
| `EXPO_PUBLIC_VISION_PROVIDER` | Enum | `local` | OMR vision parser (`local` / `cloud`) |
| `EXPO_PUBLIC_ENVIRONMENT` | Enum | `development` | Target execution context (`development` / `production` / `test`) |
| `EXPO_PUBLIC_BUILD_MODE` | Enum | `debug` | Build flag (`debug` / `release`) |
| `EXPO_PUBLIC_LOG_LEVEL` | Enum | `debug` | Log output gates (`debug` / `info` / `warn` / `error`) |
| `EXPO_PUBLIC_REQUEST_TIMEOUT_MS` | Number | `30000` | Axios connection timeout (30 seconds) |
| `EXPO_PUBLIC_MAX_RETRY_ATTEMPTS`| Number | `3` | Maximum number of exponential query retries |

---

## Setting up EAS Build profiles

Ensure you install the EAS CLI before attempting to build native binaries:
```bash
npm install -g eas-cli
```

Logging in to Expo developer account:
```bash
eas login
```

Register project with EAS:
```bash
eas project:init
```
EAS automatically reads the profile configurations defined inside the local `eas.json` file.
