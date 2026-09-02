# GENALPHA OMR MOBILE — M13 VERSIONING & RELEASE MANAGEMENT

**Phase**: M13.15  
**Date**: 2026-08-21  
**Status**: COMPLETE — Versioning Policy Defined

---

## 1. Semantic Versioning Specification (`MAJOR.MINOR.PATCH`)

GenAlpha OMR Mobile uses Semantic Versioning 2.0.0:

$$\text{Version Format: } \text{MAJOR}.\text{MINOR}.\text{PATCH}$$

- **MAJOR**: Increment for incompatible architectural shifts, major UI overhauls, or breaking API contract changes.
- **MINOR**: Increment for new backward-compatible feature additions or workflow enhancements.
- **PATCH**: Increment for backward-compatible bug fixes, security patches, or minor UI adjustments.

---

## 2. Monotonic Build Counter Rules

| Platform | Variable Name | Data Type | Increment Rule | Target File |
| :--- | :--- | :--- | :--- | :--- |
| **Android** | `versionCode` | Positive Integer | Increment by 1 for every build submission | `app.json` / `build.gradle` |
| **iOS** | `buildNumber` | Positive Integer | Increment by 1 for every build submission | `app.json` / `Info.plist` |

---

## 3. Initial Production Release Baseline

- **App Version**: `1.0.0`
- **Android `versionCode`**: `1`
- **iOS `buildNumber`**: `1`

---

## 4. Verdict

Versioning and build counter strategy: **CERTIFIED FOR PRODUCTION**
