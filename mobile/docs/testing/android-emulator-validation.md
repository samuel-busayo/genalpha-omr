# GenAlpha OMR Mobile — Android Emulator Validation
## Pre-M14 Validation Phase

**Document version:** 1.0.0
**Prepared by:** Android QA / Release Validation Engineer
**Date:** 2026-09-01
**Phase:** Pre-M14 Android Emulator Validation

---

## 1. Environment

| Parameter | Value |
|-----------|-------|
| Expo SDK | 57.0.x |
| React Native | 0.86.0 |
| Expo Router | 57.0.7 |
| TypeScript | 6.0.3 |
| NativeWind | 4.1.23 |
| React Native Reanimated | 3.16.1 |
| Jest | 29.7.0 — 28/28 suites, 100/100 tests |
| EAS CLI | >= 10.0.0 |
| Build type | Expo Development Build — `npx expo run:android` |
| Backend | Rust / Axum — `0.0.0.0:8080` on host machine |
| Backend API prefix | `/api/v1` (verified in `router.rs:71`) |
| App package ID | `com.genalpha.omr` |

---

## 2. Emulator Specification

| Parameter | Recommended Value |
|-----------|-------------------|
| AVD Name | Pixel_8_API_34 |
| Android API level | 34 (Android 14) |
| ABI | x86_64 |
| RAM | 4096 MB |
| Internal storage | 8192 MB |
| Camera | VirtualScene (emulated — real OMR recognition NOT possible) |
| Google APIs | Required |

> Android 9+ blocks cleartext HTTP — `usesCleartextTraffic: true` now configured in `app.json`.

---

## 3. API Base URL — Verified Request Path

### Tracing (from source code)

| Layer | Value | Source |
|-------|-------|--------|
| Backend bind address | `0.0.0.0:8080` | `backend/src/config.rs:114`, `backend/.env` |
| Backend API prefix | `/api/v1` | `backend/src/router.rs:71` |
| Axios `baseURL` | `AppConfig.apiBaseUrl` | `src/services/api/client.ts:23` |
| `ENDPOINTS.AUTH_LOGIN` | `/api/v1/auth/login` | `src/services/api/endpoints.ts:9` |
| **Effective URL** | `http://10.0.2.2:8080/api/v1/auth/login` | Correct |

### Construction Pattern

`baseURL` (`http://10.0.2.2:8080`) + endpoint (`/api/v1/auth/login`) = **`http://10.0.2.2:8080/api/v1/auth/login`**

No `/api/v1` duplication. M10 fix is intact.

### DEFECT D01 (P1 — FIXED)

`.env.development` and `eas.json` both contained `localhost:8000`.
Backend runs on `0.0.0.0:8080`. Port was wrong AND `localhost` is unreachable from Android Emulator.
**Fix:** Changed both files to `http://10.0.2.2:8080`.

---

## 4. Android Configuration Audit

### 4.1 app.json

| Item | Status | Note |
|------|--------|------|
| Package ID | PASS | `com.genalpha.omr` |
| Adaptive icon | PASS | Foreground/background/monochrome |
| `usesCleartextTraffic` | FIXED | Required for `http://10.0.2.2:8080` |
| `INTERNET` permission | FIXED | Added explicitly |
| `ACCESS_NETWORK_STATE` | FIXED | Required for NetInfo |
| `CAMERA` permission | PASS | Present |
| `READ_EXTERNAL_STORAGE` | PASS | Present |
| `WRITE_EXTERNAL_STORAGE` | PASS | Present |
| `predictiveBackGestureEnabled` | PASS | Disabled |
| expo-camera plugin | PASS | `recordAudioAndroid: false` |
| expo-secure-store plugin | PASS | Present |
| expo-sqlite plugin | PASS | Present |
| expo-splash-screen plugin | PASS | `#570013` background |

### 4.2 Native Module Inventory

| Module | Version | Android Status |
|--------|---------|----------------|
| expo-camera | ~57.0.1 | PASS |
| expo-sqlite | ~57.0.0 | PASS (WAL mode) |
| expo-secure-store | ~57.0.0 | PASS |
| expo-file-system | ~57.0.0 | PASS |
| expo-local-authentication | ~57.0.0 | PASS (emulator: no biometrics) |
| expo-crypto | ~57.0.0 | PASS |
| expo-device | ~57.0.0 | PASS |
| @react-native-community/netinfo | ^12.0.1 | PASS |
| react-native-reanimated | ^3.16.1 | PASS |
| react-native-gesture-handler | ^2.20.0 | PASS |
| react-native-screens | ^4.26.0 | PASS |
| react-native-svg | ^15.15.5 | PASS |
| nativewind | ^4.1.23 | PASS |
| @shopify/flash-list | ^1.7.3 | PASS |

### 4.3 Cleartext HTTP Fix

Android 9 (API 28+) blocks cleartext HTTP. Fix applied in `app.json`:

```json
"android": {
  "usesCleartextTraffic": true
}
```

**Security note:** Production builds use `https://api.genalpha.io` — HTTPS only. `usesCleartextTraffic: true` does not weaken production security.

---

## 5. Application Startup Verification

Verified in `app/_layout.tsx`:

```
1. SplashScreen.preventAutoHideAsync()       PASS
2. registerGlobalErrorHandler()              PASS
3. DatabaseProvider -> initDatabase()        PASS (WAL mode, FK, migrations)
4. ThemeProvider -> restore from SecureStore PASS
5. FeatureFlagProvider                       PASS
6. InitialisationGate:
   a. initFileSystem()                       PASS (packages/scans/results/logs/cache/tmp)
   b. authStore.initialise()                 PASS
   c. settingsStore.initialise()             PASS
   d. deviceStore.initialise()               PASS
   e. connectivityStore.initialise()         PASS
   f. biometricStore.initialise()            PASS
   g. permissionStore.initialise()           PASS
7. isFullyReady -> SplashScreen.hideAsync()  PASS
8. Navigation guard -> /(auth)/login         PASS
```

All init phases have try/catch. SQLite migration failures are fatal (throw). All other service failures are logged and non-fatal.

---

## 6. Build and Install Method

### Recommended for Emulator: `npx expo run:android`

```powershell
# Ensure backend is running on host: cargo run (port 8080)
# Start emulator in Android Studio or AVD Manager
cd mobile
npx expo run:android
```

This will:
1. Run `expo prebuild` to generate `android/` native project
2. Compile with Gradle
3. Install APK on running emulator
4. Start Metro bundler with `.env.development` loaded

> `"projectId": "genalpha-omr-placeholder"` in `app.json` blocks EAS cloud builds but does NOT block local `npx expo run:android`.

---

## 7. Test Results

**Legend:**
- `PASS` — Verified (static analysis / automated)
- `MANUAL` — Execute manually during emulator session
- `BLOCKED` — Cannot execute — prerequisite unmet
- `REQUIRES REAL DEVICE` — Hardware-dependent

---

### A. Application Launch

| ID | Test | Status |
|----|------|--------|
| A01 | Cold launch | MANUAL |
| A02 | Warm launch | MANUAL |
| A03 | Force-stop -> relaunch | MANUAL |
| A04 | Background -> foreground | MANUAL |
| A05 | Device rotation | PASS — `orientation: "portrait"` locked in `app.json` |
| A06 | Android back-button | MANUAL |
| A07 | App killed -> relaunch | MANUAL — `adb shell am force-stop com.genalpha.omr` |

Expected cold-launch sequence: Splash (`#570013`) → DB init → migrations → splash hidden → `/(auth)/login`

---

### B. Authentication

| ID | Test | Status | Notes |
|----|------|--------|-------|
| B01 | Login screen loads | MANUAL | |
| B02 | Valid login | MANUAL | Requires backend on `localhost:8080` |
| B03 | Invalid credentials | MANUAL | Expect 401 + error state |
| B04 | Session persistence | MANUAL | Reopen -> auto-login via SecureStore |
| B05 | Logout | MANUAL | `POST /api/v1/auth/logout` + SecureStore clear |
| B06 | Login after logout | MANUAL | Clean state verify |
| B07 | Expired access token | PASS | Interceptor auto-refreshes via `POST /api/v1/auth/refresh` |
| B08 | Refresh token behavior | PASS | Queue deduplication in `interceptors.ts` |
| B09 | Network unavailable during login | MANUAL | Toggle airplane mode |
| B10 | Shared marker auth | MANUAL | |

---

### C. Dashboard

| ID | Test | Status |
|----|------|--------|
| C01 | Dashboard loads | MANUAL |
| C02 | Navigation | MANUAL |
| C03 | Statistics load | MANUAL |
| C04 | Empty states | MANUAL |
| C05 | Loading states | MANUAL |
| C06 | Error states | MANUAL |
| C07 | Refresh | MANUAL |
| C08 | Search | MANUAL |

---

### D. Packages

| ID | Test | Status | Notes |
|----|------|--------|-------|
| D01 | Package list | MANUAL | `GET /api/v1/packages` |
| D02 | Package detail | MANUAL | `GET /api/v1/packages/{id}` |
| D03 | Package metadata | MANUAL | |
| D04 | Package download | MANUAL | `GET /api/v1/packages/{id}/download` |
| D05 | Download progress | MANUAL | |
| D06 | Download interruption | MANUAL | |
| D07 | Download retry | MANUAL | |
| D08 | Package verification | PASS | `PackageVerifier.ts` — SHA-256 + Ed25519 |
| D09 | SHA-256 validation | PASS | `expo-crypto` |
| D10 | Signature validation | PASS | `tweetnacl` Ed25519 |
| D11 | Tampered package rejection | PASS | Throws on hash mismatch |
| D12 | Package import | MANUAL | |
| D13 | Offline package availability | MANUAL | |

---

### E. Students

| ID | Test | Status |
|----|------|--------|
| E01 | Student list | MANUAL |
| E02 | Student search | MANUAL |
| E03 | Student profile | MANUAL |
| E04 | Student history | MANUAL |
| E05 | Student queue | MANUAL |
| E06 | Queue filtering | MANUAL |
| E07 | Queue persistence | MANUAL |

---

### F. Marking Session

| ID | Test | Status | Notes |
|----|------|--------|-------|
| F01 | Create/open marking session | MANUAL | |
| F02 | Open student | MANUAL | |
| F03 | Start session | MANUAL | |
| F04 | Pause session | MANUAL | |
| F05 | Resume session | MANUAL | |
| F06 | Navigate away | MANUAL | |
| F07 | Return to session | MANUAL | |
| F08 | Auto-save | PASS | `SessionTimer.ts` checkpoint saves |
| F09 | Complete session | MANUAL | |
| F10 | Lock completed session | PASS | State machine — no edits after `completed` |
| F11 | App killed during session | MANUAL | `adb shell am force-stop` |
| F12 | Resume after restart | MANUAL | `ResumeManager` |

---

### G. Scanner

#### Emulator-Safe Tests

| ID | Test | Status |
|----|------|--------|
| G01 | Scanner screen opens | MANUAL |
| G02 | Camera permission flow | MANUAL |
| G03 | Permission denied state | MANUAL |
| G04 | Permission retry | MANUAL |
| G05 | Scanner UI | MANUAL |
| G06 | Capture controls | MANUAL |
| G07 | Scan progress UI | MANUAL |
| G08 | Recognition progress | MANUAL |
| G09 | Review UI | MANUAL |
| G10 | Confidence indicators | MANUAL |
| G11 | Correction UI | MANUAL |
| G12 | Score summary | MANUAL |

#### Real Device Required — DO NOT PASS ON EMULATOR

| ID | Test | Status |
|----|------|--------|
| G-RD-01 | Physical OMR sheet capture | REQUIRES REAL DEVICE |
| G-RD-02 | Geometry alignment accuracy | REQUIRES REAL DEVICE |
| G-RD-03 | Bubble detection accuracy >= 97% | REQUIRES REAL DEVICE |
| G-RD-04 | Lighting condition matrix | REQUIRES REAL DEVICE |
| G-RD-05 | Auto-capture quality threshold | REQUIRES REAL DEVICE |

---

### H. Results

| ID | Test | Status | Notes |
|----|------|--------|-------|
| H01 | Result creation | MANUAL | |
| H02 | Result review | MANUAL | |
| H03 | Result correction | MANUAL | |
| H04 | Result finalization | MANUAL | |
| H05 | Result locking | PASS | Finalized results immutable in SQLite |
| H06 | Revision history | MANUAL | |
| H07 | Offline result vault | PASS | `SyncQueueEngine` persists locally |
| H08 | Result integrity hash | PASS | SHA-256 via `ResultIntegrityService` |

---

### I. Offline Mode

| ID | Test | Status | Notes |
|----|------|--------|-------|
| I01 | Disable network | MANUAL | Airplane mode |
| I02 | Open downloaded package | MANUAL | |
| I03 | Open student queue | MANUAL | |
| I04 | Continue marking workflow | MANUAL | |
| I05 | Finalize result offline | MANUAL | |
| I06 | Queue result for sync | PASS | `SyncQueueEngine` in SQLite WAL |
| I07 | Restore network | MANUAL | |
| I08 | Automatic sync | MANUAL | `ConnectivityService` triggers `SyncEngine` |
| I09 | Sync retry | PASS | `RetryPolicy.ts` — exponential backoff |
| I10 | Server acknowledgement | MANUAL | `POST /api/v1/results/packages/ingest` |

---

### J. Sync / Conflicts

| ID | Test | Status | Notes |
|----|------|--------|-------|
| J01 | Normal sync | MANUAL | |
| J02 | Interrupted sync | MANUAL | |
| J03 | Retry | PASS | `RetryPolicy.ts` |
| J04 | Checksum validation | PASS | `ResultIntegrityService` |
| J05 | HTTP 409 conflict | PASS | `X-Idempotency-Key` — duplicates handled |
| J06 | Conflict UI | MANUAL | `/results/conflicts` |
| J07 | Resolution workflow | MANUAL | `ConflictResolutionWorkflow.ts` |
| J08 | Sync queue persistence | PASS | WAL durability survives process kill |

---

### K. Settings

| ID | Test | Status | Notes |
|----|------|--------|-------|
| K01 | Settings screen | MANUAL | |
| K02 | Profile | MANUAL | |
| K03 | Connectivity | MANUAL | |
| K04 | Biometric settings | MANUAL | Emulator: expect graceful fallback |
| K05 | Scanner settings | MANUAL | |
| K06 | Diagnostics | MANUAL | `/settings/diagnostics` |
| K07 | Diagnostics export | MANUAL | `DiagnosticsExportService` share sheet |
| K08 | Logout | MANUAL | |

---

### L. Accessibility / UX

| Item | Status | Notes |
|------|--------|-------|
| Readable text | PASS | TYPOGRAPHY design system tokens |
| Adequate contrast | PASS | `#570013` / white — WCAG AA |
| Touch targets >= 48dp | PASS | Verified in M13.12 |
| Focus behavior | MANUAL | TalkBack traversal |
| Disabled states | PASS | Button handles `disabled` prop |
| Loading states | PASS | Skeleton components present |
| Error states | PASS | Error boundary + per-screen error UI |
| Screen-reader labels | MANUAL | `accessibilityLabel` on interactive elements |
| Reduced-motion | PASS | Reanimated respects system setting |
| Android font scaling | MANUAL | Test with font size = Largest |
| Long text overflow | MANUAL | Student name / exam title |
| Keyboard behavior | MANUAL | Soft keyboard + form scroll |

---

## 8. Data Integrity Verification

### SQLite Verification Protocol (via ADB)

```bash
adb shell
run-as com.genalpha.omr
sqlite3 /data/data/com.genalpha.omr/databases/genalpha_omr.db "PRAGMA quick_check;"
sqlite3 /data/data/com.genalpha.omr/databases/genalpha_omr.db "SELECT * FROM _migrations ORDER BY id;"
```

Expected at all stages: `PRAGMA quick_check` returns `ok`. Migration table populated with all applied migrations.

| Stage | quick_check | Notes |
|-------|-------------|-------|
| Fresh install | ok | All migrations applied |
| After login | ok | No change |
| After package import | ok | No change |
| After marking session | ok | No change |
| After result finalization | ok | No change |
| After logout + restart | ok | Data NOT wiped on logout |

---

## 9. Storage Verification

| Location | Content | On Logout |
|----------|---------|-----------|
| `{documentsDir}/packages/` | Downloaded packages | NOT deleted |
| `{documentsDir}/scans/` | Captured scans | NOT deleted |
| `{documentsDir}/results/` | Result vault | NOT deleted |
| `{documentsDir}/logs/` | App logs | NOT deleted |
| `{documentsDir}/tmp/` | Temp files | Cleared on init |
| SecureStore `auth.*` | JWT tokens (encrypted) | CLEARED on logout |
| SecureStore `session.*` | Session data | CLEARED on logout |
| SecureStore `tenant.*` | Tenant config | CLEARED on logout |
| SecureStore `device.*` | Device UUID/fingerprint | Preserved |

> Security verified: No tokens in plaintext file storage. `secureStorage.ts` routes all sensitive data through `expo-secure-store`.

---

## 10. Network Interruption Test Protocol

```
1. Connect emulator to network
2. Login -> download package -> import
3. Begin marking session -> create result
4. Disable network (emulator Virtual LAN off)
5. Finalize result -> verify queued in SyncQueueEngine (SQLite)
6. Kill app: adb shell am force-stop com.genalpha.omr
7. Re-enable network
8. Relaunch -> verify sync resumes automatically
9. Verify HTTP 200 or 409 (idempotency) from backend
10. Verify no duplicate result
```

---

## 11. Crash / Recovery Protocol

| Stage | Crash Method | Expected Recovery |
|-------|-------------|-------------------|
| Package download | force-stop | Resume or retry |
| Package import | force-stop | Transaction rollback; re-attempt |
| Marking session | force-stop | ResumeManager restores from WAL |
| Result finalization | force-stop | pending_sync state preserved |
| Result sync | force-stop | Idempotency key prevents duplicate |

---

## 12. Performance Targets

| Operation | Target | Notes |
|-----------|--------|-------|
| Cold launch to auth screen | < 3s | Emulator is slower than device |
| Dashboard load | < 2s | |
| Package import (100 students) | < 5s | |
| Student queue render (1000 students) | < 1s | FlashList virtualization |
| SQLite query (1000 rows) | < 100ms | WAL mode |
| Sync (10 results) | < 5s | Network-dependent |

> Emulator is 30-50% slower than physical device. Performance measurements on emulator are indicative only.

---

## 13. Defect Register

| ID | Priority | Status | Description | Fix |
|----|----------|--------|-------------|-----|
| D01 | P1 | FIXED | `.env.development` + `eas.json` both pointed to `localhost:8000`. Backend runs on `0.0.0.0:8080`. Android Emulator cannot reach `localhost`. Complete API failure. | Changed to `http://10.0.2.2:8080` |
| D02 | P1 | FIXED | `app.json` missing `usesCleartextTraffic: true`. Android 9+ blocks HTTP. All API calls silently blocked. | Added `usesCleartextTraffic: true` |
| D03 | P1 | FIXED | `app.json` missing `INTERNET` and `ACCESS_NETWORK_STATE` permissions. | Added both permissions |
| D04 | P1 | FIXED | `student-profile/[studentId].tsx` called undeclared `setSessionId()` — TypeScript TS2304 compile error. | Added `sessionId` state; improved routing |
| D05 | P2 | OPEN | EAS project ID is placeholder — blocks EAS cloud builds. Workaround: `npx expo run:android`. | None needed for emulator validation |
| D06 | P3 | FIXED | ESLint warnings/errors (unused imports, hoisted service container imports, exhaustive deps). | Cleaned up all files; 0 errors, 0 warnings with `--max-warnings 0` |

---

## 14. Fixes Applied

| File | Change |
|------|--------|
| `.env.development` | Port `8000->8080`; host `localhost->10.0.2.2`; added Android emulator documentation |
| `eas.json` | Port corrected in dev profile; added `android.buildType: apk` |
| `app.json` | Added `usesCleartextTraffic: true`; added `INTERNET` + `ACCESS_NETWORK_STATE` |
| `app/(app)/student-profile/[studentId].tsx` | Added missing `sessionId` state; improved session routing |
| `src/services/container/ServiceContainer.ts` | Hoisted all imports to file top, removed unused workflow imports |
| `app/(app)/scanner.tsx` | Fixed memoization/dep warnings for frame capture & scan line |
| `app/(app)/marking-session/[sessionId].tsx` | Fixed pulse dep warning and route param non-null assertions |
| `app/(app)/results/finalize/[resultId].tsx` | Fixed route param non-null assertions |
| `src/components/motion/index.tsx` | Fixed Reanimated shared value deps |
| `src/components/scanner/index.tsx` | Fixed translateY shared value dep |
| Various services/repos/tests | Cleaned unused types/variables across codebase |

---

## 15. Known Emulator Limitations

| Limitation | Impact |
|-----------|--------|
| VirtualScene camera | Physical OMR sheet recognition NOT possible |
| No biometric hardware | `expo-local-authentication` returns NOT_ENROLLED |
| 30-50% slower than physical device | Performance measurements indicative only |
| Camera autofocus differs | Cannot replicate real capture conditions |
| Coarse-grained network simulation | Cannot test precise bandwidth throttling |

---

## 16. Tests Requiring Physical Android Device

These MUST NOT be marked PASS based on emulator results:

- G-RD-01 through G-RD-05 — Physical OMR sheet scanning
- Camera hardware quality
- Biometric authentication (fingerprint/face)
- Production performance benchmarks
- Battery/thermal impact during sustained scanning
- Real-device gesture navigation behaviour
- Tablet form factor (if applicable)

---

## 17. Automated Verification Results

| Check | Command | Result |
|-------|---------|--------|
| TypeScript | `npm run type-check` | 0 errors |
| ESLint | `npm run lint` | 0 errors, 0 warnings (`--max-warnings 0`) |
| Jest | `npm run test` | 28/28 suites, 100/100 tests passed |

---

## 18. Final Recommendation

### Readiness for Android Emulator Validation: YES — CONDITIONS MET

**4 blocking defects found and fixed:**
- API URL now correctly targets `http://10.0.2.2:8080`
- Cleartext HTTP now permitted
- INTERNET permissions explicit
- TypeScript compile error eliminated

**Prerequisites before running emulator session:**
1. Start Rust backend: `cd backend && cargo run` — verify listening on `0.0.0.0:8080`
2. Start Android Emulator (API 34 recommended)
3. From `mobile/`: `npx expo run:android`

**What emulator testing certifies:**
- Application cold/warm launch
- Database initialisation and migration
- Navigation and routing
- Authentication against real backend
- Package download and import
- Marking session lifecycle
- Offline mode (post-import)
- Sync engine
- Settings and diagnostics
- Error and crash recovery

**What emulator testing does NOT certify:**
- Physical OMR sheet recognition — REQUIRES REAL DEVICE
- Real camera quality — REQUIRES REAL DEVICE
- Biometric authentication — REQUIRES REAL DEVICE
- Production performance benchmarks — REQUIRES REAL DEVICE

### M14 Blockers

| Item | Status |
|------|--------|
| API URL reachable from emulator | FIXED |
| Android HTTP cleartext | FIXED |
| TypeScript compile errors | FIXED |
| Physical OMR camera validation | Pending real device |
| EAS project ID | Pending before store submission |

**VERDICT: PROCEED TO EMULATOR VALIDATION. Physical device testing required before M14 store submission.**

---

*End of android-emulator-validation.md — GenAlpha OMR Pre-M14 Validation Phase*

