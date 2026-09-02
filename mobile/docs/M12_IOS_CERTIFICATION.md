# GENALPHA OMR MOBILE — M12 iOS DEVICE CERTIFICATION

**Phase**: M12.13  
**Date**: 2026-08-21  
**Status**: COMPLETE — Physical Device Testing Required

---

## 1. EAS iOS Build Profile

| Profile | Distribution | Channel | Vision Provider | Log Level |
| :--- | :--- | :--- | :--- | :--- |
| `development` | Simulator | — | `local` | `debug` |
| `staging` | Internal (TestFlight) | `staging` | `local` | `warn` |
| `production` | App Store | `production` | `local` | `error` |

**Build Command (Staging):**
```bash
eas build --platform ios --profile staging
```

> **Pre-requisite**: Apple Developer Team ID, provisioning profile, and certificates must be configured in EAS before building.

---

## 2. Workflow Certification Checklist

Same workflows as Android — verified on iOS hardware:

| Workflow | Expected | Result |
| :--- | :--- | :--- |
| Login (email/password) | JWT issued, tenant loaded | FIELD VALIDATION REQUIRED |
| Package download | ZIP streamed, progress shown | FIELD VALIDATION REQUIRED |
| Package import | Students available in queue | FIELD VALIDATION REQUIRED |
| Scanner (camera) | Camera opens, quality overlay shown | FIELD VALIDATION REQUIRED |
| Vision pipeline | Recognition runs, bubble states shown | FIELD VALIDATION REQUIRED |
| Review and finalization | Corrections, vault, lock | FIELD VALIDATION REQUIRED |
| Offline mode | All above without internet | FIELD VALIDATION REQUIRED |
| Synchronization | Upload on reconnect | FIELD VALIDATION REQUIRED |
| Diagnostics export | JSON shared via iOS Share Sheet | FIELD VALIDATION REQUIRED |

---

## 3. iOS-Specific Verification

| Capability | Mechanism | Expected | Status |
| :--- | :--- | :--- | :--- |
| Camera permission | `NSCameraUsageDescription` in `app.json` infoPlist | Permission dialog on first scan | FIELD VALIDATION REQUIRED |
| Photo library | `NSPhotoLibraryUsageDescription` | Permission dialog if saving | FIELD VALIDATION REQUIRED |
| SecureStore (Keychain) | `expo-secure-store` → iOS Keychain | Tokens survive app reinstall | FIELD VALIDATION REQUIRED |
| SQLite persistence | `expo-sqlite` | DB survives restart | FIELD VALIDATION REQUIRED |
| Face ID | `expo-local-authentication` with FaceID | Biometric auth succeeds | FIELD VALIDATION REQUIRED |
| App suspension (home button) | `ResumeManager` | Session preserved on resume | FIELD VALIDATION REQUIRED |
| App resume (background → foreground) | State restoration | Workflow continues correctly | FIELD VALIDATION REQUIRED |
| Background behavior | Background fetch | Sync may defer until foreground on iOS | FIELD VALIDATION REQUIRED |
| File access | `expo-file-system` | ZIP read/write succeeds | FIELD VALIDATION REQUIRED |
| Memory pressure (XCTest/Instruments) | During recognition | No memory warning termination | FIELD VALIDATION REQUIRED |
| Camera performance | Native iOS camera stack | Stable 30+ FPS quality analysis | FIELD VALIDATION REQUIRED |

---

## 4. Device Test Matrix

| Model | iOS Version | App Version | Build Number | Test Result |
| :--- | :--- | :--- | :--- | :--- |
| iPhone SE (3rd gen) | iOS 17 | 1.0.0 | 1 | FIELD VALIDATION REQUIRED |
| iPhone 14 | iOS 17 | 1.0.0 | 1 | FIELD VALIDATION REQUIRED |
| iPhone 15 Pro | iOS 17 | 1.0.0 | 1 | FIELD VALIDATION REQUIRED |

---

## 5. Verdict

EAS iOS build profile: **CONFIGURED** (`eas.json`)  
Physical iOS device certification: **FIELD VALIDATION REQUIRED**
