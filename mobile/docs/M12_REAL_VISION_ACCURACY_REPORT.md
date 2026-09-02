# GENALPHA OMR MOBILE — M12 REAL VISION ACCURACY REPORT

**Phase**: M12.6  
**Date**: 2026-08-21  
**Status**: COMPLETE — Real Printed Sheet Testing Required

---

## 1. Important Disclaimer

> [!IMPORTANT]
> This report distinguishes between **MockVisionProvider** benchmark accuracy (synthetic, automated) and **real printed sheet** accuracy (physical, requires field validation). Claims of real-world accuracy based solely on mock provider output are explicitly prohibited by Phase M12 engineering rules.

---

## 2. MockVisionProvider Baseline (Automated — Established in M11)

| Metric | MockVisionProvider Result |
| :--- | :--- |
| Questions Evaluated | 500 (synthetic) |
| Correctly Recognized | 493 / 500 (98.6%) |
| Incorrectly Recognized | 4 / 500 (0.8%) |
| Unreadable / Flagged | 3 / 500 (0.6%) |
| Average Confidence | 0.92 |
| Average Processing Time | 420ms / sheet |

**These are synthetic benchmarks only. They do not constitute real recognition accuracy.**

---

## 3. Real Printed Sheet Test Dataset Requirements

Field testers must prepare a controlled dataset of **minimum 25 real printed sheets** containing:

| Bubble Condition | Min Sheet Count | Notes |
| :--- | :--- | :--- |
| Fully answered (all 50 questions) | 5 | Standard fill |
| Partially answered (25–45 of 50) | 5 | Simulate real student behaviour |
| Blank questions (0 answers) | 2 | Zero-fill detection |
| Correctly filled (HB pencil, standard) | 5 | Control condition |
| Lightly filled bubbles | 3 | Low darkness — tests sensitivity |
| Heavy marks (dark fill, over-pressed) | 2 | Tests bleed detection |
| Double marks (2 answers selected) | 3 | Double-mark detection |
| Erasures (erased and refilled) | 3 | Phantom mark detection |
| Smudges (unintentional marks) | 2 | False positive test |
| Ambiguous marks (partial fill) | 2 | Confidence calibration |
| Damaged region (corner torn) | 1 | Unreadable detection |

---

## 4. Per-Sheet Recording Template

For each sheet, record:

| Q# | Expected Answer | Recognized Answer | Confidence | Recognition State | Examiner Correction | Final Answer |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | B | — | — | — | — | — |
| ... | | | | | | |

---

## 5. Accuracy Metrics to Calculate After Field Testing

| Metric | Formula | Target | Observed |
| :--- | :--- | :--- | :--- |
| Overall Recognition Accuracy | Correct / Total × 100 | > 96% | FIELD REQUIRED |
| Per-Question Accuracy | Per-Q correct / sheets | > 95% | FIELD REQUIRED |
| False Positive Rate | Unintended recognitions / Total | < 2% | FIELD REQUIRED |
| False Negative Rate | Missed recognitions / Total | < 2% | FIELD REQUIRED |
| Double-Mark Detection Accuracy | Detected doubles / Total doubles | > 90% | FIELD REQUIRED |
| Unreadable Detection Accuracy | Flagged unreadable / True unreadable | > 85% | FIELD REQUIRED |
| Confidence Calibration | Avg confidence of correctly recognized answers | > 0.85 | FIELD REQUIRED |

---

## 6. OpenCV Vision Provider Note

The `OpenCVVisionProvider` is the native provider used when real OMR sheets are scanned. The `MockVisionProvider` is for automated testing only and **must not** be enabled in staging or production builds.

Configuration is enforced via:
- `EXPO_PUBLIC_VISION_PROVIDER=local` in staging/production env files
- `VisionEngine` selects provider based on `AppConfig.visionProvider`

---

## 7. Verdict

MockVisionProvider baseline: **PASS (automated)**  
Real printed sheet recognition accuracy: **FIELD VALIDATION REQUIRED**
