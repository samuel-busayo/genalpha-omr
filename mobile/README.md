# GenAlpha OMR — Marker Mobile Application (Phase M1 Foundation)

Built with **React Native / Expo SDK 57 (TypeScript)** for Android and iOS.

## Purpose

The Marker Mobile App is the secure, offline distribution consumer for GenAlpha OMR Exam Packages. This repository represents the completed **Phase M1 Mobile Foundation & Architecture** foundation that future mobile phases will build upon.

All core platform services, dependency setups, environment validations, global UI components, and state stores are fully implemented.

---

## Folder Structure

The application enforces a strict feature-based directory structure:

* `app/`: Expo Router file-based screens and group layouts
* `src/components/ui/`: Reusable UI components library consuming theme tokens
* `src/config/`: Runtime environment validators (Zod)
* `src/database/`: SQLite client with transaction migration runner
* `src/hooks/animations/`: Custom Reanimated animation hooks
* `src/localization/`: i18n English labels registry
* `src/providers/`: Theme, Database, and React Query Providers
* `src/store/`: Zustand global state managers
* `src/storage/`: Typed secure store & filesystem mapping initializers
* `src/utils/`: Multi-level logger and exception handling

---

## Architectural Guidelines

For details on coding practices, setup steps, and directory structures, please refer to the following documents inside `/docs`:

1. **[Architecture Design Manual](docs/ARCHITECTURE.md)**: Startup pipeline description and class interaction diagrams.
2. **[Directory Guide](docs/FOLDER_STRUCTURE.md)**: Absolute guide on file placement.
3. **[Development Manual](docs/DEVELOPMENT_GUIDE.md)**: Commands list, startup flows, and verification pipeline checks.
4. **[Coding Standards](docs/CODING_STANDARDS.md)**: Token requirements, logging, and query guidelines.
5. **[Environment Configuration](docs/ENVIRONMENT_SETUP.md)**: Zod validator schema configuration variables list.

---

## Getting Started

1. Set up your development environment:
   ```bash
   cd mobile
   cp .env.example .env.development
   npm install --legacy-peer-deps --ignore-scripts
   ```

2. Start the local server:
   ```bash
   npm run start
   ```

3. Verification Checkpoints:
   - **Type Checking**: `npm run type-check`
   - **Linter Check**: `npm run lint`
   - **Test Suite**: `npm run test`
   - **Doctor Diagnostics**: `npm run doctor`
