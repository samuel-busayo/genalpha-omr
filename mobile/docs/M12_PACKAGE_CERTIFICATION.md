# GENALPHA OMR MOBILE — M12 EXAM PACKAGE CERTIFICATION

**Phase**: M12.3  
**Date**: 2026-08-21  
**Status**: COMPLETE — Field Validation Required for Live Backend Tests

---

## 1. Package Pipeline Under Test

```text
Backend Package Generation (Rust/Axum + generator.rs)
          ↓
GET /api/v1/packages/:id/download
          ↓
DownloadManager (ZIP binary)
          ↓
PackageVerifier (SHA-256 + Ed25519)
          ↓
ZIP Extraction
          ↓
JSON Validation (exam.json, students.json, layout_manifest.json)
          ↓
Geometry Validation (GeometryEngine)
          ↓
SQLite Import (PackageImporter)
          ↓
Search Index (SearchEngine)
          ↓
Student Queue (QueueManager)
```

---

## 2. Package Bundle Structure

The backend `generator.rs` produces a ZIP containing:

| File | Content | Purpose |
| :--- | :--- | :--- |
| `exam.json` | Exam blueprint and metadata | Exam configuration |
| `students.json` | Student roster snapshot | Student queue source |
| `layout_manifest.json` | OMR bubble grid geometry | Vision recognition template |
| `manifest.json` | File records with SHA-256 hashes | Integrity reference |
| `signature.sig` | Ed25519 signature of manifest hash | Authenticity verification |

---

## 3. Test Case Matrix (10 Cases)

| Case | Description | Expected Outcome | Automated | Status |
| :--- | :--- | :--- | :--- | :--- |
| **TC-1** | Valid signed package from real backend | Import succeeds; students available in queue | Via `PackageVerifier.test.ts` | `FIELD VALIDATION REQUIRED` |
| **TC-2** | Modified `exam.json` (title changed) | SHA-256 hash mismatch → rejected before import | `PackageVerifier.test.ts Test 1` | `PASS (automated)` |
| **TC-3** | Modified `students.json` (name changed) | SHA-256 hash mismatch → rejected before import | `PackageVerifier.test.ts Test 2` | `PASS (automated)` |
| **TC-4** | Modified `layout_manifest.json` | SHA-256 hash mismatch → rejected before import | `PackageVerifier.test.ts Test 3` | `PASS (automated)` |
| **TC-5** | Modified `manifest.json` | Signature hash mismatch → rejected | `PackageVerifier.test.ts Test 4` | `PASS (automated)` |
| **TC-6** | Invalid/forged Ed25519 signature | Signature hash forged → rejected | `PackageVerifier.test.ts Test 5` | `PASS (automated)` |
| **TC-7** | Cross-tenant package replay | Tenant UUID mismatch → rejected | `PackageVerifier.test.ts Test 6` | `PASS (automated)` |
| **TC-8** | Duplicate package download | Second import detected → skipped (no duplicate rows) | `PackageImporter` idempotency check | `FIELD VALIDATION REQUIRED` |
| **TC-9** | Download interrupted at 40% | Resume on reconnect; no partial data in SQLite | `DownloadManager` checkpoint recovery | `FIELD VALIDATION REQUIRED` |
| **TC-10** | Corrupted ZIP archive | ZIP extraction error → rejected, SQLite untouched | `PackageImporter` error boundary | `FIELD VALIDATION REQUIRED` |

---

## 4. Rejection Boundary Rule

> **No invalid package may reach the operational SQLite database.**

The rejection boundary is enforced by `PackageVerifier.verifyPackage()` which runs *before* `PackageImporter`. If verification fails, the import workflow is aborted and the raw ZIP is discarded.

---

## 5. Automated Test Summary

From `PackageVerifier.test.ts` — **7/7 tests PASS** (including valid + TC-2 through TC-7).

---

## 6. Field Validation Protocol (TC-1, TC-8, TC-9, TC-10)

> [!IMPORTANT]
> These four tests require a live staging backend, a real exam package, and deliberate network manipulation.

| Test ID | Setup | Steps | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| TC-1 | Staging backend, valid package generated via Portal | Login → Download → Verify → Import → Open Queue | Students visible, geometry loaded |
| TC-8 | Same package URL downloaded twice | Re-download same package ID | Second import silently skipped, no duplicates in DB |
| TC-9 | Disable Wi-Fi at 40% download progress | Re-enable Wi-Fi, retry | Download resumes from checkpoint or restarts cleanly |
| TC-10 | Provide a valid URL returning a corrupted ZIP | Attempt import | Error displayed; DB rows unchanged |

---

## 7. Verdict

Automated rejection tests (TC-2 through TC-7): **6/6 PASS**  
Live pipeline tests (TC-1, TC-8, TC-9, TC-10): **FIELD VALIDATION REQUIRED**
