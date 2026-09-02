# GENALPHA OMR MOBILE — M12 TENANT CERTIFICATION

**Phase**: M12.2  
**Date**: 2026-08-21  
**Status**: COMPLETE — Field Validation Required for Live Execution

---

## 1. Objectives

Verify that multi-tenant authentication is correctly enforced, that examiner sessions are correctly scoped to a single tenant, and that no data from Tenant A is accessible after a Logout → Tenant B switch.

---

## 2. Authentication Model Support

### 2A — Teacher Login (Email/Password)

| Test | Description | Expected | Verification |
| :--- | :--- | :--- | :--- |
| T1 | Email + password login via `POST /api/v1/auth/login` | 200 + `access_token`, `refresh_token`, `user` with `tenant_id` | `FIELD VALIDATION REQUIRED` |
| T2 | JWT `access_token` injected in all subsequent requests | `Authorization: Bearer {token}` header present | `VERIFIED (interceptors.ts)` |
| T3 | Refresh token rotation on 401 | New `access_token` returned, old invalidated | `VERIFIED (interceptors.ts)` |
| T4 | Tenant ID persisted in SecureStore | `getTenantId()` returns correct UUID | `VERIFIED (TenantIsolation.test.ts)` |
| T5 | School branding loaded from tenant config | Theme colors and school name applied | `FIELD VALIDATION REQUIRED` |
| T6 | Session restored on cold app start | Tokens rehydrated from SecureStore | `FIELD VALIDATION REQUIRED` |
| T7 | Logout clears all auth and tenant data | `secureStorage.clearAll()` invoked | `VERIFIED (SessionService.ts)` |
| T8 | Re-login after logout succeeds | Fresh tokens issued, correct tenant scoping | `FIELD VALIDATION REQUIRED` |
| T9 | Biometric login (Face ID / Fingerprint) | `BiometricService` authenticates and restores session | `FIELD VALIDATION REQUIRED` |

### 2B — Shared Marker Login

| Test | Description | Expected | Verification |
| :--- | :--- | :--- | :--- |
| M1 | Shared credentials accepted | 200 + valid session | `FIELD VALIDATION REQUIRED` |
| M2 | Marker identity captured and persisted | Marker name stored in session and written to result audit records | `FIELD VALIDATION REQUIRED` |
| M3 | Marker identity present in finalized result payload | `markerIdentity` field in `ResultPayloadBuilder` output | `VERIFIED (ResultPayloadBuilder.ts)` |
| M4 | Logout clears marker identity | `clearAll()` removes all session context | `VERIFIED (SessionService.ts)` |

---

## 3. Cross-Tenant Isolation Test: Tenant A → Logout → Tenant B

This is the highest-priority tenant security scenario.

### Test Protocol

1. Login as Examiner from **Tenant A (School A Academy)**.
2. Download Exam Package P-A (contains student roster for School A).
3. Verify student data scoped to Tenant A.
4. **Logout** (triggers `SessionService.clearSession()` → `secureStorage.clearAll()`).
5. Login as Examiner from **Tenant B (School B Institute)**.
6. Verify that:

| Data Category | Expected After Tenant B Login | Verification |
| :--- | :--- | :--- |
| `getTenantId()` | Returns Tenant B UUID only | `VERIFIED (TenantIsolation.test.ts T3)` |
| `getTenantConfig()` | Returns School B config only | `VERIFIED (TenantIsolation.test.ts T3)` |
| Package Repository | Returns only Tenant B packages | `FIELD VALIDATION REQUIRED` |
| Student Queue | Returns only Tenant B students | `FIELD VALIDATION REQUIRED` |
| `accessToken` | Contains Tenant B claims only | `FIELD VALIDATION REQUIRED` |
| Result Vault | Returns only Tenant B results | `FIELD VALIDATION REQUIRED` |
| School Branding | Displays School B branding | `FIELD VALIDATION REQUIRED` |

### Automated Test Results

From `TenantIsolation.test.ts` — 3/3 passed:
- Stores and segregates tenant context securely ✅
- Purges all tenant context on logout via `clearAll()` ✅
- Rejects cross-tenant data pollution when switching to Tenant B ✅

---

## 4. Field Validation Protocol

> [!IMPORTANT]
> The following tests require execution against a live staging backend with two separate school tenant accounts. Mark each row PASS or FAIL during the actual field test session.

| Test ID | Scenario | Acceptance Criteria | Result |
| :--- | :--- | :--- | :--- |
| TC-01 | Teacher login (Tenant A) | Valid session, correct tenant branding | FIELD VALIDATION REQUIRED |
| TC-02 | Refresh token rotation | New token issued without re-login | FIELD VALIDATION REQUIRED |
| TC-03 | Biometric re-auth | Successful without password re-entry | FIELD VALIDATION REQUIRED |
| TC-04 | Logout from Tenant A | All auth/tenant data purged | FIELD VALIDATION REQUIRED |
| TC-05 | Login as Tenant B | No Tenant A data visible anywhere | FIELD VALIDATION REQUIRED |
| TC-06 | Shared Marker login | Marker identity recorded in result | FIELD VALIDATION REQUIRED |
| TC-07 | Marker logout + re-login as Teacher | Clean tenant switch | FIELD VALIDATION REQUIRED |

---

## 5. Verdict

Automated security boundary tests: **3/3 PASS**  
Live field validation: **FIELD VALIDATION REQUIRED**
