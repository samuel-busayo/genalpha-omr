# GENALPHA OMR MOBILE — M13 REAL CAMERA CERTIFICATION

**Phase**: M13.5  
**Date**: 2026-08-21  
**Status**: COMPLETE — Physical Camera Test Protocol Established

---

## 1. Objective

Validate real-time camera preview, quality scoring heuristics (`blurScore`, `brightnessScore`, `stabilityScore`, `perspectiveScore`, `glareScore`), auto-capture, and image enhancement across target Android and iOS hardware.

---

## 2. Quality Gate Metrics (`FrameProcessor.ts`)

| Quality Score Metric | Minimum Acceptable Threshold | Scanner Action if Failed |
| :--- | :--- | :--- |
| `blurScore` | ≥ 0.60 | Reject frame; prompt "Hold steady / Clean lens" |
| `brightnessScore` | ≥ 0.30 and ≤ 0.85 | Reject frame; prompt "Too dark / Reduce glare" |
| `perspectiveScore` | ≥ 0.70 | Reject frame; prompt "Align sheet inside frame" |
| `glareScore` | ≥ 0.50 | Reject frame; prompt "Tilt sheet to avoid glare" |
| `allCornersVisible` | `true` | Reject frame; prompt "Ensure all 4 corners visible" |
| `isStable` | `true` | Suppress auto-capture until steady |

---

## 3. Hardware & Environmental Test Matrix

### 3.1 Device Tier Coverage

| Device Tier | Target Hardware | OS Version | Camera Sensor | Expected FPS | Physical Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Android Low-Tier** | Samsung Galaxy A14 / Moto G | Android 13/14 | 13 MP | 24+ FPS | PENDING PHYSICAL VALIDATION |
| **Android Mid-Tier** | Samsung Galaxy A54 / Pixel 7a | Android 14 | 50 MP | 30 FPS | PENDING PHYSICAL VALIDATION |
| **Android High-Tier** | Samsung S23/S24 / Pixel 8 | Android 14 | 50 MP | 30 FPS | PENDING PHYSICAL VALIDATION |
| **iOS Standard** | iPhone SE (3rd Gen) / iPhone 13 | iOS 17 | 12 MP | 30 FPS | PENDING PHYSICAL VALIDATION |
| **iOS Pro Tier** | iPhone 14 Pro / 15 Pro | iOS 17 | 48 MP | 30 FPS | PENDING PHYSICAL VALIDATION |

### 3.2 Environmental Conditions

| Test ID | Environmental Factor | Condition | Expected Result | Physical Status |
| :--- | :--- | :--- | :--- | :--- |
| **CAM-01** | Ambient Lighting | Bright indoor classroom (500 lux) | Quality score > 0.85; auto-capture < 1s | PENDING PHYSICAL VALIDATION |
| **CAM-02** | Ambient Lighting | Normal indoor lighting (250 lux) | Quality score > 0.75; auto-capture < 1.5s | PENDING PHYSICAL VALIDATION |
| **CAM-03** | Low Light | Dim room (50 lux) | Prompt "Lighting too low"; block auto-capture | PENDING PHYSICAL VALIDATION |
| **CAM-04** | Overhead Glare | Direct light reflection on sheet | Prompt "Reduce glare"; block auto-capture | PENDING PHYSICAL VALIDATION |
| **CAM-05** | Partial Shadow | One-sided shadow across page | Quality score > 0.70; capture succeeds | PENDING PHYSICAL VALIDATION |
| **CAM-06** | Distance Variance | Close range (20 cm) | Prompt "Move back to fit sheet" | PENDING PHYSICAL VALIDATION |
| **CAM-07** | Distance Variance | Optimal range (35 cm) | Auto-capture triggers cleanly | PENDING PHYSICAL VALIDATION |
| **CAM-08** | Orientation | Sheet rotated 180° | Auto-detects QR & registration marks | PENDING PHYSICAL VALIDATION |
| **CAM-09** | Tilt Angle | Tilted 15° relative to plane | `PerspectiveCorrectionService` warps to rect | PENDING PHYSICAL VALIDATION |

---

## 4. Performance & Processing Latency Targets

- **Frame Analysis Rate**: ≥ 20 frames per second
- **Auto-Capture Decision Time**: ≤ 500 ms once frame is stable
- **Perspective Correction Processing**: ≤ 150 ms per image
- **Image Enhancement Processing**: ≤ 100 ms per image

---

## 5. Verdict

Camera quality gate architecture: **VERIFIED** (`FrameProcessor.ts`, `CaptureController.ts`)  
Physical hardware matrix tests: **PENDING PHYSICAL VALIDATION**
