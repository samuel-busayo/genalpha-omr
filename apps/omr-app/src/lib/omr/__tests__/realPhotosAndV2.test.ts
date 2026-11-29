import { createRequire } from "module";
import path from "path";
import QRCode from "qrcode";
import { describe, expect, it } from "vitest";
import {
    OMR_FIDUCIAL_CENTERS_MM,
    OMR_FIDUCIAL_SIZE_MM,
    buildStandardSheetGeometry,
    computeOmrBubbleCoordinatesMm,
    computeShortExamFingerprint,
    decodeOmrSheetQrPayload,
    encodeOmrUnifiedQrPayload,
} from "@repo/omr-core";
import {
    OMR_CANONICAL_HEIGHT_PX,
    OMR_CANONICAL_PX_PER_MM,
    OMR_CANONICAL_WIDTH_PX,
    detectSheetFiducials,
    rgbaToLuma,
} from "../VisionGeometryEngine";
import {
    processOmrSheetFrame,
    validateScannedSheetAgainstExam,
} from "../OmrVisionPipeline";
import {
    buildDefaultInsetCorners,
    rotateCorners90,
    rotateFrame90,
} from "../../../components/OmrCornerCropModal";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const FIXTURES_DIR = path.resolve(__dirname, "fixtures/real");

async function loadJpegAsRgba(filename: string): Promise<{
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
}> {
    const filePath = path.join(FIXTURES_DIR, filename);
    const { data, info } = await sharp(filePath)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
    return {
        rgba: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
        width: info.width,
        height: info.height,
    };
}

function fillRectRgba(
    buf: Uint8ClampedArray,
    width: number,
    height: number,
    x0: number,
    y0: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number
) {
    const ix0 = Math.max(0, Math.floor(x0));
    const iy0 = Math.max(0, Math.floor(y0));
    const ix1 = Math.min(width, Math.ceil(x0 + w));
    const iy1 = Math.min(height, Math.ceil(y0 + h));
    for (let y = iy0; y < iy1; y++) {
        for (let x = ix0; x < ix1; x++) {
            const p = (y * width + x) * 4;
            buf[p] = r;
            buf[p + 1] = g;
            buf[p + 2] = b;
            buf[p + 3] = 255;
        }
    }
}

function drawCircleRgba(
    buf: Uint8ClampedArray,
    width: number,
    height: number,
    cx: number,
    cy: number,
    radius: number,
    filled: boolean,
    ink = 24
) {
    const x0 = Math.max(0, Math.floor(cx - radius - 2));
    const x1 = Math.min(width - 1, Math.ceil(cx + radius + 2));
    const y0 = Math.max(0, Math.floor(cy - radius - 2));
    const y1 = Math.min(height - 1, Math.ceil(cy + radius + 2));
    for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
            const d = Math.hypot(x - cx, y - cy);
            if ((filled && d <= radius * 0.88) || Math.abs(d - radius) <= 1.2) {
                const p = (y * width + x) * 4;
                buf[p] = ink;
                buf[p + 1] = ink;
                buf[p + 2] = ink;
                buf[p + 3] = 255;
            }
        }
    }
}

function renderSyntheticV2Sheet(opts: {
    examId: string;
    examCode: string;
    totalQuestions: number;
    optionsCount: number;
    markingMode: "AUTOMATIC" | "MANUAL";
    studentBarcode?: string;
    studentIdentifier?: string;
    shadedAnswers: Record<string, string>;
    rotate180?: boolean;
}): Uint8ClampedArray {
    const pxMm = OMR_CANONICAL_PX_PER_MM;
    const W = OMR_CANONICAL_WIDTH_PX;
    const H = OMR_CANONICAL_HEIGHT_PX;
    const buf = new Uint8ClampedArray(W * H * 4);
    buf.fill(255);

    // 4 larger v2 7x7mm black corner fiducials centered at OMR_FIDUCIAL_CENTERS_MM
    const halfF = OMR_FIDUCIAL_SIZE_MM / 2;
    for (const pt of Object.values(OMR_FIDUCIAL_CENTERS_MM)) {
        fillRectRgba(
            buf,
            W,
            H,
            (pt.x - halfF) * pxMm,
            (pt.y - halfF) * pxMm,
            OMR_FIDUCIAL_SIZE_MM * pxMm,
            OMR_FIDUCIAL_SIZE_MM * pxMm,
            10,
            10,
            10
        );
    }

    const geo = buildStandardSheetGeometry({
        headerHeightMm: 27,
        totalQuestions: opts.totalQuestions,
        optionsCount: opts.optionsCount,
    });
    const payload = encodeOmrUnifiedQrPayload({
        examId: opts.examId,
        examCode: opts.examCode,
        markingMode: opts.markingMode,
        totalQuestions: opts.totalQuestions,
        optionsCount: opts.optionsCount,
        gridStartYPage1Mm: geo.gridStartYPage1Mm,
        studentBarcode: opts.studentBarcode,
        studentIdentifier: opts.studentIdentifier,
    });

    const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
    const qrBox = geo.unifiedQrBoxMm!;
    const modCount = qr.modules.size;
    const quiet = 1.5;
    const cellMm = qrBox.w / (modCount + quiet * 2);
    for (let r = 0; r < modCount; r++) {
        for (let c = 0; c < modCount; c++) {
            if (qr.modules.get(r, c)) {
                fillRectRgba(
                    buf,
                    W,
                    H,
                    (qrBox.x + (c + quiet) * cellMm) * pxMm,
                    (qrBox.y + (r + quiet) * cellMm) * pxMm,
                    cellMm * pxMm + 0.5,
                    cellMm * pxMm + 0.5,
                    8,
                    8,
                    8
                );
            }
        }
    }

    const { rows } = computeOmrBubbleCoordinatesMm({
        totalQuestions: opts.totalQuestions,
        optionsCount: opts.optionsCount,
        gridStartYPage1Mm: geo.gridStartYPage1Mm,
        availHeightPage1Mm: geo.availHeightPage1Mm,
        minRowPitchMm: geo.minRowPitchMm,
    });
    for (const row of rows) {
        const chosen = opts.shadedAnswers[String(row.questionNumber)];
        for (const b of row.bubbles) {
            drawCircleRgba(
                buf,
                W,
                H,
                b.cxMm * pxMm,
                b.cyMm * pxMm,
                b.radiusMm * pxMm,
                chosen === b.option
            );
        }
    }

    if (opts.rotate180) {
        const flipped = new Uint8ClampedArray(buf.length);
        const total = W * H;
        for (let i = 0; i < total; i++) {
            const j = total - 1 - i;
            flipped[j * 4] = buf[i * 4]!;
            flipped[j * 4 + 1] = buf[i * 4 + 1]!;
            flipped[j * 4 + 2] = buf[i * 4 + 2]!;
            flipped[j * 4 + 3] = 255;
        }
        return flipped;
    }

    return buf;
}

function solveHomography4(
    src: Array<{ x: number; y: number }>,
    dst: Array<{ x: number; y: number }>
): Float64Array {
    const A: number[][] = [];
    for (let i = 0; i < 4; i++) {
        const { x, y } = src[i]!;
        const { x: u, y: v } = dst[i]!;
        A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
        A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let col = 0; col < 8; col++) {
        let piv = col;
        for (let r = col + 1; r < 8; r++) {
            if (Math.abs(A[r]![col]!) > Math.abs(A[piv]![col]!)) piv = r;
        }
        [A[col], A[piv]] = [A[piv]!, A[col]!];
        const d = A[col]![col]!;
        for (let k = col; k <= 8; k++) A[col]![k]! /= d;
        for (let r = 0; r < 8; r++) {
            if (r === col) continue;
            const f = A[r]![col]!;
            for (let k = col; k <= 8; k++) A[r]![k]! -= f * A[col]![k]!;
        }
    }
    const h = new Float64Array(9);
    for (let i = 0; i < 8; i++) h[i] = A[i]![8]!;
    h[8] = 1;
    return h;
}

function embedSheetInDeskFrame(
    sheet: Uint8ClampedArray,
    opts?: { tiltPx?: number; shadowDarken?: number }
): { rgba: Uint8ClampedArray; width: number; height: number } {
    const outW = 900;
    const outH = 1280;
    const out = new Uint8ClampedArray(outW * outH * 4);
    // Warm dark wooden desk background
    for (let i = 0; i < out.length; i += 4) {
        out[i] = 88;
        out[i + 1] = 74;
        out[i + 2] = 62;
        out[i + 3] = 255;
    }

    const tilt = opts?.tiltPx ?? 24;
    const shadow = opts?.shadowDarken ?? 0;
    const srcW = OMR_CANONICAL_WIDTH_PX;
    const srcH = OMR_CANONICAL_HEIGHT_PX;

    // True projective homography mapping camera frame (x, y) -> canonical A4 (sx, sy)
    const dstQuad = [
        { x: 95 + tilt, y: 105 },
        { x: outW - 95 - tilt, y: 95 },
        { x: outW - 85, y: 1180 },
        { x: 85, y: 1190 },
    ];
    const srcQuad = [
        { x: 0, y: 0 },
        { x: srcW - 1, y: 0 },
        { x: srcW - 1, y: srcH - 1 },
        { x: 0, y: srcH - 1 },
    ];
    const H = solveHomography4(dstQuad, srcQuad);

    for (let y = 0; y < outH; y++) {
        for (let x = 0; x < outW; x++) {
            const w = H[6]! * x + H[7]! * y + H[8]!;
            const sx = (H[0]! * x + H[1]! * y + H[2]!) / w;
            const sy = (H[3]! * x + H[4]! * y + H[5]!) / w;
            if (sx >= 0 && sx < srcW - 1 && sy >= 0 && sy < srcH - 1) {
                const sp = (Math.floor(sy) * srcW + Math.floor(sx)) * 4;
                const dp = (y * outW + x) * 4;
                const u = sx / srcW;
                const v = sy / srcH;
                const shade = shadow > 0 ? 1 - shadow * Math.max(0, (u + v - 0.6) / 1.4) : 1;
                out[dp] = Math.round(sheet[sp]! * shade);
                out[dp + 1] = Math.round(sheet[sp + 1]! * shade);
                out[dp + 2] = Math.round(sheet[sp + 2]! * shade);
                out[dp + 3] = 255;
            }
        }
    }

    return { rgba: out, width: outW, height: outH };
}

describe("v2 Unified GA3 QR & Real-World OMR Photo Regression Suite", () => {
    it("encodes GA3 unified payloads within QR Version 2-M (Manual) and 3-M (Automatic) and enforces examIdHash", () => {
        const autoPayload = encodeOmrUnifiedQrPayload({
            examId: "exam_cuid_real_chem_2026_v2",
            examCode: "OMR-2026-3636",
            markingMode: "AUTOMATIC",
            totalQuestions: 50,
            optionsCount: 4,
            gridStartYPage1Mm: 105.1,
            studentBarcode: "GA-OMR202-3C113F30",
            studentIdentifier: "STD/26/0003",
        });
        const autoQr = QRCode.create(autoPayload, { errorCorrectionLevel: "M" });
        expect(autoQr.modules.size).toBeLessThanOrEqual(29);

        const decodedAuto = decodeOmrSheetQrPayload(autoPayload);
        expect(decodedAuto).toMatchObject({
            version: 2,
            kind: "unified",
            examCode: "OMR-2026-3636",
            examIdHash: computeShortExamFingerprint("exam_cuid_real_chem_2026_v2"),
            markingMode: "AUTOMATIC",
            totalQuestions: 50,
            optionsCount: 4,
            gridStartYPage1Mm: 105.1,
            studentBarcode: "GA-OMR202-3C113F30",
            studentIdentifier: "STD/26/0003",
        });

        const manualPayload = encodeOmrUnifiedQrPayload({
            examId: "exam_cuid_manual_math_2026",
            examCode: "OMR-2026-4410",
            markingMode: "MANUAL",
            totalQuestions: 40,
            optionsCount: 4,
            gridStartYPage1Mm: 105.1,
        });
        const manualQr = QRCode.create(manualPayload, { errorCorrectionLevel: "M" });
        expect(manualQr.modules.size).toBeLessThanOrEqual(25);
        const decodedManual = decodeOmrSheetQrPayload(manualPayload);
        expect(decodedManual?.kind).toBe("unified");
        expect(decodedManual?.markingMode).toBe("MANUAL");

        // Recreated exam sharing the same examCode must be rejected via examIdHash
        const mismatchCheck = validateScannedSheetAgainstExam({
            expectedExam: {
                examId: "exam_cuid_DIFFERENT_RECORD",
                examCode: "OMR-2026-3636",
                totalQuestions: 50,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
            },
            qrPayload: decodedAuto,
            candidateQrPayload: null,
            detectedBarcode: decodedAuto?.studentBarcode || null,
        });
        expect(mismatchCheck.mismatchKind).toBe("PREVIOUS_EXAM_SHEET");
    });

    it("scans real Photo 1 (tilted dark cluttered desk) automatically with direct fiducial lock & exact marks", async () => {
        const frame = await loadJpegAsRgba("media_1795797563892_aec2a7bf.jpg");
        const res = await processOmrSheetFrame({
            rgba: frame.rgba,
            width: frame.width,
            height: frame.height,
            expectedExam: {
                examCode: "OMR-2026-3636",
                totalQuestions: 50,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
                validStudentBarcodes: ["GA-OMR202-3C113F30"],
            },
            forceProcess: true,
        });

        expect(res.ok).toBe(true);
        if (!res.ok) return;
        expect(res.boundaryAssisted).toBe(false);
        expect(res.qrExamMismatch).toBeNull();
        expect(res.detectedBarcode).toBe("GA-OMR202-3C113F30");
        expect(res.detectedStudentIdentifier).toBe("STD/26/0003");
        // Note: these archived physical photos were printed under the older row-major numbering
        // (1|2|3 on Row 1, 4|5|6 on Row 2, ...), while v0.1.2+ vertical column-major numbering maps:
        // Col 1 Row 1 = Q1 (red C), Col 1 Row 2 = Q2 (red B), Col 1 Row 3 = Q3 (red D),
        // Col 1 Row 9 = Q9 (blue A + pencil C), Col 1 Row 14 = Q14 (blue B + blue D),
        // Col 3 Row 1 = Q35 (red B), Col 3 Row 2 = Q36 (blue A).
        expect(res.answers["1"]).toEqual(["C"]);
        expect(res.answers["2"]).toEqual(["B"]);
        expect(res.answers["3"]).toEqual(["D"]);
        expect(res.answers["9"]).toEqual(["A", "C"]);
        expect(res.answers["14"]).toEqual(["B", "D"]);
        expect(res.answers["35"]).toEqual(["B"]);
        expect(res.answers["36"]).toEqual(["A"]);
        expect(res.answers["50"]).toEqual([]);
    });

    it("scans real Photo 3 (white sheet on white desk) automatically with direct fiducial lock & exact marks", async () => {
        const frame = await loadJpegAsRgba("media_1795797563800_c16f40be.jpg");
        const res = await processOmrSheetFrame({
            rgba: frame.rgba,
            width: frame.width,
            height: frame.height,
            expectedExam: {
                examCode: "OMR-2026-3636",
                totalQuestions: 50,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
                validStudentBarcodes: ["GA-OMR202-3C113F30"],
            },
            forceProcess: true,
        });

        expect(res.ok).toBe(true);
        if (!res.ok) return;
        expect(res.boundaryAssisted).toBe(false);
        expect(res.qrExamMismatch).toBeNull();
        expect(res.detectedBarcode).toBe("GA-OMR202-3C113F30");
        expect(res.detectedStudentIdentifier).toBe("STD/26/0003");
        expect(res.answers["1"]).toEqual(["C"]);
        expect(res.answers["2"]).toEqual(["B"]);
        expect(res.answers["3"]).toEqual(["D"]);
        expect(res.answers["9"]).toEqual(["A", "C"]);
        expect(res.answers["14"]).toEqual(["B", "D"]);
        expect(res.answers["35"]).toEqual(["B"]);
        expect(res.answers["36"]).toEqual(["A"]);
    });

    it("locks all 4 real fiducials directly on low-res Photo 2 (460x1024) without stretching to desk borders", async () => {
        const frame = await loadJpegAsRgba("media_1795797563768_f6ee74c6.jpg");
        const luma = rgbaToLuma(frame.rgba, frame.width, frame.height);
        const fid = detectSheetFiducials(luma, frame.width, frame.height);

        expect(fid.corners).not.toBeNull();
        expect(fid.detectionMethod).toBe("fiducials");
        expect(fid.perspectiveScore).toBeGreaterThan(0.85);
    });

    it("scans v2 Automatic GA3 sheets under perspective tilt & shadow in one QR pass", async () => {
        const shaded = {
            "1": "C",
            "5": "A",
            "12": "D",
            "25": "B",
            "40": "C",
            "50": "A",
        };
        const sheet = renderSyntheticV2Sheet({
            examId: "exam_v2_auto_001",
            examCode: "OMR-2026-7711",
            totalQuestions: 50,
            optionsCount: 4,
            markingMode: "AUTOMATIC",
            studentBarcode: "GA-OMR202-A1B2C3D4",
            studentIdentifier: "STD/26/0042",
            shadedAnswers: shaded,
        });
        const frame = embedSheetInDeskFrame(sheet, { tiltPx: 32, shadowDarken: 0.35 });

        const res = await processOmrSheetFrame({
            rgba: frame.rgba,
            width: frame.width,
            height: frame.height,
            expectedExam: {
                examId: "exam_v2_auto_001",
                examCode: "OMR-2026-7711",
                totalQuestions: 50,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
                validStudentBarcodes: ["GA-OMR202-A1B2C3D4"],
            },
            enhanceMode: "no_shadow",
            forceProcess: true,
        });

        expect(res.ok).toBe(true);
        if (!res.ok) return;
        expect(res.qrPayload?.kind).toBe("unified");
        expect(res.qrExamMismatch).toBeNull();
        expect(res.detectedBarcode).toBe("GA-OMR202-A1B2C3D4");
        expect(res.detectedStudentIdentifier).toBe("STD/26/0042");
        expect(res.enhanceMode).toBe("no_shadow");
        for (const [q, opt] of Object.entries(shaded)) {
            expect(res.answers[q]).toEqual([opt]);
        }
    });

    it("auto-recovers upside-down v2 Manual GA3 sheets and supports manualCorners + high_contrast mode", async () => {
        const shaded = { "1": "A", "10": "D", "20": "B", "30": "C", "40": "A" };
        const sheet = renderSyntheticV2Sheet({
            examId: "exam_v2_manual_002",
            examCode: "OMR-2026-8822",
            totalQuestions: 40,
            optionsCount: 4,
            markingMode: "MANUAL",
            shadedAnswers: shaded,
            rotate180: true,
        });
        const frame = embedSheetInDeskFrame(sheet, { tiltPx: 14, shadowDarken: 0.18 });

        // First test full auto upside-down recovery
        const autoRes = await processOmrSheetFrame({
            rgba: frame.rgba,
            width: frame.width,
            height: frame.height,
            expectedExam: {
                examId: "exam_v2_manual_002",
                examCode: "OMR-2026-8822",
                totalQuestions: 40,
                optionsCount: 4,
                markingMode: "MANUAL",
            },
            forceProcess: true,
        });
        expect(autoRes.ok).toBe(true);
        if (!autoRes.ok) return;
        expect(autoRes.isUpsideDownFixed).toBe(true);
        expect(autoRes.qrPayload?.kind).toBe("unified");
        expect(autoRes.qrExamMismatch).toBeNull();
        for (const [q, opt] of Object.entries(shaded)) {
            expect(autoRes.answers[q]).toEqual([opt]);
        }

        // Now verify CamScanner manualCorners override + high_contrast enhancement preset
        const manualRes = await processOmrSheetFrame({
            rgba: frame.rgba,
            width: frame.width,
            height: frame.height,
            expectedExam: {
                examId: "exam_v2_manual_002",
                examCode: "OMR-2026-8822",
                totalQuestions: 40,
                optionsCount: 4,
                markingMode: "MANUAL",
            },
            manualCorners: autoRes.corners,
            enhanceMode: "high_contrast",
        });
        expect(manualRes.ok).toBe(true);
        if (!manualRes.ok) return;
        expect(manualRes.manualCropped).toBe(true);
        expect(manualRes.enhanceMode).toBe("high_contrast");
        expect(manualRes.qrExamMismatch).toBeNull();
        for (const [q, opt] of Object.entries(shaded)) {
            expect(manualRes.answers[q]).toEqual([opt]);
        }
    });

    it("rotates source frames and 4-corner quads losslessly across CW and CCW 90-degree turns", () => {
        const w = 4;
        const h = 3;
        const rgba = new Uint8ClampedArray(w * h * 4);
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const p = (y * w + x) * 4;
                rgba[p] = x * 50;
                rgba[p + 1] = y * 80;
                rgba[p + 2] = 123;
                rgba[p + 3] = 255;
            }
        }
        const origCorners = buildDefaultInsetCorners(100, 200, 0.1);
        const cwFrame = rotateFrame90({ rgba, width: w, height: h }, "cw");
        expect(cwFrame.width).toBe(h);
        expect(cwFrame.height).toBe(w);

        const backFrame = rotateFrame90(cwFrame, "ccw");
        expect(backFrame.width).toBe(w);
        expect(backFrame.height).toBe(h);
        expect(Array.from(backFrame.rgba)).toEqual(Array.from(rgba));

        const cwCorners = rotateCorners90(origCorners, 100, 200, "cw");
        const backCorners = rotateCorners90(cwCorners, 200, 100, "ccw");
        expect(backCorners).toEqual(origCorners);
    });

    it("flattens & grades the real bent reference sheet both automatically and from CamScanner paper-edge manual crop", async () => {
        const frame = await loadJpegAsRgba("bent_sheet_ref.jpg");
        const expectedExam = {
            examCode: "OMR-2026-3636",
            totalQuestions: 50,
            optionsCount: 4,
            markingMode: "AUTOMATIC",
            validStudentBarcodes: ["GA-OMR202-3C113F30"],
        };

        // 1. Direct automatic scan of the bent 449x557 reference sheet
        const autoRes = await processOmrSheetFrame({
            rgba: frame.rgba,
            width: frame.width,
            height: frame.height,
            expectedExam,
            forceProcess: true,
        });
        expect(autoRes.ok).toBe(true);
        if (!autoRes.ok) return;
        expect(autoRes.curveCorrected).toBe(true);
        expect(autoRes.averageConfidence).toBeGreaterThanOrEqual(0.88);
        expect(autoRes.flaggedQuestions.length).toBeLessThanOrEqual(4);
        // Every single shaded answer across all 3 curved columns matches the physical bent sheet
        expect(autoRes.answers["1"]).toEqual(["C"]);
        expect(autoRes.answers["2"]).toEqual(["B"]);
        expect(autoRes.answers["3"]).toEqual(["D"]);
        expect(autoRes.answers["4"]).toEqual(["B"]);
        expect(autoRes.answers["9"]).toEqual(["A", "C"]);
        expect(autoRes.answers["10"]).toEqual(["C"]);
        expect(autoRes.answers["14"]).toEqual(["B", "D"]);
        expect(autoRes.answers["18"]).toEqual(["B"]);
        expect(autoRes.answers["19"]).toEqual(["C"]);
        expect(autoRes.answers["20"]).toEqual(["D"]);
        expect(autoRes.answers["26"]).toEqual(["B"]);
        expect(autoRes.answers["35"]).toEqual(["B"]);
        expect(autoRes.answers["36"]).toEqual(["A"]);
        expect(autoRes.answers["37"]).toEqual(["B"]);
        expect(autoRes.answers["50"]).toEqual([]);

        // 2. Simulate CamScanner manual crop placed on OUTER PAPER EDGES (not on the 4 black fiducial boxes!)
        const paperEdgeManualCorners = {
            topLeft: { x: 18, y: 12 },
            topRight: { x: frame.width - 52, y: 8 },
            bottomRight: { x: frame.width - 8, y: frame.height - 16 },
            bottomLeft: { x: 14, y: frame.height - 14 },
        };
        const manualRes = await processOmrSheetFrame({
            rgba: frame.rgba,
            width: frame.width,
            height: frame.height,
            expectedExam,
            manualCorners: paperEdgeManualCorners,
            enhanceMode: "no_shadow",
        });
        expect(manualRes.ok).toBe(true);
        if (!manualRes.ok) return;
        expect(manualRes.manualCropped).toBe(true);
        expect(manualRes.curveCorrected).toBe(true);
        expect(manualRes.averageConfidence).toBeGreaterThanOrEqual(0.88);
        expect(manualRes.flaggedQuestions.length).toBeLessThanOrEqual(4);
        expect(manualRes.answers["1"]).toEqual(["C"]);
        expect(manualRes.answers["2"]).toEqual(["B"]);
        expect(manualRes.answers["3"]).toEqual(["D"]);
        expect(manualRes.answers["4"]).toEqual(["B"]);
        expect(manualRes.answers["9"]).toEqual(["A", "C"]);
        expect(manualRes.answers["14"]).toEqual(["B", "D"]);
        expect(manualRes.answers["19"]).toEqual(["C"]);
        expect(manualRes.answers["20"]).toEqual(["D"]);
        expect(manualRes.answers["26"]).toEqual(["B"]);
        expect(manualRes.answers["35"]).toEqual(["B"]);
        expect(manualRes.answers["36"]).toEqual(["A"]);
        expect(manualRes.answers["37"]).toEqual(["B"]);
        expect(manualRes.answers["50"]).toEqual([]);

        // 3. Also verify CamScanner paper-edge manual crop auto-snaps fiducials + decodes QR on full-res Photo 1
        const photo1 = await loadJpegAsRgba("media_1795797563892_aec2a7bf.jpg");
        const photo1Auto = await processOmrSheetFrame({
            rgba: photo1.rgba,
            width: photo1.width,
            height: photo1.height,
            expectedExam,
            forceProcess: true,
        });
        expect(photo1Auto.ok).toBe(true);
        if (!photo1Auto.ok) return;
        // Expand true fiducials outward by ~9% to simulate user dragging crop handles to the white paper corners
        const fc = photo1Auto.corners;
        const cx = (fc.topLeft.x + fc.topRight.x + fc.bottomRight.x + fc.bottomLeft.x) / 4;
        const cy = (fc.topLeft.y + fc.topRight.y + fc.bottomRight.y + fc.bottomLeft.y) / 4;
        const pushOut = (pt: { x: number; y: number }) => ({
            x: Math.max(0, Math.min(photo1.width - 1, cx + (pt.x - cx) * 1.09)),
            y: Math.max(0, Math.min(photo1.height - 1, cy + (pt.y - cy) * 1.09)),
        });
        const photo1PaperCrop = await processOmrSheetFrame({
            rgba: photo1.rgba,
            width: photo1.width,
            height: photo1.height,
            expectedExam,
            manualCorners: {
                topLeft: pushOut(fc.topLeft),
                topRight: pushOut(fc.topRight),
                bottomRight: pushOut(fc.bottomRight),
                bottomLeft: pushOut(fc.bottomLeft),
            },
            enhanceMode: "auto",
        });
        expect(photo1PaperCrop.ok).toBe(true);
        if (!photo1PaperCrop.ok) return;
        expect(photo1PaperCrop.qrExamMismatch).toBeNull();
        expect(photo1PaperCrop.detectedBarcode).toBe("GA-OMR202-3C113F30");
        expect(photo1PaperCrop.answers["1"]).toEqual(["C"]);
        expect(photo1PaperCrop.answers["2"]).toEqual(["B"]);
        expect(photo1PaperCrop.answers["3"]).toEqual(["D"]);
        expect(photo1PaperCrop.answers["14"]).toEqual(["B", "D"]);
        expect(photo1PaperCrop.answers["35"]).toEqual(["B"]);
        expect(photo1PaperCrop.answers["36"]).toEqual(["A"]);
    });

    it("unbends and accurately grades a heavily arched/curved v2 GA3 sheet (6mm parabolic bow)", async () => {
        const shaded = {
            "1": "B",
            "8": "D",
            "17": "A",
            "18": "C",
            "26": "B",
            "34": "D",
            "35": "A",
            "43": "C",
            "50": "B",
        };
        const sheet = renderSyntheticV2Sheet({
            examId: "exam_v2_bent_003",
            examCode: "OMR-2026-9933",
            totalQuestions: 50,
            optionsCount: 4,
            markingMode: "AUTOMATIC",
            studentBarcode: "GA-OMR202-B3475C01",
            studentIdentifier: "STD/26/0099",
            shadedAnswers: shaded,
        });

        // Paint crisp 6mm printed outer border lines & 7mm dark grid banner (matching real omr-sheet-pdf.ts)
        const W = OMR_CANONICAL_WIDTH_PX;
        const H = OMR_CANONICAL_HEIGHT_PX;
        const pxMm = OMR_CANONICAL_PX_PER_MM;
        fillRectRgba(sheet, W, H, 20 * pxMm, 6 * pxMm - 1, 170 * pxMm, 3, 25, 25, 25);
        fillRectRgba(sheet, W, H, 20 * pxMm, 291 * pxMm - 1, 170 * pxMm, 3, 25, 25, 25);
        fillRectRgba(sheet, W, H, 6 * pxMm - 1, 20 * pxMm, 3, 257 * pxMm, 25, 25, 25);
        fillRectRgba(sheet, W, H, 204 * pxMm - 1, 20 * pxMm, 3, 257 * pxMm, 25, 25, 25);
        // Grid banner right above gridStartYPage1Mm (~95.6..102.6mm)
        fillRectRgba(sheet, W, H, 18 * pxMm, 95.6 * pxMm, 174 * pxMm, 7 * pxMm, 20, 31, 82);

        // Apply strong non-planar parabolic bend (6mm = 36px vertical arch + 5mm = 30px horizontal curl)
        const bent = new Uint8ClampedArray(W * H * 4);
        bent.fill(255);
        for (let y = 0; y < H; y++) {
            const v = y / (H - 1);
            const bowX = Math.sin(v * Math.PI) * 28; // +4.7mm mid-height bow
            for (let x = 0; x < W; x++) {
                const u = x / (W - 1);
                const bowY = Math.sin(u * Math.PI) * 32; // +5.3mm mid-width sag
                // Inverse warp: flat point (sx, sy) moves to curved (x, y) = (sx + bowX, sy + bowY)
                const sx = x - bowX;
                const sy = y - bowY;
                if (sx >= 0 && sx < W - 1 && sy >= 0 && sy < H - 1) {
                    const sp = (Math.floor(sy) * W + Math.floor(sx)) * 4;
                    const dp = (y * W + x) * 4;
                    bent[dp] = sheet[sp]!;
                    bent[dp + 1] = sheet[sp + 1]!;
                    bent[dp + 2] = sheet[sp + 2]!;
                    bent[dp + 3] = 255;
                }
            }
        }

        const frame = embedSheetInDeskFrame(bent, { tiltPx: 18, shadowDarken: 0.22 });
        const res = await processOmrSheetFrame({
            rgba: frame.rgba,
            width: frame.width,
            height: frame.height,
            expectedExam: {
                examId: "exam_v2_bent_003",
                examCode: "OMR-2026-9933",
                totalQuestions: 50,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
                validStudentBarcodes: ["GA-OMR202-B3475C01"],
            },
            forceProcess: true,
        });

        expect(res.ok).toBe(true);
        if (!res.ok) return;
        expect(res.curveCorrected).toBe(true);
        expect(res.qrExamMismatch).toBeNull();
        expect(res.detectedBarcode).toBe("GA-OMR202-B3475C01");
        expect(res.flaggedQuestions.length).toBe(0);
        for (const [q, opt] of Object.entries(shaded)) {
            expect(res.answers[q]).toEqual([opt]);
        }
    });
});
