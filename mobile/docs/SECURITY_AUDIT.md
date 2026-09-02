# GENALPHA OMR MOBILE — SECURITY THREAT MODEL & AUDIT
## Security, Encryption, Token Handling & Tenant Isolation Report

---

## 1. Credentials & Token Protection
- **JWT Storage**: Access and refresh tokens are exclusively stored in platform secure storage (`expo-secure-store` using Keychain on iOS and EncryptedSharedPreferences on Android).
- **Biometric Security**: Touch ID / Face ID integration protects session unlock via `expo-secure-store`.
- **Sensitive Field Redaction**: Diagnostics and logger pipelines sanitize tokens, authorization headers, and raw student identifiers.

---

## 2. Multi-Tenant Data Isolation
- **Tenant Context Enforcement**: All database repositories filter queries by `tenant_id`.
- **Logout Purge Protocol**: `SessionService.clearSession()` invokes `secureStorage.clearAll()`, completely purging authentication tokens, user profiles, and school/tenant theme configurations to guarantee zero cross-tenant data leakage when switching examiner accounts.

---

## 3. Examination Package & Result Cryptography
- **Package Integrity**: SHA-256 package manifest verification and Ed25519 digital signature validation prevent package tampering or unauthorized exam distribution.
- **Finalized Result Immutability**: Finalized examination results are assigned a canonical SHA-256 checksum upon finalization. Any subsequent modification forces creation of a new audit revision (`result_revisions`) with full attribution.
- **Idempotent Ingestion**: Sync payloads use deterministic idempotency keys (`tenant:exam:student:revision:device`) to prevent duplicate result submission or replay attacks.

---

## 4. Threat Matrix & Mitigations

| Threat Vector | Severity | Mitigation Implemented |
| :--- | :--- | :--- |
| Token Theft | Critical | Encrypted via Keychain / EncryptedSharedPreferences (`SecureStore`). |
| Multi-Tenant Leakage | High | Strict `clearAll()` on logout + tenant query scoping. |
| Result Tampering | High | SHA-256 canonical hashing + immutable revision audit trail. |
| Duplicate Ingestion | Medium | Server-checked deterministic idempotency key. |
| Network Interception | High | HTTPS enforced; certificate validation enabled. |
