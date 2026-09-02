# ADR 0003: Offline-First Edge Processing

## Context
OMR processing involves extracting filled bubbles from high-resolution images. Uploading thousands of these images to the cloud for processing is bandwidth-prohibitive and expensive, especially for offline or low-bandwidth schools.

## Decision
Image processing will occur **entirely on the edge** (the examiner's mobile device).
- The mobile app uses an embedded OpenCV pipeline to scan the sheet, align the anchors, and extract marked bubbles.
- The cloud backend will *never* receive raw OMR images. 
- The backend will only receive lightweight JSON representations of the parsed answers (e.g., `{"1": "A", "2": "C"}`).

## Consequences
- **Positive:** Massive reduction in cloud storage and bandwidth costs. Instant feedback to the examiner (they can see if a sheet is invalid immediately without waiting for a network round-trip).
- **Negative:** Increased computational burden on older mobile devices. Strict calibration requirements for the mobile camera pipeline.

## Alternatives Considered
1. **Cloud Processing:** Discarded due to bandwidth constraints and AWS S3/Compute cost considerations.
2. **Hybrid Processing:** Discarded to maintain strict offline-first guarantees.
