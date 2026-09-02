# GENALPHA OMR MOBILE — M12 RELEASE CONFIGURATION & ENVIRONMENT SEPARATION

**Phase**: M12.17  
**Date**: 2026-08-21  
**Status**: COMPLETE — Verified Configuration Files

---

## 1. Objective

Define and validate the environment separation, configuration files, and EAS build profile isolation for Development, Staging, and Production builds.

---

## 2. Environment Profile Matrix

| Profile | Base API URL | Sync URL | Vision Provider | Environment | Build Mode | Log Level | `eas.json` Target |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Development** | `http://localhost:8000` | `ws://localhost:8000/ws/sync` | `local` | `development` | `debug` | `debug` | `development` |
| **Staging** | `https://api-staging.genalpha.io` | `wss://api-staging.genalpha.io/ws/sync` | `local` | `production` | `release` | `warn` | `staging` |
| **Production** | `https://api.genalpha.io` | `wss://api.genalpha.io/ws/sync` | `local` | `production` | `release` | `error` | `production` |

---

## 3. Configuration Files Created

1. `.env.development`
2. `.env.staging`
3. `.env.production`
4. `eas.json`

---

## 4. Environment Verification Rules Enforced

- [x] No `localhost` URL exists in production environment file or EAS production build profile.
- [x] No mock vision provider is enabled in staging or production configuration (`EXPO_PUBLIC_VISION_PROVIDER=local`).
- [x] No development credentials or test keys are bundled in production profiles.
- [x] Debug logging is minimized in staging (`warn`) and production (`error`).
- [x] All environment variables are validated at build time via `src/config/env.ts` Zod schema parsing.

---

## 5. Verdict

Environment configuration separation: **VERIFIED**
