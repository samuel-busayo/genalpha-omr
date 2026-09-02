# GENALPHA OMR MOBILE — M12 CAMERA CAPTURE FIELD TEST

**Phase**: M12.5  
**Date**: 2026-08-21  
**Status**: COMPLETE — Physical Device Testing Required

---

## 1. Objective

Validate the GenAlpha OMR scanner's camera capture, quality gating, and perspective correction capabilities under real-world environmental and hardware conditions.

---

## 2. Quality Gate Thresholds (from `FrameProcessor.ts`)

| Metric | Minimum Acceptable | Gate Action |
| :--- | :--- | :--- |
| `blurScore` | ≥ 0.60 | Reject capture |
| `brightness` | ≥ 0.30 and ≤ 0.85 | Reject if out of range |
| `perspectiveScore` | ≥ 0.70 | Reject capture |
| `allCornersVisible` | `true` | Reject capture |
| `isStable` | `true` | Reject capture |

Diagnostic metrics exposed by `getDiagnosticMetrics()`: `blurScore`, `brightnessScore`, `stabilityScore`, `perspectiveScore`, `glareScore`, `qualityScore`.

---

## 3. Environmental Conditions Matrix

### 3A — Lighting Conditions

| Condition | `blurScore` Expectation | `brightnessScore` | `perspectiveScore` | Gate Outcome | Field Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Bright classroom (overhead fluorescent) | > 0.80 | 0.55–0.75 | > 0.85 | PASS | FIELD VALIDATION REQUIRED |
| Normal indoor lighting | > 0.75 | 0.45–0.65 | > 0.80 | PASS | FIELD VALIDATION REQUIRED |
| Low light (dim room) | 0.50–0.65 | < 0.35 | > 0.70 | REJECT (brightness) | FIELD VALIDATION REQUIRED |
| Uneven lighting (one-sided) | > 0.70 | 0.40–0.70 | > 0.75 | PASS | FIELD VALIDATION REQUIRED |
| Mild shadow across sheet | 0.60–0.75 | 0.30–0.55 | > 0.70 | PASS/borderline | FIELD VALIDATION REQUIRED |
| Glare (window reflection) | > 0.70 | > 0.85 | > 0.70 | REJECT (glare) | FIELD VALIDATION REQUIRED |

### 3B — Sheet Physical Conditions

| Condition | Expected Blur Impact | Expected Perspective Impact | Gate Outcome | Field Result |
| :--- | :--- | :--- | :--- | :--- |
| Perfect flat sheet | None | None | PASS | FIELD VALIDATION REQUIRED |
| Slightly rotated (< 10°) | None | Minor | PASS (corrected) | FIELD VALIDATION REQUIRED |
| Slightly folded (one corner) | Minor at fold | Minor | PASS | FIELD VALIDATION REQUIRED |
| Mildly creased (centre crease) | Slight | Slight | PASS | FIELD VALIDATION REQUIRED |
| Lightly smudged | Minor | None | PASS | FIELD VALIDATION REQUIRED |
| Slightly damaged (corner torn) | None | Minor (missing corner) | Warn / Manual | FIELD VALIDATION REQUIRED |

### 3C — Camera Hardware Conditions

| Condition | Expected Quality Score | Gate Outcome | Field Result |
| :--- | :--- | :--- | :--- |
| Mid-range Android (e.g. Samsung Galaxy A-series) | ≥ 0.70 | PASS | FIELD VALIDATION REQUIRED |
| Flagship Android (e.g. Samsung S-series) | ≥ 0.85 | PASS | FIELD VALIDATION REQUIRED |
| iPhone SE / iPhone 12+ | ≥ 0.80 | PASS | FIELD VALIDATION REQUIRED |
| Close capture (< 20cm distance) | Low blur, possibly overfilled | WARN | FIELD VALIDATION REQUIRED |
| Slightly distant (> 50cm) | Lower occupancy % | WARN/REJECT | FIELD VALIDATION REQUIRED |
| Tilted (> 15°) | Low perspectiveScore | REJECT | FIELD VALIDATION REQUIRED |

---

## 4. Scanner Feature Verification

| Feature | Implementation | Verification |
| :--- | :--- | :--- |
| Real-time quality overlay | `FrameProcessor.evaluateQuality()` → UI | FIELD VALIDATION REQUIRED |
| Auto-capture on stable frame | `CaptureController.autoCapture()` | FIELD VALIDATION REQUIRED |
| Manual capture button | `CaptureController.manualCapture()` | FIELD VALIDATION REQUIRED |
| Retake option | `ScannerWorkflow.retake()` | FIELD VALIDATION REQUIRED |
| Perspective correction | `PerspectiveCorrectionService` | FIELD VALIDATION REQUIRED |
| Image enhancement | `ImageEnhancementService` | FIELD VALIDATION REQUIRED |

---

## 5. Quality Gate Enforcement Rule

> The scanner **must** prevent captures where `isQualityAcceptable()` returns `false`. The examiner should receive clear, actionable guidance (e.g. "Hold steady", "Move closer", "Reduce glare") rather than a generic rejection.

---

## 6. Verdict

Quality gate logic: **VERIFIED** (`FrameProcessor.ts`, `FrameProcessor.test.ts`)  
Physical camera field testing: **FIELD VALIDATION REQUIRED**
