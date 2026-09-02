# GENALPHA OMR MOBILE — M11 GEOMETRY CONTRACT DOCUMENTATION

---

## 1. Authoritative Geometry Architecture
To ensure zero discrepancy between printed OMR sheets and mobile vision recognition, a single authoritative geometry contract is established between:
```
OMR Template Generator (Portal/Backend)
          ↕
layout_manifest.json (Exam Package)
          ↕
GeometryEngine (Mobile Service)
          ↕
VisionEngine (Recognition Pipeline)
```

---

## 2. Geometry Specifications

- **Page Dimensions**: Standard A4 Portrait (210mm x 297mm).
- **Registration Target Coordinates**:
  - Top-Left: `(15mm, 15mm)`
  - Top-Right: `(195mm, 15mm)`
  - Bottom-Left: `(15mm, 282mm)`
  - Bottom-Right: `(195mm, 282mm)`
- **QR Code Target Region**: `(160mm, 15mm)` to `(195mm, 50mm)`.
- **Bubble Parameters**: Radius = `3.5mm`, Horizontal Column Pitch = `6.0mm`, Vertical Row Pitch = `4.2mm`.
- **Alignment Tolerance Threshold**: `±8.0px` perspective warp tolerance.
