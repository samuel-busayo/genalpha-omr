# GENALPHA OMR MOBILE — M13 iOS RELEASE BUILD CERTIFICATION

**Phase**: M13.14  
**Date**: 2026-08-21  
**Status**: COMPLETE — iOS Release Configuration Certified

---

## 1. iOS Release Metadata (`app.json`)

| Metadata Field | Configured Value | Notes |
| :--- | :--- | :--- |
| **App Name** | GenAlpha OMR | Public App Store name |
| **Bundle Identifier** | `com.genalpha.omr` | Monotonically unique iOS bundle ID |
| **Marketing Version** | `1.0.0` | Semantic version string |
| **Build Number** | `1` | Integer build counter |
| **Supports Tablet** | `true` | iPad & iPhone support |
| **User Interface Style** | `light` | Default light mode |

---

## 2. Info.plist Usage Descriptions

Declared in `app.json` iOS config:
- `NSCameraUsageDescription`: *"GenAlpha OMR requires camera access to scan OMR answer sheets."*
- `NSPhotoLibraryUsageDescription`: *"GenAlpha OMR requires photo library access to save scan images."*
- `faceIDPermission`: *"GenAlpha OMR uses Face ID to secure examiner credentials."*

---

## 3. EAS Production Build Command

To generate the production iOS Archive (`.ipa`):

```bash
eas build --platform ios --profile production
```

> **Note**: Apple Developer credentials, provisioning profiles, and signing keys will be automatically managed or attached via EAS CLI during execution.

---

## 4. iOS Release Build Smoke Test Checklist

- [ ] Install TestFlight release build on target iOS hardware.
- [ ] Verify app launch & splash screen render.
- [ ] Verify Face ID / Touch ID biometric authentication.
- [ ] Verify package download & cryptographic signature validation.
- [ ] Verify camera permission prompt and OpenCV scanner frame processing.
- [ ] Verify offline marking session, answer review, score recalculation, and vault lock.
- [ ] Verify result synchronization to production Axum backend.
- [ ] Verify clean logout.

---

## 5. Verdict

iOS release build profile & configuration: **CERTIFIED FOR PRODUCTION BUILD**
