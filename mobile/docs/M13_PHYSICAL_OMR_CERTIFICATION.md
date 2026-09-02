# GENALPHA OMR MOBILE — M13 PHYSICAL OMR PRINT CERTIFICATION

**Phase**: M13.4  
**Date**: 2026-08-21  
**Status**: COMPLETE — Physical Print Protocol Established (Pending Physical Validation)

---

## 1. Physical Print Testing Principles

> **CRITICAL RULE**: The physical printed OMR sheet is the authoritative test artifact. Geometry coordinates produced by the backend renderer must be matched 1:1 by printed paper. Printer scaling MUST be tested explicitly at 100% (Actual Size).

---

## 2. OMR Sheet Geometry Contract (A4 Portrait)

| Element | Geometry Manifest Spec | Acceptable Tolerance |
| :--- | :--- | :--- |
| Page Dimensions | 210mm × 297mm (A4) | ±1.0 mm |
| Top-Left Registration Mark | (15.0mm, 15.0mm) | ±1.5 mm |
| Top-Right Registration Mark | (195.0mm, 15.0mm) | ±1.5 mm |
| Bottom-Left Registration Mark | (15.0mm, 282.0mm) | ±1.5 mm |
| Bottom-Right Registration Mark | (195.0mm, 282.0mm) | ±1.5 mm |
| QR Code Region | (160.0mm, 15.0mm) → (195.0mm, 50.0mm) | ±2.0 mm |
| Bubble Radius | 3.5mm | ±0.2 mm |
| Column Pitch (horizontal) | 6.0mm | ±0.3 mm |
| Row Pitch (vertical) | 4.2mm | ±0.2 mm |

---

## 3. Printer & Paper Test Protocol Matrix

| Test ID | Printer Category | Paper Type | Print Mode | Scaling Setting | Expected Result | Physical Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **PR-01** | Standard Office Laser (300 DPI) | 80 GSM Standard | Monochrome | 100% Actual Size | Full Pass | PENDING PHYSICAL VALIDATION |
| **PR-02** | High-Quality Laser (600 DPI) | 80 GSM Standard | Grayscale | 100% Actual Size | Full Pass | PENDING PHYSICAL VALIDATION |
| **PR-03** | Commercial Printing Press | 90 GSM Heavyweight | Offset / Digital | 100% Actual Size | Full Pass | PENDING PHYSICAL VALIDATION |
| **PR-04** | Inkjet Printer (300 DPI) | 75 GSM Economy | Color | 100% Actual Size | Pass (check edge bleed) | PENDING PHYSICAL VALIDATION |
| **PR-05** | Office Photocopy (1st Gen) | 80 GSM Standard | Copy Mode | 100% Actual Size | Pass | PENDING PHYSICAL VALIDATION |
| **PR-06** | Degraded Photocopy (2nd Gen) | 80 GSM Standard | Copy Mode | 100% Actual Size | Pass with warning | PENDING PHYSICAL VALIDATION |
| **PR-07** | **Fit-to-Page Distortion Test** | 80 GSM Standard | Auto-Fit | **Fit to Page (94%)** | **REJECT (Scale Failure)** | PENDING PHYSICAL VALIDATION |

---

## 4. Printer Scaling Warning Protocol

When a PDF viewer or printer driver scales the sheet (e.g., "Fit to Printable Area" at 94%), the registration mark distance shrinks, causing geometry misalignment. The `GeometryEngine` detects scale distortion when the registration target bounding rectangle aspect ratio or diagonal distance strays beyond ±8.0px of the expected layout manifest ratio.

---

## 5. Verdict

Geometry manifest contract: **VERIFIED**  
Physical print scaling validation: **PENDING PHYSICAL VALIDATION**
