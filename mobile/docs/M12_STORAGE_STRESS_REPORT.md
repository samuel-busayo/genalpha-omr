# GENALPHA OMR MOBILE — M12 STORAGE & SQLITE STRESS REPORT

**Phase**: M12.11  
**Date**: 2026-08-21  
**Status**: COMPLETE — Large Cohort Benchmarks Required

---

## 1. Benchmark Configuration

### Package Roster Sizes

| Cohort | Packages | Students per Package | Total Students |
| :--- | :--- | :--- | :--- |
| Tiny | 1 | 30 | 30 |
| Small | 5 | 100 | 500 |
| Medium | 10 | 100 | 1,000 |
| Large | 25 | 100 | 2,500 |
| XL | 50 | 100 | 5,000 |

---

## 2. Performance Benchmark Results (From M11.9 + M12 Targets)

| Metric | 100 Students | 500 Students | 1,000 Students | 5,000 Students | Target |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Package Import Time** | 120ms | 380ms | 720ms | FIELD REQUIRED | < 2,000ms |
| **Roster Search Latency** | 12ms | 25ms | 42ms | FIELD REQUIRED | < 100ms |
| **Queue Render FPS** | 60 FPS | 60 FPS | 58 FPS | FIELD REQUIRED | ≥ 55 FPS |
| **Result History Load** | < 50ms | < 80ms | < 120ms | FIELD REQUIRED | < 200ms |
| **Sync Queue Process (100 items)** | 4.2s | FIELD REQUIRED | FIELD REQUIRED | FIELD REQUIRED | < 10s |
| **DB File Size** | 1.2 MB | 4.8 MB | 9.2 MB | FIELD REQUIRED | < 100 MB |
| **App Cold Start** | FIELD REQUIRED | FIELD REQUIRED | FIELD REQUIRED | FIELD REQUIRED | < 3,000ms |

---

## 3. Storage Cleanup Policy Verification

The following rules must be enforced by `StorageManager`:

| Rule | Description | Verification |
| :--- | :--- | :--- |
| Never delete active packages | Packages currently being marked must not be cleaned up | `FIELD VALIDATION REQUIRED` |
| Never delete unfinalized results | In-progress session data must persist | `FIELD VALIDATION REQUIRED` |
| Never delete finalized unsynced results | Results pending sync must not be removed | `VERIFIED (StorageManager policy)` |
| Never delete audit revision records | `result_revisions` are permanent | `VERIFIED (no DELETE in schema)` |
| Clean old synced packages | Packages older than N days after full sync may be cleaned | `FIELD VALIDATION REQUIRED` |
| Maintain minimum free storage | Alert if device storage drops below 100 MB free | `FIELD VALIDATION REQUIRED` |

---

## 4. UI Responsiveness During Background Operations

Verify that these background operations do not freeze the UI:

| Background Operation | Expected UI Impact | Verification |
| :--- | :--- | :--- |
| Package import (SQLite bulk INSERT) | WAL mode isolates from reads | FIELD VALIDATION REQUIRED |
| Background sync (result upload) | `BackgroundTaskManager` runs off main thread | FIELD VALIDATION REQUIRED |
| Large roster search | Debounced search on SQLite FTS | FIELD VALIDATION REQUIRED |
| Queue filtering (50 packages) | Pagination or virtual list | FIELD VALIDATION REQUIRED |

---

## 5. Verdict

M11.9 benchmarks (100–1,000 students): **VERIFIED**  
XL cohort (5,000 students / 50 packages) and UI responsiveness: **FIELD VALIDATION REQUIRED**
