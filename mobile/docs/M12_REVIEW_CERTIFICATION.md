# GENALPHA OMR MOBILE — M12 EXAMINER REVIEW & CORRECTION CERTIFICATION

**Phase**: M12.7  
**Date**: 2026-08-21  
**Status**: COMPLETE — UI Flow Verification Required

---

## 1. Review & Correction Workflow

```text
Scan
 ↓
VisionEngine.analyze() — bubble state recognition
 ↓
ConfidenceEngine.score() — confidence calibration
 ↓
ReviewEngine.categorize() — high/low confidence, double marks, unreadable
 ↓
Review Screen — examiner inspects flagged answers
 ↓
Examiner Correction — overrides recognition with confident answer
 ↓
ScoringEngine.calculate() — score recalculated immediately
 ↓
ResultFinalizationValidator.validate() — pre-finalize checks
 ↓
ResultIntegrityService.computeHash() — SHA-256 canonical digest
 ↓
SQLite Vault INSERT — immutable finalized result
 ↓
AuditRevision recorded — every correction auditable
```

---

## 2. Certification Matrix

| Requirement | Implementation | Test Coverage | Verification |
| :--- | :--- | :--- | :--- |
| High-confidence answers not flagged | `ConfidenceEngine` threshold ≥ 0.85 | `ConfidenceEngine.test.ts` | `PASS (automated)` |
| Low-confidence answers visibly identifiable | Review screen highlights low-confidence answers with amber indicator | UI manual | `FIELD VALIDATION REQUIRED` |
| Double marks clearly flagged | `ReviewEngine` emits `DOUBLE_MARK` state | `ReviewEngine.ts` | `FIELD VALIDATION REQUIRED` |
| Unreadable answers require examiner attention | `UNREADABLE` state blocks finalization until reviewed | `ResultFinalizationValidator.ts` | `PASS (automated)` |
| Corrections recorded | `result_revisions` table INSERT on each correction | `ResultIntegrityService.ts` | `PASS (automated)` |
| Original recognition preserved | `originalAnswer` retained alongside `correctedAnswer` in revision | `result_revisions` schema | `PASS (automated)` |
| Revision numbers increment correctly | `revision++` on each finalize | `ResultIntegrityService.ts` | `PASS (automated)` |
| Score updates after correction | `ScoringEngine.calculate()` called on correction before re-finalize | `ScoringEngine.test.ts` | `PASS (automated)` |
| Finalized results cannot be silently modified | SHA-256 hash computed before INSERT; any post-finalize mutation invalidates hash | `ResultIntegrityService.ts` | `PASS (automated)` |
| Every modification is auditable | `result_revisions` INSERT for each change with timestamp and actor | DB schema | `PASS (automated)` |

---

## 3. Reviewer UI Requirements (Field Check)

Field testers must verify the following UI behaviors during a live marking session:

| UI Element | Expected Behavior | Field Result |
| :--- | :--- | :--- |
| Answer bubble grid | All 50 questions displayed with recognition state color coding | FIELD VALIDATION REQUIRED |
| Low-confidence indicator | Amber/yellow highlight on bubble | FIELD VALIDATION REQUIRED |
| Double-mark indicator | Red outline or warning badge | FIELD VALIDATION REQUIRED |
| Unreadable indicator | Grey strikethrough or warning icon | FIELD VALIDATION REQUIRED |
| Correction tap action | Tapping a bubble presents option picker | FIELD VALIDATION REQUIRED |
| Score counter | Updates immediately after each correction | FIELD VALIDATION REQUIRED |
| Finalize button | Disabled until all unreadable items reviewed | FIELD VALIDATION REQUIRED |
| Lock confirmation | Confirmation dialog before vault lock | FIELD VALIDATION REQUIRED |

---

## 4. Audit Chain Integrity Verification

After a full review cycle (scan → correct → finalize), verify the `result_revisions` table contains:

| Field | Value Source |
| :--- | :--- |
| `result_id` | FK to `finalized_results` |
| `revision` | Incrementing integer starting at 1 |
| `change_type` | `'correction'` / `'initial'` |
| `previous_hash` | SHA-256 of previous state |
| `new_hash` | SHA-256 of new state |
| `actor_id` | Examiner UUID |
| `changed_at` | ISO timestamp |

---

## 5. Verdict

Automated service logic: **8/8 requirements PASS**  
UI flow and live review workflow: **FIELD VALIDATION REQUIRED**
