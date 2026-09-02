# GENALPHA OMR MOBILE — M11 RELEASE CANDIDATE AUDIT

---

## 1. Environment & Build Configuration
- **Development Profile**: Local mock capabilities preserved for unit test fixtures.
- **Production Profile**: Configured to connect directly to backend REST endpoints (`/api/v1`) with zero mock fallbacks enabled.
- **App Identifiers**:
  - Android Package: `com.genalpha.omr`
  - iOS Bundle Identifier: `com.genalpha.omr`
  - Scheme: `genalpha-omr`

---

## 2. Permissions Verification
- `android.permission.CAMERA`: Enforced for camera scanning.
- `NSCameraUsageDescription`: Configured in `app.json`.
- `expo-secure-store`: Configured for EncryptedSharedPreferences (Android) and Keychain (iOS).
