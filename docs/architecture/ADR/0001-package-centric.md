# ADR 0001: Package-Centric Offline Synchronization

## Context
GenAlpha OMR operates in regions with intermittent or entirely disconnected internet access. Mobile applications (iOS and Android) need to securely evaluate OMR sheets offline. Relying on an always-on API connection for evaluating sheets or retrieving answer keys is unacceptable as it would block examination processing in rural schools.

## Decision
We will adopt a **Package-Centric** architecture for examinations. 
Before an exam begins, schools will download a highly compressed, cryptographically signed binary "Exam Package" to their mobile devices. This package contains:
- Exam metadata and rules
- Enrolled students with hashed identifiers mapped to QR codes
- The encrypted answer key
- OMR configuration (e.g., 60-question variant template)

Devices will operate offline indefinitely using this package. Once connectivity is restored, the mobile app will upload a batch JSON array of marked sheets (Session Data) back to the central API.

## Consequences
- **Positive:** True offline capability. Fast processing times on devices. Reduces server load significantly because image processing (OpenCV) happens entirely on the edge.
- **Negative:** Increased complexity in package generation and cryptographic signing (HMAC/Ed25519). If an answer key changes, a new package must be generated, downloaded, and distributed.

## Alternatives Considered
1. **Always-Online API:** Discarded due to the business requirement for offline capability.
2. **Local P2P Sync (WiFi Direct):** Discarded due to complexity in device orchestration and security concerns over passing answer keys between untrusted devices.
