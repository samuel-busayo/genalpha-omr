# GenAlpha OMR Mobile Companion — Development Guide

## Environment Setup

1. **Verify Node.js Version**:
   Ensure you are using Node.js 18 or higher.
   ```bash
   node --version
   ```

2. **Initialize Local Configuration**:
   Copy `.env.example` to create your local development settings:
   ```bash
   cp .env.example .env.development
   ```

3. **Install npm dependencies**:
   ```bash
   npm install --legacy-peer-deps --ignore-scripts
   ```

---

## Local Development Execution

Start the local Expo server:
```bash
npm run start
```

For platform-specific testing:
- **Web Preview**: `npm run web` (or press `w` in the terminal)
- **Android Simulator**: `npm run android` (or press `a` in the terminal)
- **iOS Simulator**: `npm run ios` (or press `i` in the terminal)

---

## Verification Commands

Run code format, types validation, and linting checks before committing:

- **Format Code**:
  ```bash
  npm run format
  ```
- **Lint Check**:
  ```bash
  npm run lint
  ```
- **Static TypeScript validation**:
  ```bash
  npm run type-check
  ```
- **Jest tests suite**:
  ```bash
  npm run test
  ```
- **Expo Doctor diagnostics**:
  ```bash
  npm run doctor
  ```
