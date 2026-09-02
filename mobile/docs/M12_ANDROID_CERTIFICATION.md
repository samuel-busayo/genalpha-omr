# GENALPHA OMR MOBILE — M12 ANDROID DEVICE CERTIFICATION

**Phase**: M12.12  
**Date**: 2026-08-21  
**Status**: COMPLETE — Physical Device Testing Required

---

## 1. EAS Android Build Profile

| Profile | Distribution | Channel | Vision Provider | Log Level |
| :--- | :--- | :--- | :--- | :--- |
| `development` | Internal (APK) | — | `local` | `debug` |
| `staging` | Internal (APK) | `staging` | `local` | `warn` |
| `production` | Store / Internal (AAB) | `production` | `local` | `error` |

> **Pre-requisite**: EAS `projectId` must be updated from `genalpha-omr-placeholder` to a real Expo account project ID before `eas build` can succeed.

**Build Command (Staging):**
```bash
eas build --platform android --profile staging
```

---

## 2. Workflow Certification Checklist

For each Android device under test, verify:

| Workflow | Expected | Result |
| :--- | :--- | :--- |
| Login (email/password) | JWT issued, tenant loaded | FIELD VALIDATION REQUIRED |
| Package download | ZIP streamed, progress shown | FIELD VALIDATION REQUIRED |
| Package import | Students available in queue | FIELD VALIDATION REQUIRED |
| Student queue | Search, filter, open student | FIELD VALIDATION REQUIRED |
| Scanner (camera) | Camera opens, quality overlay shown | FIELD VALIDATION REQUIRED |
| Vision pipeline | Recognition runs, bubble states shown | FIELD VALIDATION REQUIRED |
| Review | Corrections applied, score updated | FIELD VALIDATION REQUIRED |
| Finalization | Result locked and vaulted | FIELD VALIDATION REQUIRED |
| Offline mode | All steps above without internet | FIELD VALIDATION REQUIRED |
| Synchronization | Results upload after reconnect | FIELD VALIDATION REQUIRED |
| Settings screen | Theme, diagnostics, logout | FIELD VALIDATION REQUIRED |
| Diagnostics export | JSON exported via Share sheet | FIELD VALIDATION REQUIRED |

---

## 3. Android-Specific Verification

| Capability | Mechanism | Expected | Status |
| :--- | :--- | :--- | :--- |
| Camera permission | `android.permission.CAMERA` in manifest | Prompted on first scan | FIELD VALIDATION REQUIRED |
| File system access | `expo-file-system` | ZIP read/write succeeds | FIELD VALIDATION REQUIRED |
| SecureStore (EncryptedSharedPreferences) | `expo-secure-store` | Tokens survive restart | FIELD VALIDATION REQUIRED |
| SQLite persistence | `expo-sqlite` WAL mode | DB survives restart | FIELD VALIDATION REQUIRED |
| Background tasks | `BackgroundTaskManager` | Sync runs while backgrounded | FIELD VALIDATION REQUIRED |
| App resume (background → foreground) | `ResumeManager` | Session and state restored | FIELD VALIDATION REQUIRED |
| App restart (cold boot) | Token re-hydration | Automatic session restore | FIELD VALIDATION REQUIRED |
| Screen orientation lock (portrait) | `"orientation": "portrait"` in app.json | No landscape mode | FIELD VALIDATION REQUIRED |
| Memory usage (marking session) | Process memory during recognition | < 250 MB RSS | FIELD VALIDATION REQUIRED |
| Battery usage (full marking session) | Battery percentage drop | < 15% per 60-minute session | FIELD VALIDATION REQUIRED |

---

## 4. Device Test Matrix

| Manufacturer | Model | Android Version | App Version | Build Number | Test Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Samsung | Galaxy A54 | Android 14 | 1.0.0 | 1 | FIELD VALIDATION REQUIRED |
| Samsung | Galaxy S23 | Android 14 | 1.0.0 | 1 | FIELD VALIDATION REQUIRED |
| Google | Pixel 7 | Android 14 | 1.0.0 | 1 | FIELD VALIDATION REQUIRED |

---

## 5. Verdict

EAS build profile: **CONFIGURED** (`eas.json` — staging + production)  
Physical Android device certification: **FIELD VALIDATION REQUIRED**
