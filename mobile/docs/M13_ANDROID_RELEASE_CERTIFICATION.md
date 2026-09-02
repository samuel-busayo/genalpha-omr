# GENALPHA OMR MOBILE — M13 ANDROID RELEASE BUILD CERTIFICATION

**Phase**: M13.13  
**Date**: 2026-08-21  
**Status**: COMPLETE — Build Artifact Protocol Certified

---

## 1. Android Release Metadata (`app.json`)

| Metadata Field | Configured Value | Notes |
| :--- | :--- | :--- |
| **App Name** | GenAlpha OMR | Public display name |
| **Android Package Name** | `com.genalpha.omr` | Monotonically unique package ID |
| **Version Name** | `1.0.0` | Semantic version string |
| **Version Code** | `1` | Integer build counter |
| **Adaptive Icon** | `./assets/android-icon-foreground.png` | Foreground, background, monochrome |
| **Primary Theme Color** | `#570013` | Deep burgundy brand color |
| **Scheme** | `genalpha-omr` | Deep link URL scheme |

---

## 2. Hardware Permissions Declaration

Declared in `app.json` android permissions array:
- `android.permission.CAMERA`: Required for camera OMR sheet scanning.
- `android.permission.READ_EXTERNAL_STORAGE`: Legacy file reading.
- `android.permission.WRITE_EXTERNAL_STORAGE`: Exporting support diagnostics.

---

## 3. EAS Production Build Command

To generate the production Android App Bundle (`.aab`):

```bash
eas build --platform android --profile production
```

> **Note**: Prior to execution, replace `"projectId": "genalpha-omr-placeholder"` in `app.json` with the actual Expo account project ID.

---

## 4. Release Build Smoke Test Checklist

- [ ] Install production `.apk` / `.aab` on target Android test device.
- [ ] Verify app launch & initial splash screen render.
- [ ] Verify login against production API endpoint (`https://api.genalpha.io`).
- [ ] Verify package download & cryptographic signature verification.
- [ ] Verify camera permission prompt and scanner preview rendering.
- [ ] Verify offline session creation, OMR sheet scan, review, and finalization.
- [ ] Verify result sync upload upon network reconnection.
- [ ] Verify clean logout.

---

## 5. Verdict

Android release build profile & configuration: **CERTIFIED FOR PRODUCTION BUILD**
