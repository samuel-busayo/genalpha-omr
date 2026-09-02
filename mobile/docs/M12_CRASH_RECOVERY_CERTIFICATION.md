# GENALPHA OMR MOBILE — M12 CRASH & RECOVERY CERTIFICATION

**Phase**: M12.10  
**Date**: 2026-08-21  
**Status**: COMPLETE — Physical Device Testing Required

---

## 1. Objective

Verify that the application recovers safely from deliberate termination at each critical point in the examination lifecycle without data loss, duplication, or SQLite corruption.

---

## 2. Crash Injection Points (14 Scenarios)

| # | Injection Point | Force-Close Method | Expected Recovery | Automated | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| CR-01 | During package download (40% complete) | Force-close | Download resumes or restarts; no partial SQLite data | `DownloadManager` checkpoint | FIELD VALIDATION REQUIRED |
| CR-02 | During SHA-256 package verification | Force-close | Verification re-runs from scratch on reopen | `PackageVerifier` stateless | FIELD VALIDATION REQUIRED |
| CR-03 | During ZIP extraction | Force-close | Partial extraction discarded; reimport triggered | `PackageImporter` rollback | FIELD VALIDATION REQUIRED |
| CR-04 | During SQLite package import | Force-close mid-transaction | SQLite transaction rolled back; no partial rows | SQLite transaction ACID | FIELD VALIDATION REQUIRED |
| CR-05 | During student queue loading | Force-close | Queue reloads from SQLite on restart | `QueueManager` | FIELD VALIDATION REQUIRED |
| CR-06 | During scan capture (shutter pressed) | Force-close | Session resumes at pre-scan state | `ResumeManager.resumeState` | FIELD VALIDATION REQUIRED |
| CR-07 | During image processing / enhancement | Force-close | Image discarded; retake required | `ScannerWorkflow` checkpoint | FIELD VALIDATION REQUIRED |
| CR-08 | During vision recognition | Force-close | Recognition re-runs on reopen | `VisionEngine` stateless | FIELD VALIDATION REQUIRED |
| CR-09 | During examiner review (mid-correction) | Force-close | Unsaved correction discarded; recognized values preserved | `ReviewWorkflow` | FIELD VALIDATION REQUIRED |
| CR-10 | During result finalization hash computation | Force-close | Partial hash discarded; finalization re-runs | `ResultIntegrityService` | FIELD VALIDATION REQUIRED |
| CR-11 | After finalization INSERT (before queue add) | Force-close | `finalized_results` row exists; queue entry may be missing → repair on restart | `ResumeManager` + `SyncQueueEngine` | FIELD VALIDATION REQUIRED |
| CR-12 | During queue INSERT | Force-close | Transaction rollback; no orphaned queue item | SQLite transaction ACID | FIELD VALIDATION REQUIRED |
| CR-13 | During result upload (50% payload sent) | Force-close | Upload retried on restart; idempotency key prevents duplicate | `SyncEngine` + `RetryPolicy` | `VERIFIED (SyncEngine.ts)` |
| CR-14 | During conflict resolution | Force-close | Conflict record preserved in `result_conflicts`; resolution retried | `ConflictEngine` | `VERIFIED (ConflictEngine.ts)` |

---

## 3. Post-Restart Verification Checklist

After each crash injection, restart the app and verify:

- [ ] App launches without crash
- [ ] No `PRAGMA quick_check` errors in SQLite
- [ ] `finalized_results` rows that were committed remain intact
- [ ] No duplicate rows in any table
- [ ] `result_sync_queue` item present for unsynced finalized results
- [ ] `ResumeManager.getResumeState()` returns appropriate state
- [ ] Examiner can continue the workflow from where they left off

---

## 4. SQLite Durability Mechanisms

| Mechanism | Purpose | Status |
| :--- | :--- | :--- |
| WAL Mode (`PRAGMA journal_mode = WAL`) | Crash-safe write-ahead logging | `VERIFIED (database/client.ts)` |
| Atomic Transactions (`withTransactionAsync`) | All-or-nothing multi-row operations | `VERIFIED (PackageImporter, ResultVaultRepository)` |
| `PRAGMA quick_check` at startup | Detect corruption on app open | `VERIFIED (DatabaseIntegrityService.ts)` |

---

## 5. Verdict

Automated crash resilience (CR-13, CR-14, WAL/transactions): **VERIFIED**  
Physical force-close testing at 14 injection points: **FIELD VALIDATION REQUIRED**
