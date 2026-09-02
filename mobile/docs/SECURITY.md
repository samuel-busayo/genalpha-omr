# Mobile Security Architecture & Guidelines (Phase M2)

## Overview

GenAlpha OMR Mobile Companion follows strict enterprise-grade security protocols matching the Rust back-end standard. Storage of sensitive credentials, JWT rotation policies, biometric verification, and device fingerprint boundaries are completely managed inside standard infrastructure modules.

---

## 1. Secure Storage Policy

- **No AsyncStorage**: Storing access tokens, refresh tokens, user secrets, or DB encryption parameters in cleartext inside standard React Native `AsyncStorage` is strictly prohibited.
- **Expo SecureStore**: All security-sensitive properties are persisted via `expo-secure-store` which uses platform-level keychains (Keychain on iOS, Keystore on Android).
- **Key Registry**: All keys are registered inside `STORAGE_KEYS` in `src/storage/secureStorage.ts` to prevent namespace collisions or hardcoded keys.

---

## 2. Token Lifecycle & Expiry

- **Refresh Token Rotation**: Refresh tokens are single-use where supported. Old tokens are discarded, and new tokens are returned on every token refresh request.
- **Expiry Decoupling**: JWT expiration is extracted and stored locally. The app warns when a session is nearing expiry, proactively refreshing it when coming back to the foreground.
- **Strict Revocation**: Logging out performs a full cache invalidation, local SecureStore cleanup, database session status updates, and server-side refresh token revocation.

---

## 3. Biometric Verification

- **Opt-In Preference**: Biometric login (Face ID, Fingerprint) is entirely opt-in. The user can toggle this preference in the Settings screen.
- **Device Fallback**: If biometric verification fails multiple times, the app falls back to standard institutional credentials (email and password).
- **Enrolment Validation**: Biometrics are only available if the hardware supports them AND the user has already enrolled credentials in their device OS settings.

---

## 4. Device Fingerprinting

- **SHA-256 Hash**: We generate a unique hardware fingerprint using:
  ```
  SHA-256(device_uuid + device_model + device_manufacturer + platform_os)
  ```
- **Frictionless Trust**: The fingerprint is immutable and is checked on every backend request (via `X-Device-ID` and `X-Correlation-ID` tracing headers) to audit api client origin.
