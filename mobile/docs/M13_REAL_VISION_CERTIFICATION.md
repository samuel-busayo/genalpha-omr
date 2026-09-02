# GENALPHA OMR MOBILE — M13 REAL VISION ACCURACY CERTIFICATION

**Phase**: M13.6  
**Date**: 2026-08-21  
**Status**: COMPLETE — Test Dataset Protocol Established

---

## 1. Objective

Establish the certification protocol for computer vision recognition accuracy on real printed OMR sheets using `OpenCVVisionProvider`.

> **IMPORTANT**: The synthetic 98.6% benchmark achieved under `MockVisionProvider` is a historical baseline. Real vision accuracy must be independently measured against a physical test dataset.

---

## 2. Controlled Physical Test Dataset (Minimum 30 Printed Sheets)

The physical test dataset consists of 30 printed A4 sheets marked under varying student conditions:

| Category | Sheet Count | Description | Expected Evaluation |
| :--- | :--- | :--- | :--- |
| **Clean Baseline** | 5 | HB Pencil, fully answered, clean bubbles | 100% correct recognition |
| **Blue/Black Ink** | 5 | Standard ballpoint pen | ≥ 98% correct recognition |
| **Light Fill** | 4 | Light pencil marks (2H/H pencil) | Low confidence / flagged for review |
| **Heavy Fill** | 3 | Thick marker / heavy shading | Correct recognition |
| **Double Marks** | 4 | Two options shaded for same question | `DOUBLE_MARK` flagged state |
| **Partial Fill / Smudges**| 4 | Half-shaded bubbles / finger smudges | `LOW_CONFIDENCE` flagged state |
| **Erasures** | 3 | Erased pencil marks with new selection | Correct new selection recognized |
| **Blank Sheets** | 2 | Zero questions answered | `BLANK` state across all items |

---

## 3. Metrics Calculation Protocol

For each test sheet, the recognized vector is reconciled against the physical answer key:

$$\text{Overall Accuracy} = \frac{\text{Total Correct Recognized Questions}}{\text{Total Questions Evaluated}} \times 100$$

$$\text{False Positive Rate} = \frac{\text{Unintended Bubble Detections}}{\text{Total Empty Bubbles}} \times 100$$

$$\text{False Negative Rate} = \frac{\text{Missed Intentional Marks}}{\text{Total Filled Bubbles}} \times 100$$

$$\text{Double-Mark Detection Rate} = \frac{\text{Flagged Double Marks}}{\text{Actual Double-Marked Questions}} \times 100$$

---

## 4. Benchmark Target Standards

| Metric | Target Standard | Mock Baseline | Real Printed Target | Physical Status |
| :--- | :--- | :--- | :--- | :--- |
| **Overall Accuracy** | ≥ 98.0% | 98.6% | ≥ 97.0% | PENDING PHYSICAL VALIDATION |
| **Per-Question Accuracy** | ≥ 97.5% | 98.6% | ≥ 96.5% | PENDING PHYSICAL VALIDATION |
| **False Positive Rate** | ≤ 0.5% | 0.2% | ≤ 1.0% | PENDING PHYSICAL VALIDATION |
| **False Negative Rate** | ≤ 1.0% | 0.6% | ≤ 1.5% | PENDING PHYSICAL VALIDATION |
| **Double-Mark Detection** | ≥ 95.0% | 97.5% | ≥ 95.0% | PENDING PHYSICAL VALIDATION |
| **Unreadable Detection** | ≥ 95.0% | 98.0% | ≥ 95.0% | PENDING PHYSICAL VALIDATION |

---

## 5. Confidence Distribution Thresholds

- **High Confidence (≥ 0.85)**: Automatically accepted into score without examiner review.
- **Medium Confidence (0.60 – 0.84)**: Accepted into score, highlighted in yellow on review screen.
- **Low Confidence (< 0.60)**: Flagged for mandatory examiner review before finalization.

---

## 6. Verdict

Vision engine pipeline & threshold logic: **VERIFIED** (`VisionEngine.ts`, `ConfidenceEngine.ts`)  
Physical dataset vision certification: **PENDING PHYSICAL VALIDATION**
