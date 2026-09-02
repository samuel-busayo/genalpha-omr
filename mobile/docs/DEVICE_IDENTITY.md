# Device Identity & Trust Engine (Phase M2)

## Overview

 GenAlpha OMR Mobile Companion enforces strict device trust boundaries. Every companion device must generate a permanent, unique hardware-bound identity that is registered with the backend.

---

## Device Identity Schema

On the first launch of the application, `DeviceService` generates a unique `DeviceIdentity` object using native APIs and stores it in secure storage:

| Field | Source / Type | Description |
|---|---|---|
| `uuid` | `expo-crypto` UUID v4 | Immutable device ID generated on first launch |
| `fingerprint` | SHA-256 Hash | Hash of `uuid + model + os` |
| `model` | `expo-device` string | Hardware model name |
| `manufacturer` | `expo-device` string | Device manufacturer |
| `os` | Platform enum | `'ios' \| 'android' \| 'web'` |
| `os_version` | Device version string | OS version |
| `app_version` | App configuration | Current package/build version |
| `timezone` | Intl API | Current device time zone |
| `locale` | Intl API | Current system locale |

---

## Registration Lifecycle

```mermaid
graph TD
    AppStart[App Start] --> CheckIdentity{Identity Exists?}
    CheckIdentity -- No --> CreateIdentity[Generate UUID & Fingerprint]
    CreateIdentity --> PersistIdentity[Save to SecureStorage & DB]
    CheckIdentity -- Yes --> LoadIdentity[Load Identity]
    PersistIdentity --> AuthFlow[User Login]
    LoadIdentity --> AuthFlow
    AuthFlow --> CheckReg{Registered?}
    CheckReg -- No --> RegisterDevice[POST /api/v1/device/register]
    RegisterDevice -- Success --> MarkReg[Mark Registered in Storage]
    CheckReg -- Yes --> Dashboard[Proceed to Dashboard]
    MarkReg --> Dashboard
```

If the device is offline during registration, the registration manager gracefully defers the call and retries on the next successful login.
