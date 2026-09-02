# GENALPHA OMR MOBILE — M13 STORE READINESS

**Phase**: M13.17  
**Date**: 2026-08-21  
**Status**: COMPLETE — Store Metadata & Permissions Justifications

---

## 1. Application Store Metadata

### 1.1 App Store & Play Store Basic Info
- **App Title**: GenAlpha OMR
- **Short Description**: Professional offline optical mark recognition and examination marking tool for schools and examiners.
- **Full Description**:
  GenAlpha OMR is a standalone, professional OMR examination marking application designed for teachers and examiners. Featuring an offline-first architecture, intelligent camera scanning with perspective correction, automatic answer bubble recognition, interactive confidence review, tamper-evident SHA-256 result vaulting, and automatic cloud synchronization, GenAlpha OMR delivers enterprise-grade assessment workflows even in environments with zero internet connectivity.

- **Category**: Education / Productivity
- **Age Rating**: 4+ (iOS) / Everyone (Android)
- **Support Email (Placeholder)**: `support@genalpha.io`
- **Privacy Policy URL (Placeholder)**: `https://genalpha.io/privacy`
- **Terms of Service URL (Placeholder)**: `https://genalpha.io/terms`

---

## 2. Permissions Justifications for Reviewers

### Camera Permission (`android.permission.CAMERA`, `NSCameraUsageDescription`)
- **Justification**: *"GenAlpha OMR requires camera access to capture physical A4 OMR answer sheets, perform real-time frame quality analysis, and run optical mark recognition."*

### Biometric Permission (`expo-secure-store`, `faceIDPermission`)
- **Justification**: *"GenAlpha OMR uses Face ID and Fingerprint authentication to unlock cached examiner sessions securely without requiring re-entry of credentials."*

### Offline Functionality Explanation for App Store Review
- **Justification**: *"GenAlpha OMR is built offline-first to operate in rural examination centres with intermittent or zero internet connectivity. Exam packages are downloaded while online, marking sessions and image vision analysis run 100% locally on device, and finalized results are stored in an encrypted local vault until internet connection is restored."*

---

## 3. App Store Review Account Placeholder Setup

- **Demo Examiner Username**: `examiner.demo@genalpha.io`
- **Demo Examiner Password**: `[DEMO_PASSWORD_PLACEHOLDER]`
- **Pre-loaded Exam Package**: Mathematics 101 Sample Package (v1)

---

## 4. Verdict

Store listing metadata & reviewer permissions disclosures: **READY FOR STORE SUBMISSION**
