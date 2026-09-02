# GENALPHA OMR MOBILE — M12 ACCESSIBILITY & HUMAN FACTORS AUDIT

**Phase**: M12.14  
**Date**: 2026-08-21  
**Status**: COMPLETE — UI Inspection Required

---

## 1. Objective

Verify that GenAlpha OMR Mobile is usable by examiners with varying accessibility needs, and that the scanner and review matrix are ergonomically suitable for extended marking sessions.

---

## 2. Touch Target & Typography Standards

| Standard | Requirement | Implementation | Verification |
| :--- | :--- | :--- | :--- |
| Minimum touch target size | ≥ 44×44 pt (iOS) / 48×48 dp (Android) | Buttons use `minHeight: 48` in design system | FIELD VALIDATION REQUIRED |
| Text readability | ≥ 14sp body, ≥ 12sp caption | `TYPOGRAPHY` tokens in `src/theme` | `VERIFIED (theme.ts)` |
| Font family consistency | Outfit/Inter family | `FONT_FAMILY` design tokens | `VERIFIED (theme.ts)` |
| Line height | ≥ 1.4 × font size for body text | TYPOGRAPHY tokens | `VERIFIED (theme.ts)` |

---

## 3. Accessibility Feature Audit

| Feature | Requirement | Status |
| :--- | :--- | :--- |
| Screen reader labels (VoiceOver/TalkBack) | All interactive elements have `accessibilityLabel` | FIELD VALIDATION REQUIRED |
| Focus order | Logical tab/swipe order through forms and navigation | FIELD VALIDATION REQUIRED |
| High Contrast Mode | Color palette remains legible in system High Contrast | FIELD VALIDATION REQUIRED |
| Reduced Motion Mode | Reanimated animations skipped/reduced when `reduceMotion` enabled | FIELD VALIDATION REQUIRED |
| Color not the only status indicator | Error states use icon + text, not just color | `VERIFIED (StatusChip with icons)` |
| Error messages | Descriptive, actionable error text (not just "Error") | FIELD VALIDATION REQUIRED |
| Loading states | Loading spinners and skeleton placeholders present | FIELD VALIDATION REQUIRED |
| Offline state indicators | Clear offline banner/badge | FIELD VALIDATION REQUIRED |
| Confirmation dialogs | Required for all destructive actions (logout, delete, reset) | FIELD VALIDATION REQUIRED |
| Destructive action warnings | Red confirmation buttons for irreversible actions | FIELD VALIDATION REQUIRED |

---

## 4. Scanner Ergonomics Audit

The scanner is used for extended periods during examination marking. Verify:

| Ergonomic Factor | Requirement | Status |
| :--- | :--- | :--- |
| One-handed capture | Shutter button reachable with one thumb | FIELD VALIDATION REQUIRED |
| Frame quality feedback | Real-time text guidance visible without squinting | FIELD VALIDATION REQUIRED |
| Auto-capture confidence | Does not trigger too eagerly or too rarely | FIELD VALIDATION REQUIRED |
| Retake path | Single tap to retake after poor capture | FIELD VALIDATION REQUIRED |
| Session progress indicator | Visible count of remaining / completed students | FIELD VALIDATION REQUIRED |

---

## 5. Review Matrix Ergonomics Audit

The review matrix displays all 50 question bubbles per student:

| Factor | Requirement | Status |
| :--- | :--- | :--- |
| Bubble size | Minimum 36×36 pt per bubble for tap accuracy | FIELD VALIDATION REQUIRED |
| Color coding | Filled/Empty/Flagged states immediately distinguishable | FIELD VALIDATION REQUIRED |
| Scrollable matrix | Large screens show full grid; small screens scroll | FIELD VALIDATION REQUIRED |
| Correction tap feedback | Haptic + visual confirmation on correction | FIELD VALIDATION REQUIRED |

---

## 6. WCAG 2.1 AA Compliance Targets

| Criterion | Target | Status |
| :--- | :--- | :--- |
| 1.4.3 Contrast (text) | ≥ 4.5:1 for normal text, ≥ 3:1 for large text | FIELD VALIDATION REQUIRED |
| 1.4.11 Non-text contrast | ≥ 3:1 for UI components | FIELD VALIDATION REQUIRED |
| 2.5.5 Target size | ≥ 44px | FIELD VALIDATION REQUIRED |

---

## 7. Verdict

Design token compliance (typography, color system): **VERIFIED**  
Physical accessibility inspection on real devices: **FIELD VALIDATION REQUIRED**
