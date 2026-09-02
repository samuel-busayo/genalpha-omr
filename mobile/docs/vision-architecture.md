# Vision Architecture — GenAlpha OMR

## Overview

The Vision Engine is implemented as a **provider-based abstraction**. The mobile application never calls OpenCV, image processing, or any native module directly. It calls one function:

```typescript
const result: VisionResult = await visionProvider.analyzeOMR(input);
```

All screen components, the scanner workflow, and the review engine are decoupled from the specific CV implementation.

## Provider Hierarchy

```
VisionProvider (interface)
│
├── MockVisionProvider         ← Development & UI testing
│     Generates deterministic results with synthetic edge cases
│     (double marks, smudges, low confidence) for UI validation
│
├── OpenCVVisionProvider       ← Production target
│     Full 15-stage pipeline, awaiting native module bindings
│     See: src/vision/OpenCVVisionProvider.ts
│
└── FutureAIVisionProvider     ← Forward stub
      Clean interface for ML-based recognition
```

## Selecting a Provider

Set the environment variable in `.env.local`:
```
EXPO_PUBLIC_VISION_PROVIDER=mock      # default
EXPO_PUBLIC_VISION_PROVIDER=opencv    # production
```

The factory in `src/vision/index.ts` resolves the provider at app startup.

## VisionResult Shape

```typescript
{
  student_id: string | null;    // From QR detection
  qr_status: 'detected' | 'failed' | 'invalid_package';
  alignment_score: number;      // 0.0–1.0 (registration mark accuracy)
  scan_quality: number;         // 0.0–1.0 (image sharpness)
  bubbles: DetectedBubble[];
  issues: ScanIssue[];
  analyzed_at: string;          // ISO timestamp
}

DetectedBubble {
  question: number;
  selected_option: string | null;
  confidence: number;           // 0.0–1.0
  state: 'filled' | 'empty' | 'double' | 'smudged' | 'unreadable';
}
```

## OpenCV Pipeline Stages (Production)

| Stage | Description |
|-------|-------------|
| 1 | Image Capture (expo-camera frame) |
| 2 | Grayscale Conversion |
| 3 | Gaussian Blur (kernel=5, noise reduction) |
| 4 | Canny Edge Detection (50, 150) |
| 5 | Contour Finding (registration mark squares) |
| 6 | Perspective Correction (warpPerspective, 4 corners) |
| 7 | Timing Mark Alignment (rotation + drift compensation) |
| 8 | Homography (pixel → mm coordinate mapping) |
| 9 | Bubble Coordinate Projection (manifest mm → pixel ROIs) |
| 10 | ROI Brightness Analysis (filled/empty/double classification) |
| 11 | Confidence Scoring (stddev of pixel intensities) |
| 12 | QR Code Region Scan (zxing within qr_area) |
| 13 | Student Lookup (local SQLite snapshot) |
| 14 | Bubble Matrix Aggregation |
| 15 | Issue Flagging & VisionResult construction |

## Shared Geometry

The Vision Engine **consumes** the `LayoutManifest` from the offline package. Bubble coordinates are never hardcoded. The same `LayoutManifest` struct is used by:
- The PDF Rendering Engine (backend, `printpdf`)
- The Computer Vision Engine (mobile, OpenCV)

This ensures pixel-perfect alignment between what was printed and what is scanned.
