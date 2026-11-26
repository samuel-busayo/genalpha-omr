import fs from "node:fs";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import QRCode from "qrcode";
import { prepareZXingModule } from "zxing-wasm/reader";
import {
    OMR_FIDUCIAL_CENTERS_MM,
    OMR_FIDUCIAL_SIZE_MM,
    buildStandardSheetGeometry,
    computeOmrBubbleCoordinatesMm,
    encodeCode128B,
    encodeOmrCandidateQrPayload,
    encodeOmrSheetQrPayload,
    gradeOmrAnswers,
} from "@repo/omr-core";
import {
    OMR_CANONICAL_HEIGHT_PX,
    OMR_CANONICAL_PX_PER_MM,
    OMR_CANONICAL_WIDTH_PX,
} from "../VisionGeometryEngine";
import {
    processOmrSheetFrame,
    validateScannedSheetAgainstExam,
} from "../OmrVisionPipeline";
import {
    OmrExamPackage,
    buildQuestionCrossCheck,
    gradeCandidateOmrSheet,
} from "../ScoringEngine";

function fillRectRgba(
    buf: Uint8ClampedArray,
    bufW: number,
    bufH: number,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number
) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(bufW, Math.ceil(x + w));
    const y1 = Math.min(bufH, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
            const p = (py * bufW + px) * 4;
            buf[p] = r;
            buf[p + 1] = g;
            buf[p + 2] = b;
            buf[p + 3] = 255;
        }
    }
}

function drawCircleRgba(
    buf: Uint8ClampedArray,
    bufW: number,
    bufH: number,
    cx: number,
    cy: number,
    radius: number,
    filled: boolean
) {
    const r2 = radius * radius;
    const innerRing2 = Math.max(0, radius - 1.8) ** 2;
    const x0 = Math.max(0, Math.floor(cx - radius - 1));
    const x1 = Math.min(bufW - 1, Math.ceil(cx + radius + 1));
    const y0 = Math.max(0, Math.floor(cy - radius - 1));
    const y1 = Math.min(bufH - 1, Math.ceil(cy + radius + 1));

    for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
            const d2 = (px - cx) ** 2 + (py - cy) ** 2;
            const p = (py * bufW + px) * 4;
            if (filled && d2 <= r2 * 0.78) {
                // Realistic heavy HB pencil / ink fill
                buf[p] = 36;
                buf[p + 1] = 36;
                buf[p + 2] = 40;
            } else if (!filled && d2 <= r2 && d2 >= innerRing2) {
                // Thin printed circle border
                buf[p] = 85;
                buf[p + 1] = 95;
                buf[p + 2] = 110;
            } else if (!filled && d2 <= (radius * 0.35) ** 2) {
                // Simulated faint printed option glyph inside empty bubble
                buf[p] = 175;
                buf[p + 1] = 182;
                buf[p + 2] = 194;
            }
        }
    }
}

function renderSyntheticCanonicalA4(params: {
    examCode: string;
    totalQuestions: number;
    optionsCount: number;
    markingMode: "MANUAL" | "AUTOMATIC";
    studentBarcode?: string;
    shadedAnswers: Record<string, string[]>;
}): Uint8ClampedArray {
    const W = OMR_CANONICAL_WIDTH_PX;
    const H = OMR_CANONICAL_HEIGHT_PX;
    const pxMm = OMR_CANONICAL_PX_PER_MM;
    const buf = new Uint8ClampedArray(W * H * 4);

    // Off-white paper stock
    for (let i = 0; i < buf.length; i += 4) {
        buf[i] = 248;
        buf[i + 1] = 249;
        buf[i + 2] = 251;
        buf[i + 3] = 255;
    }

    // 4 Black Fiducial Registration Squares
    const fHalf = (OMR_FIDUCIAL_SIZE_MM / 2) * pxMm;
    for (const pt of Object.values(OMR_FIDUCIAL_CENTERS_MM)) {
        fillRectRgba(
            buf,
            W,
            H,
            pt.x * pxMm - fHalf,
            pt.y * pxMm - fHalf,
            OMR_FIDUCIAL_SIZE_MM * pxMm,
            OMR_FIDUCIAL_SIZE_MM * pxMm,
            10,
            10,
            12
        );
    }

    const geo = buildStandardSheetGeometry({
        headerHeightMm: 34,
        totalQuestions: params.totalQuestions,
        optionsCount: params.optionsCount,
    });

    // Vector QR inside top-right manifest box (exact omr-sheet-pdf coordinates)
    const qrPayload = encodeOmrSheetQrPayload({
        examCode: params.examCode,
        markingMode: params.markingMode,
        totalQuestions: params.totalQuestions,
        optionsCount: params.optionsCount,
        gridStartYPage1Mm: geo.gridStartYPage1Mm,
        availHeightPage1Mm: geo.availHeightPage1Mm,
        infoYMm: geo.infoYMm,
        studentBarcode: params.studentBarcode,
    });

    const qr = QRCode.create(qrPayload, { errorCorrectionLevel: "M" });
    const modules = qr.modules.size;
    const qrX = geo.qrBoxMm.x * pxMm;
    const qrY = geo.qrBoxMm.y * pxMm;
    const modPx = (geo.qrBoxMm.w * pxMm) / modules;
    for (let r = 0; r < modules; r++) {
        for (let c = 0; c < modules; c++) {
            if (qr.modules.get(r, c)) {
                const px0 = Math.round(qrX + c * modPx);
                const py0 = Math.round(qrY + r * modPx);
                const px1 = Math.round(qrX + (c + 1) * modPx);
                const py1 = Math.round(qrY + (r + 1) * modPx);
                fillRectRgba(buf, W, H, px0, py0, Math.max(1, px1 - px0), Math.max(1, py1 - py0), 8, 8, 12);
            }
        }
    }

    // Vector Code-128 Barcode in Candidate Box
    if (params.studentBarcode) {
        const bars = encodeCode128B(params.studentBarcode);
        const bcX = geo.barcodeBoxMm.x * pxMm;
        const bcY = geo.barcodeBoxMm.y * pxMm;
        const unitPx = (geo.barcodeBoxMm.w * pxMm) / bars.totalModules;
        const barH = geo.barcodeBoxMm.h * pxMm;
        for (const bar of bars.bars) {
            fillRectRgba(
                buf,
                W,
                H,
                bcX + bar.x * unitPx,
                bcY,
                bar.w * unitPx,
                barH,
                8,
                8,
                12
            );
        }
    }

    // Answer Grid Bubbles matching @repo/omr-core exact millimeter layout
    const { rows } = computeOmrBubbleCoordinatesMm({
        totalQuestions: params.totalQuestions,
        optionsCount: params.optionsCount,
        gridStartYPage1Mm: geo.gridStartYPage1Mm,
        availHeightPage1Mm: geo.availHeightPage1Mm,
        minRowPitchMm: geo.minRowPitchMm,
    });

    for (const row of rows) {
        const expected = params.shadedAnswers[String(row.questionNumber)] || [];
        for (const b of row.bubbles) {
            drawCircleRgba(
                buf,
                W,
                H,
                b.cxMm * pxMm,
                b.cyMm * pxMm,
                b.radiusMm * pxMm,
                expected.includes(b.option)
            );
        }
    }

    return buf;
}

function solveHomography3x3(
    src: Array<{ x: number; y: number }>,
    dst: Array<{ x: number; y: number }>
): number[] {
    const A: number[][] = [];
    for (let i = 0; i < 4; i++) {
        const x = src[i]!.x;
        const y = src[i]!.y;
        const u = dst[i]!.x;
        const v = dst[i]!.y;
        A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
        A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let col = 0; col < 8; col++) {
        let pivot = col;
        for (let r = col + 1; r < 8; r++) {
            if (Math.abs(A[r]![col]!) > Math.abs(A[pivot]![col]!)) pivot = r;
        }
        [A[col], A[pivot]] = [A[pivot]!, A[col]!];
        const div = A[col]![col]!;
        for (let k = col; k <= 8; k++) A[col]![k]! /= div;
        for (let r = 0; r < 8; r++) {
            if (r === col) continue;
            const f = A[r]![col]!;
            for (let k = col; k <= 8; k++) A[r]![k]! -= f * A[col]![k]!;
        }
    }
    return [A[0]![8]!, A[1]![8]!, A[2]![8]!, A[3]![8]!, A[4]![8]!, A[5]![8]!, A[6]![8]!, A[7]![8]!, 1];
}

/**
 * Simulate handheld 3D smartphone perspective photograph (pitch + yaw + roll + lighting falloff).
 */
function simulatePhoneCameraPhoto(
    sheetRgba: Uint8ClampedArray,
    options: { rotate180?: boolean } = {}
): { data: Uint8ClampedArray; width: number; height: number } {
    const dstW = 1480;
    const dstH = 2040;
    const out = new Uint8ClampedArray(dstW * dstH * 4);

    // Desk wood-tone backdrop around the A4 paper margins
    for (let y = 0; y < dstH; y++) {
        const shade = 1 - (y / dstH) * 0.14;
        for (let x = 0; x < dstW; x++) {
            const p = (y * dstW + x) * 4;
            out[p] = Math.round(170 * shade);
            out[p + 1] = Math.round(150 * shade);
            out[p + 2] = Math.round(130 * shade);
            out[p + 3] = 255;
        }
    }

    // 4 destination sheet boundary corners on the camera sensor (true 3D pitch + yaw skew)
    const dstPaperCorners = [
        { x: 165, y: 120 }, // topLeft
        { x: 1285, y: 155 }, // topRight (slight roll + pitch tilt)
        { x: 1345, y: 1870 }, // bottomRight
        { x: 125, y: 1845 }, // bottomLeft
    ];

    const srcCorners = options.rotate180
        ? [
            { x: OMR_CANONICAL_WIDTH_PX - 1, y: OMR_CANONICAL_HEIGHT_PX - 1 },
            { x: 0, y: OMR_CANONICAL_HEIGHT_PX - 1 },
            { x: 0, y: 0 },
            { x: OMR_CANONICAL_WIDTH_PX - 1, y: 0 },
        ]
        : [
            { x: 0, y: 0 },
            { x: OMR_CANONICAL_WIDTH_PX - 1, y: 0 },
            { x: OMR_CANONICAL_WIDTH_PX - 1, y: OMR_CANONICAL_HEIGHT_PX - 1 },
            { x: 0, y: OMR_CANONICAL_HEIGHT_PX - 1 },
        ];

    // Map camera photo (dx, dy) -> source sheet (sx, sy) cleanly
    const Hinv = solveHomography3x3(dstPaperCorners, srcCorners);

    for (let y = 90; y < 1920; y++) {
        for (let x = 100; x < 1380; x++) {
            const w = Hinv[6]! * x + Hinv[7]! * y + Hinv[8]!;
            const sx = (Hinv[0]! * x + Hinv[1]! * y + Hinv[2]!) / w;
            const sy = (Hinv[3]! * x + Hinv[4]! * y + Hinv[5]!) / w;

            if (sx >= 0 && sx < OMR_CANONICAL_WIDTH_PX - 1 && sy >= 0 && sy < OMR_CANONICAL_HEIGHT_PX - 1) {
                const ix = Math.floor(sx);
                const iy = Math.floor(sy);
                const fx = sx - ix;
                const fy = sy - iy;
                const w00 = (1 - fx) * (1 - fy);
                const w10 = fx * (1 - fy);
                const w01 = (1 - fx) * fy;
                const w11 = fx * fy;
                const p00 = (iy * OMR_CANONICAL_WIDTH_PX + ix) * 4;
                const p10 = p00 + 4;
                const p01 = p00 + OMR_CANONICAL_WIDTH_PX * 4;
                const p11 = p01 + 4;
                const d = (y * dstW + x) * 4;
                const lightScale = 0.92 + 0.08 * (1 - x / (2 * dstW) - y / (2 * dstH));

                out[d] = Math.round(
                    (sheetRgba[p00]! * w00 + sheetRgba[p10]! * w10 + sheetRgba[p01]! * w01 + sheetRgba[p11]! * w11) *
                    lightScale
                );
                out[d + 1] = Math.round(
                    (sheetRgba[p00 + 1]! * w00 + sheetRgba[p10 + 1]! * w10 + sheetRgba[p01 + 1]! * w01 + sheetRgba[p11 + 1]! * w11) *
                    lightScale
                );
                out[d + 2] = Math.round(
                    (sheetRgba[p00 + 2]! * w00 + sheetRgba[p10 + 2]! * w10 + sheetRgba[p01 + 2]! * w01 + sheetRgba[p11 + 2]! * w11) *
                    lightScale
                );
                out[d + 3] = 255;
            }
        }
    }

    return { data: out, width: dstW, height: dstH };
}

describe("OMR On-Device Vision Pipeline & Scoring Parity", () => {
    beforeAll(() => {
        const req = createRequire(import.meta.url);
        const wasmPath = req.resolve("zxing-wasm/reader/zxing_reader.wasm");
        const bytes = fs.readFileSync(wasmPath);
        prepareZXingModule({
            overrides: {
                wasmBinary: bytes.buffer.slice(
                    bytes.byteOffset,
                    bytes.byteOffset + bytes.byteLength
                ),
            },
        });
    });

    it("locks fiducials, warps perspective, decodes QR + Code-128, and extracts bubbles accurately", async () => {
        const totalQuestions = 40;
        const shaded: Record<string, string[]> = {};
        const choiceCycle = ["A", "B", "C", "D"];
        for (let q = 1; q <= totalQuestions; q++) {
            shaded[String(q)] = [choiceCycle[(q - 1) % 4]!];
        }
        // Inject intentional double-fill & blank cases for edge verification
        shaded["3"] = ["A", "C"];
        shaded["4"] = [];

        const sheet = renderSyntheticCanonicalA4({
            examCode: "MTH101",
            totalQuestions,
            optionsCount: 4,
            markingMode: "AUTOMATIC",
            studentBarcode: "GA-MTH101-A9F201B4",
            shadedAnswers: shaded,
        });

        const photo = simulatePhoneCameraPhoto(sheet);
        const result = await processOmrSheetFrame({
            rgba: photo.data,
            width: photo.width,
            height: photo.height,
            expectedExam: {
                examCode: "MTH101",
                totalQuestions,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
            },
            forceProcess: true,
        });

        expect(result.ok).toBe(true);
        if (!result.ok) return;

        expect(result.isUpsideDownFixed).toBe(false);
        expect(result.qrExamMismatch).toBeNull();
        expect(result.qrPayload?.examCode).toBe("MTH101");
        expect(result.qrPayload?.totalQuestions).toBe(totalQuestions);
        expect(result.detectedBarcode).toBe("GA-MTH101-A9F201B4");

        expect(result.answers["1"]).toEqual(["A"]);
        expect(result.answers["2"]).toEqual(["B"]);
        expect(result.answers["3"]?.sort()).toEqual(["A", "C"]);
        expect(result.answers["4"]).toEqual([]);
        expect(result.flaggedQuestions).toContain(3);

        let exactMatches = 0;
        for (let q = 1; q <= totalQuestions; q++) {
            const exp = [...(shaded[String(q)] || [])].sort();
            const got = [...(result.answers[String(q)] || [])].sort();
            if (exp.length === got.length && exp.every((v, idx) => v === got[idx])) {
                exactMatches++;
            }
        }
        expect(exactMatches).toBe(totalQuestions);
    }, 15000);

    it("auto-recovers 180-degree upside-down sheets via header QR orientation detection", async () => {
        const shaded: Record<string, string[]> = {};
        for (let q = 1; q <= 20; q++) {
            shaded[String(q)] = [q === 1 ? "D" : q === 20 ? "A" : "B"];
        }

        const sheet = renderSyntheticCanonicalA4({
            examCode: "ENG202",
            totalQuestions: 20,
            optionsCount: 4,
            markingMode: "AUTOMATIC",
            studentBarcode: "GA-ENG202-11223344",
            shadedAnswers: shaded,
        });

        const upsideDownPhoto = simulatePhoneCameraPhoto(sheet, { rotate180: true });
        const result = await processOmrSheetFrame({
            rgba: upsideDownPhoto.data,
            width: upsideDownPhoto.width,
            height: upsideDownPhoto.height,
            forceProcess: true,
        });

        expect(result.ok).toBe(true);
        if (!result.ok) return;

        expect(result.isUpsideDownFixed).toBe(true);
        expect(result.qrPayload?.examCode).toBe("ENG202");
        expect(result.detectedBarcode).toBe("GA-ENG202-11223344");
        expect(result.answers["1"]).toEqual(["D"]);
        expect(result.answers["20"]).toEqual(["A"]);
    }, 15000);

    it("produces 100% identical scores & grade boundaries between ScoringEngine and @repo/omr-core", () => {
        const answerKey: Record<string, string[]> = {
            "1": ["A"],
            "2": ["B"],
            "3": ["C"],
            "4": ["D"],
            "5": ["A"],
        };
        const candidateAnswers: Record<string, string[]> = {
            "1": ["A"], // +20
            "2": ["C"], // wrong -> -2
            "3": ["A", "B"], // double -> invalid
            "4": [], // blank -> 0
            "5": ["A"], // +20 -> net 38/100
        };

        const mockExam: OmrExamPackage = {
            id: "ex1",
            examCode: "PHY101",
            title: "Physics 101",
            status: "PUBLISHED",
            markingMode: "MANUAL",
            subjectName: "Physics",
            subjectCode: "PHY",
            className: "SS1",
            classArmName: null,
            totalQuestions: 5,
            optionsCount: 4,
            totalMarks: 100,
            passingScore: 45,
            scoringType: "EXACT_MATCH",
            negativeMarkValue: 2,
            multipleBubbleRule: "INVALIDATE",
            unansweredRule: "ZERO",
            answerKey,
            layoutConfig: {},
            gradeRules: [
                { minScore: 70, maxScore: 100, grade: "A1" },
                { minScore: 40, maxScore: 69.99, grade: "C6" },
                { minScore: 0, maxScore: 39.99, grade: "F9" },
            ],
            gradedSheetsCount: 0,
            packageVersion: 1,
            packageHash: "hash",
            signature: "sig",
            students: [],
        };

        const mobileScore = gradeCandidateOmrSheet(candidateAnswers, mockExam);
        const coreScore = gradeOmrAnswers(candidateAnswers, answerKey, {
            totalQuestions: 5,
            totalMarks: 100,
            passingScore: 45,
            scoringType: "EXACT_MATCH",
            negativeMarkValue: 2,
            multipleBubbleRule: "INVALIDATE",
            unansweredRule: "ZERO",
            gradeRules: mockExam.gradeRules,
        });

        expect(mobileScore.rawScore).toBe(coreScore.rawScore);
        expect(mobileScore.percentage).toBe(coreScore.percentage);
        expect(mobileScore.grade).toBe(coreScore.grade);
        expect(mobileScore.grade).toBe("F9");
        expect(mobileScore.flaggedForReview).toBe(true);

        const crossCheck = buildQuestionCrossCheck(candidateAnswers, mockExam);
        expect(crossCheck.map((r) => r.outcome)).toEqual([
            "correct",
            "wrong",
            "invalid",
            "blank",
            "correct",
        ]);
        expect(crossCheck[1]?.keyOptions).toEqual(["B"]);
        expect(crossCheck[1]?.selectedOptions).toEqual(["C"]);
    });

    it("identifies QR and Code-128 candidate barcode on 1080p frames across variable PDF header heights", async () => {
        const pxMm = 10;
        const sheetW = Math.round(210 * pxMm);
        const sheetH = Math.round(297 * pxMm);

        function render1080pPdfFrame(headerH: number, hideQr: boolean): Uint8ClampedArray {
            const buf = new Uint8ClampedArray(sheetW * sheetH * 4);
            for (let i = 0; i < buf.length; i += 4) {
                buf[i] = 252;
                buf[i + 1] = 252;
                buf[i + 2] = 253;
                buf[i + 3] = 255;
            }
            const halfF = OMR_FIDUCIAL_SIZE_MM / 2;
            for (const pt of Object.values(OMR_FIDUCIAL_CENTERS_MM)) {
                fillRectRgba(
                    buf,
                    sheetW,
                    sheetH,
                    (pt.x - halfF) * pxMm,
                    (pt.y - halfF) * pxMm,
                    OMR_FIDUCIAL_SIZE_MM * pxMm,
                    OMR_FIDUCIAL_SIZE_MM * pxMm,
                    0,
                    0,
                    0
                );
            }

            const geo = buildStandardSheetGeometry({
                headerHeightMm: headerH,
                totalQuestions: 50,
                optionsCount: 4,
            });

            // Navy manifest header strip from omr-sheet-pdf.ts
            fillRectRgba(buf, sheetW, sheetH, 147 * pxMm, 16 * pxMm, 42.5 * pxMm, 5.8 * pxMm, 15, 23, 42);

            if (!hideQr) {
                const qrPayload = encodeOmrSheetQrPayload({
                    examCode: "OMR-2026-0001",
                    markingMode: "AUTOMATIC",
                    totalQuestions: 50,
                    optionsCount: 4,
                    gridStartYPage1Mm: geo.gridStartYPage1Mm,
                    availHeightPage1Mm: geo.availHeightPage1Mm,
                    infoYMm: geo.infoYMm,
                    studentBarcode: "GA-OMR202-8D64E952",
                });
                const qr = QRCode.create(qrPayload, { errorCorrectionLevel: "M" });
                const count = qr.modules.size;
                const cellMm = 16.8 / count;
                for (let r = 0; r < count; r++) {
                    for (let c = 0; c < count; c++) {
                        if (qr.modules.data[r * count + c]) {
                            fillRectRgba(
                                buf,
                                sheetW,
                                sheetH,
                                (148.8 + c * cellMm) * pxMm,
                                (22.9 + r * cellMm) * pxMm,
                                cellMm * pxMm,
                                cellMm * pxMm,
                                15,
                                23,
                                42
                            );
                        }
                    }
                }
            }

            const bcBoxX = 21;
            const bcBoxY = geo.infoYMm + 18.2;
            const encoded = encodeCode128B("GA-OMR202-8D64E952", 10);
            const modW = (82 * pxMm) / encoded.totalModules;
            const barY0 = Math.round((bcBoxY + 1.5) * pxMm);
            const barY1 = Math.round((bcBoxY + 12.7) * pxMm);
            const barOriginX = (bcBoxX + 4.5) * pxMm;
            for (const bar of encoded.bars) {
                const bx0 = barOriginX + bar.x * modW;
                const bx1 = bx0 + bar.w * modW;
                for (let px = Math.floor(bx0); px <= Math.floor(bx1); px++) {
                    if (px < 0 || px >= sheetW) continue;
                    const cov = Math.max(0, Math.min(px + 1, bx1) - Math.max(px, bx0));
                    const val = Math.round(252 * (1 - cov));
                    for (let py = barY0; py < barY1; py++) {
                        const p = (py * sheetW + px) * 4;
                        buf[p] = Math.min(buf[p]!, val);
                        buf[p + 1] = Math.min(buf[p + 1]!, val);
                        buf[p + 2] = Math.min(buf[p + 2]!, val);
                    }
                }
            }

            const camW = 1080;
            const camH = 1920;
            const cam = new Uint8ClampedArray(camW * camH * 4);
            for (let i = 0; i < cam.length; i += 4) {
                cam[i] = 120;
                cam[i + 1] = 110;
                cam[i + 2] = 100;
                cam[i + 3] = 255;
            }
            const sw = camW * 0.84;
            const sh = sw * (297 / 210);
            const ox = (camW - sw) / 2;
            const oy = (camH - sh) / 2;
            for (let y = 0; y < camH; y++) {
                const vn = (y - oy) / sh;
                if (vn < 0 || vn >= 1) continue;
                for (let x = 0; x < camW; x++) {
                    const un = (x - ox) / sw;
                    if (un < 0 || un >= 1) continue;
                    const sx = un * (sheetW - 1.01);
                    const sy = vn * (sheetH - 1.01);
                    const ix = sx | 0;
                    const iy = sy | 0;
                    const fx = sx - ix;
                    const fy = sy - iy;
                    const p00 = (iy * sheetW + ix) * 4;
                    const p10 = p00 + 4;
                    const p01 = p00 + sheetW * 4;
                    const p11 = p01 + 4;
                    const d = (y * camW + x) * 4;
                    for (let c = 0; c < 3; c++) {
                        cam[d + c] = Math.round(
                            buf[p00 + c]! * (1 - fx) * (1 - fy) +
                            buf[p10 + c]! * fx * (1 - fy) +
                            buf[p01 + c]! * (1 - fx) * fy +
                            buf[p11 + c]! * fx * fy
                        );
                    }
                    cam[d + 3] = 255;
                }
            }
            return cam;
        }

        const compactFrame = render1080pPdfFrame(31, false);
        const resCompact = await processOmrSheetFrame({
            rgba: compactFrame,
            width: 1080,
            height: 1920,
            forceProcess: true,
            expectedExam: {
                examCode: "OMR-2026-0001",
                totalQuestions: 50,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
            },
        });
        expect(resCompact.ok).toBe(true);
        if (resCompact.ok) {
            expect(resCompact.qrPayload?.studentBarcode).toBe("GA-OMR202-8D64E952");
            expect(resCompact.detectedBarcode).toBe("GA-OMR202-8D64E952");
        }

        const barcodeOnlyExtremeHeader = render1080pPdfFrame(46, true);
        const resBarcodeOnly = await processOmrSheetFrame({
            rgba: barcodeOnlyExtremeHeader,
            width: 1080,
            height: 1920,
            forceProcess: true,
            expectedExam: {
                examCode: "OMR-2026-0001",
                totalQuestions: 50,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
            },
        });
        expect(resBarcodeOnly.ok).toBe(true);
        if (resBarcodeOnly.ok) {
            expect(resBarcodeOnly.detectedBarcode).toBe("GA-OMR202-8D64E952");
        }
    }, 15000);

    it("decodes 25x25mm Square Candidate Exam QR (GA2) on upright, 180-deg rotated, and mismatched 1080p frames without header QR", async () => {
        const pxMm = 10;
        const sheetW = Math.round(210 * pxMm);
        const sheetH = Math.round(297 * pxMm);

        function renderCandidateSquareQrFrame(opts: {
            qrExamCode: string;
            studentIdentifier: string;
            studentBarcode: string;
            rotate180?: boolean;
        }): Uint8ClampedArray {
            const buf = new Uint8ClampedArray(sheetW * sheetH * 4);
            for (let i = 0; i < buf.length; i += 4) {
                buf[i] = 252;
                buf[i + 1] = 252;
                buf[i + 2] = 253;
                buf[i + 3] = 255;
            }
            const halfF = OMR_FIDUCIAL_SIZE_MM / 2;
            for (const pt of Object.values(OMR_FIDUCIAL_CENTERS_MM)) {
                fillRectRgba(
                    buf,
                    sheetW,
                    sheetH,
                    (pt.x - halfF) * pxMm,
                    (pt.y - halfF) * pxMm,
                    OMR_FIDUCIAL_SIZE_MM * pxMm,
                    OMR_FIDUCIAL_SIZE_MM * pxMm,
                    0,
                    0,
                    0
                );
            }

            const geo = buildStandardSheetGeometry({
                headerHeightMm: 34,
                totalQuestions: 50,
                optionsCount: 4,
            });

            // Notice: Deliberately NO top-right header QR to verify Candidate Square QR + upside-down recovery alone!
            // Paint Navy top header visual hint (dark navy strip top-right) + Candidate box white QR tray at exact PDF coords
            fillRectRgba(buf, sheetW, sheetH, 147 * pxMm, 16 * pxMm, 42.5 * pxMm, 5.8 * pxMm, 15, 23, 42);
            const trayX = 83.0;
            const trayY = geo.infoYMm + 7.2;
            fillRectRgba(buf, sheetW, sheetH, trayX * pxMm, trayY * pxMm, 29.5 * pxMm, 29.8 * pxMm, 255, 255, 255);

            const candPayload = encodeOmrCandidateQrPayload({
                examCode: opts.qrExamCode,
                studentIdentifier: opts.studentIdentifier,
                studentBarcode: opts.studentBarcode,
            });
            const qr = QRCode.create(candPayload, { errorCorrectionLevel: "M" });
            const count = qr.modules.size;
            const qrSizeMm = 25.0;
            const cellMm = qrSizeMm / count;
            const qrOriginX = 85.25;
            const qrOriginY = geo.infoYMm + 8.0;
            for (let r = 0; r < count; r++) {
                for (let c = 0; c < count; c++) {
                    if (qr.modules.get(r, c)) {
                        fillRectRgba(
                            buf,
                            sheetW,
                            sheetH,
                            (qrOriginX + c * cellMm) * pxMm,
                            (qrOriginY + r * cellMm) * pxMm,
                            cellMm * pxMm,
                            cellMm * pxMm,
                            15,
                            23,
                            42
                        );
                    }
                }
            }

            const camW = 1080;
            const camH = 1920;
            const cam = new Uint8ClampedArray(camW * camH * 4);
            for (let i = 0; i < cam.length; i += 4) {
                cam[i] = 120;
                cam[i + 1] = 110;
                cam[i + 2] = 100;
                cam[i + 3] = 255;
            }
            const sw = camW * 0.84;
            const sh = sw * (297 / 210);
            const ox = (camW - sw) / 2;
            const oy = (camH - sh) / 2;
            for (let y = 0; y < camH; y++) {
                const vn = (y - oy) / sh;
                if (vn < 0 || vn >= 1) continue;
                for (let x = 0; x < camW; x++) {
                    const un = (x - ox) / sw;
                    if (un < 0 || un >= 1) continue;
                    const su = opts.rotate180 ? 1 - un : un;
                    const sv = opts.rotate180 ? 1 - vn : vn;
                    const sx = su * (sheetW - 1.01);
                    const sy = sv * (sheetH - 1.01);
                    const ix = sx | 0;
                    const iy = sy | 0;
                    const fx = sx - ix;
                    const fy = sy - iy;
                    const p00 = (iy * sheetW + ix) * 4;
                    const p10 = p00 + 4;
                    const p01 = p00 + sheetW * 4;
                    const p11 = p01 + 4;
                    const d = (y * camW + x) * 4;
                    for (let c = 0; c < 3; c++) {
                        cam[d + c] = Math.round(
                            buf[p00 + c]! * (1 - fx) * (1 - fy) +
                            buf[p10 + c]! * fx * (1 - fy) +
                            buf[p01 + c]! * (1 - fx) * fy +
                            buf[p11 + c]! * fx * fy
                        );
                    }
                    cam[d + 3] = 255;
                }
            }
            return cam;
        }

        const uprightFrame = renderCandidateSquareQrFrame({
            qrExamCode: "OMR-2026-0001",
            studentIdentifier: "ADM-2026-042",
            studentBarcode: "GA-OMR202-8D64E952",
        });
        const uprightRes = await processOmrSheetFrame({
            rgba: uprightFrame,
            width: 1080,
            height: 1920,
            forceProcess: true,
            expectedExam: {
                examCode: "OMR-2026-0001",
                totalQuestions: 50,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
            },
        });
        expect(uprightRes.ok).toBe(true);
        if (uprightRes.ok) {
            expect(uprightRes.isUpsideDownFixed).toBe(false);
            expect(uprightRes.detectedStudentIdentifier).toBe("ADM-2026-042");
            expect(uprightRes.detectedBarcode).toBe("GA-OMR202-8D64E952");
            expect(uprightRes.qrExamMismatch).toBeNull();
        }

        const rotatedFrame = renderCandidateSquareQrFrame({
            qrExamCode: "OMR-2026-0001",
            studentIdentifier: "ADM-2026-042",
            studentBarcode: "GA-OMR202-8D64E952",
            rotate180: true,
        });
        const rotatedRes = await processOmrSheetFrame({
            rgba: rotatedFrame,
            width: 1080,
            height: 1920,
            forceProcess: true,
            expectedExam: {
                examCode: "OMR-2026-0001",
                totalQuestions: 50,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
            },
        });
        expect(rotatedRes.ok).toBe(true);
        if (rotatedRes.ok) {
            expect(rotatedRes.isUpsideDownFixed).toBe(true);
            expect(rotatedRes.detectedStudentIdentifier).toBe("ADM-2026-042");
            expect(rotatedRes.detectedBarcode).toBe("GA-OMR202-8D64E952");
        }

        const mismatchFrame = renderCandidateSquareQrFrame({
            qrExamCode: "OTHER-EXAM-999",
            studentIdentifier: "ADM-2026-042",
            studentBarcode: "GA-OMR202-8D64E952",
        });
        const mismatchRes = await processOmrSheetFrame({
            rgba: mismatchFrame,
            width: 1080,
            height: 1920,
            forceProcess: true,
            expectedExam: {
                examCode: "OMR-2026-0001",
                totalQuestions: 50,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
            },
        });
        expect(mismatchRes.ok).toBe(true);
        if (mismatchRes.ok) {
            expect(mismatchRes.qrExamMismatch).toContain("OTHER-EXAM-999");
            expect(mismatchRes.sheetMismatchKind).toBe("WRONG_EXAM_CODE");
        }
    }, 15000);

    it("flags wrong exam, previous exam ID, unissued barcode, wrong marking mode, outdated layout, and missing sheet code as Wrong OMR-Sheet", () => {
        const expectedExam = {
            examId: "exam_2026_term2_mth",
            examCode: "OMR-2026-4410",
            totalQuestions: 50,
            optionsCount: 4,
            markingMode: "AUTOMATIC",
            validStudentBarcodes: ["GA-OMR202-11223344", "GA-OMR202-55667788"],
        };

        // 1. Valid matching sheet tallies cleanly
        const validCheck = validateScannedSheetAgainstExam({
            expectedExam,
            qrPayload: {
                version: 1,
                kind: "manifest",
                examId: "exam_2026_term2_mth",
                examCode: "OMR-2026-4410",
                markingMode: "AUTOMATIC",
                totalQuestions: 50,
                optionsCount: 4,
            },
            candidateQrPayload: {
                version: 1,
                kind: "candidate",
                examId: "exam_2026_term2_mth",
                examCode: "OMR-2026-4410",
                markingMode: "AUTOMATIC",
                studentIdentifier: "STD/26/0001",
                studentBarcode: "GA-OMR202-11223344",
            },
            detectedBarcode: "GA-OMR202-11223344",
        });
        expect(validCheck.mismatchReason).toBeNull();
        expect(validCheck.mismatchKind).toBeNull();

        // 2. Previous exam that reused the same examCode but has a different examId
        const previousExamIdCheck = validateScannedSheetAgainstExam({
            expectedExam,
            qrPayload: {
                version: 1,
                kind: "manifest",
                examId: "exam_2025_term1_old",
                examCode: "OMR-2026-4410",
                markingMode: "AUTOMATIC",
                totalQuestions: 50,
                optionsCount: 4,
            },
            candidateQrPayload: null,
            detectedBarcode: "GA-OMR202-11223344",
        });
        expect(previousExamIdCheck.mismatchKind).toBe("PREVIOUS_EXAM_SHEET");
        expect(previousExamIdCheck.mismatchReason).toContain("Wrong or Previous OMR-Sheet");

        // 3. Dedicated barcode from a previous exam (same prefix GA-OMR202, different SHA256 digest)
        const previousExamBarcodeCheck = validateScannedSheetAgainstExam({
            expectedExam,
            qrPayload: null,
            candidateQrPayload: null,
            detectedBarcode: "GA-OMR202-DEADBEEF",
        });
        expect(previousExamBarcodeCheck.mismatchKind).toBe("WRONG_SHEET_BARCODE");
        expect(previousExamBarcodeCheck.mismatchReason).toContain("GA-OMR202-DEADBEEF");

        // 4. Manual generic sheet scanned under an Automatic dedicated exam
        const wrongModeCheck = validateScannedSheetAgainstExam({
            expectedExam,
            qrPayload: {
                version: 1,
                kind: "manifest",
                examId: "exam_2026_term2_mth",
                examCode: "OMR-2026-4410",
                markingMode: "MANUAL",
                totalQuestions: 50,
                optionsCount: 4,
            },
            candidateQrPayload: null,
            detectedBarcode: null,
        });
        expect(wrongModeCheck.mismatchKind).toBe("MARKING_MODE_MISMATCH");

        // 5. Outdated draft sheet with 40 questions scanned under 50-question exam
        const outdatedCountCheck = validateScannedSheetAgainstExam({
            expectedExam: { ...expectedExam, markingMode: "MANUAL", validStudentBarcodes: [] },
            qrPayload: {
                version: 1,
                kind: "manifest",
                examId: "exam_2026_term2_mth",
                examCode: "OMR-2026-4410",
                markingMode: "MANUAL",
                totalQuestions: 40,
                optionsCount: 4,
            },
            candidateQrPayload: null,
            detectedBarcode: null,
        });
        expect(outdatedCountCheck.mismatchKind).toBe("QUESTION_COUNT_MISMATCH");

        // 6. Blank / non-OMR paper with no dedicated QR or barcode
        const missingCodeCheck = validateScannedSheetAgainstExam({
            expectedExam,
            qrPayload: null,
            candidateQrPayload: null,
            detectedBarcode: null,
        });
        expect(missingCodeCheck.mismatchKind).toBe("MISSING_SHEET_CODE");
        expect(missingCodeCheck.mismatchReason).toContain("Wrong or Unverified OMR-Sheet");
    });

    it("removes heavy uneven shadows and reads light HB pencil shading cleanly", async () => {
        const totalQuestions = 20;
        const darkAnswers: Record<string, string[]> = {
            "1": ["A"],
            "2": ["C"],
            "5": ["D"],
            "10": ["B"],
            "15": ["A"],
        };
        const faintPencilQuestions = new Set(["3", "4", "8", "12", "18"]);
        const expectedAll: Record<string, string[]> = {
            ...darkAnswers,
            "3": ["B"],
            "4": ["D"],
            "8": ["A"],
            "12": ["C"],
            "18": ["B"],
        };

        const sheet = renderSyntheticCanonicalA4({
            examCode: "SHD101",
            totalQuestions,
            optionsCount: 4,
            markingMode: "AUTOMATIC",
            studentBarcode: "GA-SHD101-CAFE1234",
            shadedAnswers: darkAnswers,
        });

        // Paint light HB pencil marks (~164 luma vs ~249 paper) onto specific answers
        const geo = buildStandardSheetGeometry({
            headerHeightMm: 34,
            totalQuestions,
            optionsCount: 4,
        });
        const { rows } = computeOmrBubbleCoordinatesMm({
            totalQuestions,
            optionsCount: 4,
            gridStartYPage1Mm: geo.gridStartYPage1Mm,
            availHeightPage1Mm: geo.availHeightPage1Mm,
            minRowPitchMm: geo.minRowPitchMm,
        });
        const pxMm = OMR_CANONICAL_PX_PER_MM;
        for (const row of rows) {
            const qKey = String(row.questionNumber);
            if (!faintPencilQuestions.has(qKey)) continue;
            const targetOpt = expectedAll[qKey]![0]!;
            for (const b of row.bubbles) {
                if (b.option !== targetOpt) continue;
                const cx = b.cxMm * pxMm;
                const cy = b.cyMm * pxMm;
                const r = b.radiusMm * pxMm;
                const rFill2 = (r * 0.78) ** 2;
                for (let py = Math.floor(cy - r); py <= Math.ceil(cy + r); py++) {
                    for (let px = Math.floor(cx - r); px <= Math.ceil(cx + r); px++) {
                        if ((px - cx) ** 2 + (py - cy) ** 2 <= rFill2) {
                            const p = (py * OMR_CANONICAL_WIDTH_PX + px) * 4;
                            sheet[p] = 160;
                            sheet[p + 1] = 162;
                            sheet[p + 2] = 168;
                        }
                    }
                }
            }
        }

        const photo = simulatePhoneCameraPhoto(sheet);
        // Apply deep diagonal phone/hand shadow (0.36x brightness) with realistic ~40px penumbra across sheet, QR & barcode
        const smoothStep = (edge0: number, edge1: number, x: number) => {
            const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
            return t * t * (3 - 2 * t);
        };
        for (let y = 0; y < photo.height; y++) {
            for (let x = 0; x < photo.width; x++) {
                const diag = x / photo.width + y / photo.height;
                const enter = smoothStep(0.75, 0.81, diag);
                const exit = smoothStep(1.49, 1.55, diag);
                const shadowDepth = enter * (1 - exit);
                const shadowFactor = 1 - 0.64 * shadowDepth;
                if (shadowFactor < 1) {
                    const p = (y * photo.width + x) * 4;
                    photo.data[p] = Math.round(photo.data[p]! * shadowFactor);
                    photo.data[p + 1] = Math.round(photo.data[p + 1]! * shadowFactor);
                    photo.data[p + 2] = Math.round(photo.data[p + 2]! * shadowFactor);
                }
            }
        }

        const res = await processOmrSheetFrame({
            rgba: photo.data,
            width: photo.width,
            height: photo.height,
            expectedExam: {
                examCode: "SHD101",
                totalQuestions,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
                validStudentBarcodes: ["GA-SHD101-CAFE1234"],
            },
            forceProcess: true,
        });

        expect(res.ok).toBe(true);
        if (!res.ok) return;
        expect(res.shadowRemoved).toBe(true);
        expect(res.qrPayload?.examCode).toBe("SHD101");
        expect(res.detectedBarcode).toBe("GA-SHD101-CAFE1234");
        expect(res.qrExamMismatch).toBeNull();
        for (let q = 1; q <= totalQuestions; q++) {
            expect(res.answers[String(q)]).toEqual(expectedAll[String(q)] || []);
        }
    });

    it("recovers sheet geometry via document boundary edges when one corner fiducial is washed out", async () => {
        const totalQuestions = 20;
        const shaded: Record<string, string[]> = {
            "1": ["B"],
            "2": ["D"],
            "7": ["A"],
            "14": ["C"],
            "20": ["D"],
        };
        const sheet = renderSyntheticCanonicalA4({
            examCode: "BND202",
            totalQuestions,
            optionsCount: 4,
            markingMode: "AUTOMATIC",
            studentBarcode: "GA-BND202-1234ABCD",
            shadedAnswers: shaded,
        });

        // Paint over bottom-right corner fiducial so only 3 black squares exist
        const pxMm = OMR_CANONICAL_PX_PER_MM;
        const br = OMR_FIDUCIAL_CENTERS_MM.bottomRight;
        fillRectRgba(
            sheet,
            OMR_CANONICAL_WIDTH_PX,
            OMR_CANONICAL_HEIGHT_PX,
            (br.x - 10) * pxMm,
            (br.y - 10) * pxMm,
            20 * pxMm,
            20 * pxMm,
            248,
            249,
            251
        );

        const photo = simulatePhoneCameraPhoto(sheet);
        // Darken desk surface around the sheet so document border has realistic contrast
        for (let i = 0; i < photo.data.length; i += 4) {
            if (photo.data[i]! < 190 && photo.data[i + 1]! < 175 && photo.data[i]! > photo.data[i + 2]! + 15) {
                photo.data[i] = 65;
                photo.data[i + 1] = 58;
                photo.data[i + 2] = 52;
            }
        }

        const res = await processOmrSheetFrame({
            rgba: photo.data,
            width: photo.width,
            height: photo.height,
            expectedExam: {
                examCode: "BND202",
                totalQuestions,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
                validStudentBarcodes: ["GA-BND202-1234ABCD"],
            },
            forceProcess: true,
        });

        expect(res.ok).toBe(true);
        if (!res.ok) return;
        expect(res.boundaryAssisted).toBe(true);
        expect(res.qrPayload?.examCode).toBe("BND202");
        expect(res.detectedBarcode).toBe("GA-BND202-1234ABCD");
        expect(res.answers["1"]).toEqual(["B"]);
        expect(res.answers["2"]).toEqual(["D"]);
        expect(res.answers["7"]).toEqual(["A"]);
        expect(res.answers["14"]).toEqual(["C"]);
        expect(res.answers["20"]).toEqual(["D"]);
    });

    it("accurately reads folded/creased sheets with bold black printed letters and red ink without false-flagging blank rows", async () => {
        const totalQuestions = 50;
        const shadedRed: Record<string, string> = {
            "1": "C",
            "2": "B",
            "5": "C",
            "7": "D",
        };
        const shadedPencil: Record<string, string> = {
            "25": "C",
            "26": "B",
        };
        const sheet = renderSyntheticCanonicalA4({
            examCode: "FLD50",
            totalQuestions,
            optionsCount: 4,
            markingMode: "AUTOMATIC",
            studentBarcode: "GA-FLD50-9876ABCD",
            shadedAnswers: {},
        });

        const geo = buildStandardSheetGeometry({
            headerHeightMm: 34,
            totalQuestions,
            optionsCount: 4,
        });
        const { rows } = computeOmrBubbleCoordinatesMm({
            totalQuestions,
            optionsCount: 4,
            gridStartYPage1Mm: geo.gridStartYPage1Mm,
            availHeightPage1Mm: geo.availHeightPage1Mm,
            minRowPitchMm: geo.minRowPitchMm,
        });

        const pxMm = OMR_CANONICAL_PX_PER_MM;
        // Clear nominal flat grid so we can draw warped/creased bubbles with bold #0F172A letters
        fillRectRgba(
            sheet,
            OMR_CANONICAL_WIDTH_PX,
            OMR_CANONICAL_HEIGHT_PX,
            15 * pxMm,
            (geo.gridStartYPage1Mm - 3) * pxMm,
            180 * pxMm,
            (geo.availHeightPage1Mm + 6) * pxMm,
            248,
            249,
            251
        );

        for (const row of rows) {
            const qKey = String(row.questionNumber);
            for (let optIdx = 0; optIdx < row.bubbles.length; optIdx++) {
                const b = row.bubbles[optIdx]!;
                // Simulate quarter-folded paper drift (±10px bow + 4.5px row tilt across A..D)
                const foldDx = 4.2 * Math.sin(row.rowIndex * 0.28 + row.colIndex * 1.1) - optIdx * 0.7;
                const foldDy = 9.5 * Math.cos(row.rowIndex * 0.21 + row.colIndex * 0.9) + optIdx * 1.4;
                const cx = b.cxMm * pxMm + foldDx;
                const cy = b.cyMm * pxMm + foldDy;
                const r = b.radiusMm * pxMm;
                const isRed = shadedRed[qKey] === b.option;
                const isPencil = shadedPencil[qKey] === b.option;
                const fillR = qKey === "2" && isRed ? r * 0.62 : r * 0.85;

                const r2 = r * r;
                const innerRing2 = Math.max(0, r - 2.0) ** 2;
                const x0 = Math.max(0, Math.floor(cx - r - 1));
                const x1 = Math.min(OMR_CANONICAL_WIDTH_PX - 1, Math.ceil(cx + r + 1));
                const y0 = Math.max(0, Math.floor(cy - r - 1));
                const y1 = Math.min(OMR_CANONICAL_HEIGHT_PX - 1, Math.ceil(cy + r + 1));

                for (let py = y0; py <= y1; py++) {
                    for (let px = x0; px <= x1; px++) {
                        const dx = px - cx;
                        const dy = py - cy;
                        const d2 = dx * dx + dy * dy;
                        const p = (py * OMR_CANONICAL_WIDTH_PX + px) * 4;
                        if (isRed && d2 <= fillR * fillR) {
                            sheet[p] = 192;
                            sheet[p + 1] = 56;
                            sheet[p + 2] = 58;
                        } else if (isPencil && d2 <= fillR * fillR) {
                            sheet[p] = 108;
                            sheet[p + 1] = 110;
                            sheet[p + 2] = 118;
                        } else if (d2 <= r2 && d2 >= innerRing2) {
                            sheet[p] = 15;
                            sheet[p + 1] = 23;
                            sheet[p + 2] = 42;
                        } else {
                            // Solid #0F172A center option glyph strokes (wider core on B/C/D like real PDFs)
                            const glyphScale = optIdx === 0 ? 0.34 : 0.42;
                            const glyphHole = optIdx >= 1 && Math.abs(dx) < 1.8 && Math.abs(dy) < 1.8;
                            if (!glyphHole && d2 <= (r * glyphScale) ** 2 && (Math.abs(dx) < 3.5 || Math.abs(dy) < 3.5)) {
                                sheet[p] = 15;
                                sheet[p + 1] = 23;
                                sheet[p + 2] = 42;
                            }
                        }
                    }
                }
            }
        }

        const photo = simulatePhoneCameraPhoto(sheet);
        const res = await processOmrSheetFrame({
            rgba: photo.data,
            width: photo.width,
            height: photo.height,
            expectedExam: {
                examCode: "FLD50",
                totalQuestions,
                optionsCount: 4,
                markingMode: "AUTOMATIC",
                validStudentBarcodes: ["GA-FLD50-9876ABCD"],
            },
            forceProcess: true,
        });

        expect(res.ok).toBe(true);
        if (!res.ok) return;
        expect(res.flaggedQuestions).toEqual([]);
        expect(res.answers["1"]).toEqual(["C"]);
        expect(res.answers["2"]).toEqual(["B"]);
        expect(res.answers["5"]).toEqual(["C"]);
        expect(res.answers["7"]).toEqual(["D"]);
        expect(res.answers["25"]).toEqual(["C"]);
        expect(res.answers["26"]).toEqual(["B"]);

        for (let q = 1; q <= totalQuestions; q++) {
            const key = String(q);
            if (shadedRed[key] || shadedPencil[key]) continue;
            expect(res.answers[key]).toEqual([]);
            expect(res.readings[q - 1]?.state).toBe("empty");
        }
    }, 15000);

    it("lays out question bubbles in vertical columns top-to-bottom across each column", () => {
        const { layout, rows } = computeOmrBubbleCoordinatesMm({
            totalQuestions: 50,
            optionsCount: 4,
        });
        expect(layout.columns).toBe(3);
        expect(layout.rows).toBe(17);

        // Q1 and Q2 are stacked vertically in column 0; Q18 starts column 1 at row 0
        expect(rows[0]!.questionNumber).toBe(1);
        expect(rows[0]!.colIndex).toBe(0);
        expect(rows[0]!.rowIndex).toBe(0);

        expect(rows[1]!.questionNumber).toBe(2);
        expect(rows[1]!.colIndex).toBe(0);
        expect(rows[1]!.rowIndex).toBe(1);

        expect(rows[16]!.questionNumber).toBe(17);
        expect(rows[16]!.colIndex).toBe(0);
        expect(rows[16]!.rowIndex).toBe(16);

        expect(rows[17]!.questionNumber).toBe(18);
        expect(rows[17]!.colIndex).toBe(1);
        expect(rows[17]!.rowIndex).toBe(0);

        expect(rows[49]!.questionNumber).toBe(50);
        expect(rows[49]!.colIndex).toBe(2);
        expect(rows[49]!.rowIndex).toBe(15);
    });
});
