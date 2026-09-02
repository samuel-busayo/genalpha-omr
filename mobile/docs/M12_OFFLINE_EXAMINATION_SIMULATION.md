# GENALPHA OMR MOBILE — M12 OFFLINE EXAMINATION DAY SIMULATION

**Phase**: M12.8  
**Date**: 2026-08-21  
**Status**: COMPLETE — Physical Device Scenarios Required

---

## 1. Objective

Prove that an examiner can execute a complete examination marking cycle with zero internet connectivity after packages are downloaded, and that no finalized result is lost under any failure condition.

---

## 2. Offline Capability Architecture

| Layer | Offline Capability | Implementation |
| :--- | :--- | :--- |
| Authentication | Cached session (SecureStore) | `SessionService.restoreSession()` |
| Package Access | SQLite-resident data | `PackageRepository` → SQLite |
| Student Queue | SQLite-resident roster | `QueueManager` → SQLite |
| Scanner | Device camera (no network required) | `CameraManager` |
| Vision Recognition | On-device OpenCV (no cloud call) | `OpenCVVisionProvider` |
| Result Finalization | SHA-256 + SQLite INSERT | `ResultIntegrityService` + `ResultVaultRepository` |
| Sync Queue | SQLite queue with retry on reconnect | `SyncEngine` + `ConnectivityService` |

---

## 3. Six-Scenario Simulation Matrix

### Scenario A — Network Lost Before Scanning

| Step | Action | Expected | Status |
| :--- | :--- | :--- | :--- |
| 1 | Disable Wi-Fi and cellular | No connectivity | — |
| 2 | Open previously downloaded package | Students load from SQLite | FIELD VALIDATION REQUIRED |
| 3 | Scan OMR sheet | Scanner operates normally | FIELD VALIDATION REQUIRED |
| 4 | Review and finalize | Result saved to vault | FIELD VALIDATION REQUIRED |
| 5 | Reconnect | Background sync executes | FIELD VALIDATION REQUIRED |
| Acceptance | No result lost | Vault survives reconnect and sync | FIELD VALIDATION REQUIRED |

### Scenario B — Network Lost During Scanning

| Step | Action | Expected | Status |
| :--- | :--- | :--- | :--- |
| 1 | Begin scanning mid-session | Network drops during frame capture | — |
| 2 | Scanner continues | No network dependency during capture | FIELD VALIDATION REQUIRED |
| 3 | Complete scan, review, finalize | Result finalized offline | FIELD VALIDATION REQUIRED |
| Acceptance | Scan uninterrupted | Result correctly vaulted | FIELD VALIDATION REQUIRED |

### Scenario C — Network Lost During Review

| Step | Action | Expected | Status |
| :--- | :--- | :--- | :--- |
| 1 | Network drops after scan, during review | Review screen remains operational | FIELD VALIDATION REQUIRED |
| 2 | Corrections applied offline | All corrections recorded in `result_revisions` | FIELD VALIDATION REQUIRED |
| 3 | Finalize offline | Vault INSERT succeeds | FIELD VALIDATION REQUIRED |
| Acceptance | Review uninterrupted | Corrections and score correct | FIELD VALIDATION REQUIRED |

### Scenario D — Network Lost Immediately After Finalization

| Step | Action | Expected | Status |
| :--- | :--- | :--- | :--- |
| 1 | Finalize result, network drops before sync | Queue item status `queued` | FIELD VALIDATION REQUIRED |
| 2 | Check sync queue | Item present, `status = 'queued'` | FIELD VALIDATION REQUIRED |
| 3 | Reconnect | Auto-sync uploads result | FIELD VALIDATION REQUIRED |
| Acceptance | Result not lost | Sync completes after reconnect | FIELD VALIDATION REQUIRED |

### Scenario E — App Force-Closed After Finalization

| Step | Action | Expected | Status |
| :--- | :--- | :--- | :--- |
| 1 | Finalize result | Vault row committed in SQLite WAL | FIELD VALIDATION REQUIRED |
| 2 | Force-close app | OS terminates process | FIELD VALIDATION REQUIRED |
| 3 | Reopen app | `ResumeManager` restores state | FIELD VALIDATION REQUIRED |
| 4 | Navigate to vault | Finalized result still present | FIELD VALIDATION REQUIRED |
| Acceptance | No data loss | `final_results` row intact with correct hash | FIELD VALIDATION REQUIRED |

### Scenario F — Device Restarted Before Synchronization

| Step | Action | Expected | Status |
| :--- | :--- | :--- | :--- |
| 1 | Finalize result, do not sync | Queue item persisted | FIELD VALIDATION REQUIRED |
| 2 | Restart device | Cold boot | FIELD VALIDATION REQUIRED |
| 3 | Open app | Session restored from SecureStore | FIELD VALIDATION REQUIRED |
| 4 | Network available | Background sync auto-triggers | FIELD VALIDATION REQUIRED |
| Acceptance | No data loss | Result synced and acknowledged | FIELD VALIDATION REQUIRED |

---

## 4. Post-Scenario Verification Checklist

After each scenario, confirm:

- [ ] `finalized_results` row exists with correct student, exam, and score
- [ ] `integrityHash` matches recomputed SHA-256 of result payload
- [ ] `result_revisions` entries are present for all corrections
- [ ] `result_sync_queue` entry present with appropriate `status`
- [ ] No duplicate rows created in any table
- [ ] SQLite database passes `PRAGMA quick_check`

---

## 5. Verdict

Offline architecture: **VERIFIED** (WAL mode, SecureStore, ResumeManager, SyncQueueEngine)  
Physical device scenario testing: **FIELD VALIDATION REQUIRED**
