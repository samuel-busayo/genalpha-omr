import jsQR from "jsqr";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import {
    OmrSheetQrMetadata,
    decodeCode128Scanline,
    decodeOmrSheetQrPayload,
    isValidStudentSheetBarcode,
    normalizeMarkingMode,
} from "@repo/omr-core";
import {
    BlurReport,
    ImageCropBuffer,
    LightingReport,
    OMR_CANONICAL_HEIGHT_PX,
    OMR_CANONICAL_WIDTH_PX,
    ScannedQuestionReading,
    SheetCorners,
    computeBarcodeMidbandLuma,
    detectSheetFiducials,
    extractCandidateQrCropFromCanonical,
    extractCandidateQrCropsFromSource,
    extractQrCropsFromCanonical,
    extractQrCropsFromSource,
    extractSheetBubblesFromWarpedLuma,
    extractStudentBarcodeCrop,
    extractStudentBarcodeCropFromSource,
    lightingAnalyzer,
    measureLaplacianSharpness,
    removeShadowsAndCorrectIllumination,
    resolveLayoutSpec,
    rgbaToLuma,
    rotateLuma180InPlace,
    rotateRgba180InPlace,
    solveSheetMmToSourceHomography,
    warpSheetToCanonicalA4,
} from "./VisionGeometryEngine";

let zxingInitPromise: Promise<void> | null = null;
let zxingLoadError: string | null = null;

async function fetchWasmBinary(): Promise<ArrayBuffer | undefined> {
    if (typeof fetch !== "function" || typeof wasmUrl !== "string" || !wasmUrl) {
        return undefined;
    }
    const candidates = [
        typeof self !== "undefined" && self.location?.href
            ? new URL(wasmUrl, self.location.href).href
            : wasmUrl,
        wasmUrl,
    ];
    for (const url of Array.from(new Set(candidates))) {
        try {
            const res = await fetch(url, { credentials: "same-origin" });
            if (res.ok) return await res.arrayBuffer();
        } catch {
            // Try next candidate URL
        }
    }
    return undefined;
}

async function ensureZxingReady() {
    if (zxingInitPromise) return zxingInitPromise;

    const isNode =
        typeof process !== "undefined" && Boolean((process as any).versions?.node);
    if (isNode || typeof wasmUrl !== "string" || wasmUrl.length === 0) {
        zxingInitPromise = Promise.resolve();
        return zxingInitPromise;
    }

    const resolvedWasmUrl =
        typeof self !== "undefined" && self.location?.href
            ? new URL(wasmUrl, self.location.href).href
            : wasmUrl;

    zxingInitPromise = (async () => {
        try {
            const wasmBinary = await fetchWasmBinary();
            await prepareZXingModule({
                overrides: {
                    ...(wasmBinary ? { wasmBinary } : {}),
                    locateFile: (path: string, prefix: string) =>
                        path.endsWith(".wasm") ? resolvedWasmUrl : prefix + path,
                },
                fireImmediately: true,
            });
            zxingLoadError = null;
        } catch (err: any) {
            zxingLoadError = err?.message || String(err);
            console.warn("[OMR-Vision] ZXing WASM init warning:", err);
            zxingInitPromise = null;
        }
    })();

    return zxingInitPromise;
}

function cropToImageData(crop: ImageCropBuffer): ImageData {
    const bufferCopy = new Uint8ClampedArray(crop.data);
    if (typeof ImageData !== "undefined") {
        return new ImageData(bufferCopy, crop.width, crop.height);
    }
    return {
        data: bufferCopy,
        width: crop.width,
        height: crop.height,
        colorSpace: "srgb",
    } as ImageData;
}

function decodeQrWithJsQr(crop: ImageCropBuffer): OmrSheetQrMetadata | null {
    try {
        const jsQrRes = jsQR(crop.data, crop.width, crop.height, {
            inversionAttempts: "attemptBoth",
        });
        if (jsQrRes?.data) {
            return decodeOmrSheetQrPayload(jsQrRes.data);
        }
    } catch {
        // Ignore pure-JS QR error and allow ZXing fallback
    }
    return null;
}

async function decodeQrWithZxing(crop: ImageCropBuffer): Promise<OmrSheetQrMetadata | null> {
    try {
        await ensureZxingReady();
        const img = cropToImageData(crop);
        const results = await readBarcodes(img, {
            formats: ["QRCode"],
            tryHarder: true,
            tryRotate: true,
            tryInvert: true,
            tryDenoise: true,
            tryDownscale: false,
            maxNumberOfSymbols: 1,
        });
        for (const r of results) {
            const parsed = decodeOmrSheetQrPayload(r.text || "");
            if (parsed) return parsed;
        }
    } catch (err: any) {
        if (!zxingLoadError) zxingLoadError = err?.message || String(err);
        console.warn("[OMR-Vision] QR decode exception:", err);
    }
    return null;
}

function decodeCode128ScanlineFromCrop(crop: ImageCropBuffer): string | null {
    // Pass 1: Fast pure-TS subpixel Code-128 scanline decoder across vertical bands
    const bandFractions = [0.5, 0.42, 0.58, 0.34, 0.66];
    for (const frac of bandFractions) {
        const y0 = Math.max(0, Math.floor(crop.height * (frac - 0.06)));
        const y1 = Math.min(crop.height, Math.ceil(crop.height * (frac + 0.06)));
        const bandHeight = Math.max(1, y1 - y0);
        const row = new Uint8Array(crop.width);
        for (let x = 0; x < crop.width; x++) {
            let sum = 0;
            for (let y = y0; y < y1; y++) {
                const p = (y * crop.width + x) * 4;
                sum += (crop.data[p]! * 77 + crop.data[p + 1]! * 150 + crop.data[p + 2]! * 29) >> 8;
            }
            row[x] = Math.round(sum / bandHeight);
        }
        const decoded = decodeCode128Scanline(row);
        if (decoded && (isValidStudentSheetBarcode(decoded) || /^GA-[A-Z0-9-]+$/i.test(decoded))) {
            return decoded.toUpperCase();
        }
    }

    const mid = computeBarcodeMidbandLuma(crop);
    const decodedMid = decodeCode128Scanline(mid);
    if (
        decodedMid &&
        (isValidStudentSheetBarcode(decodedMid) || /^GA-[A-Z0-9-]+$/i.test(decodedMid))
    ) {
        return decodedMid.toUpperCase();
    }
    return null;
}

async function decodeCode128ZxingFromCrop(crop: ImageCropBuffer): Promise<string | null> {
    // Pass 2: ZXing WASM with LocalAverage then GlobalHistogram binarization
    try {
        await ensureZxingReady();
        const img = cropToImageData(crop);
        for (const binarizer of ["LocalAverage", "GlobalHistogram"] as const) {
            const results = await readBarcodes(img, {
                formats: ["Code128"],
                tryHarder: true,
                tryRotate: false,
                tryInvert: true,
                tryDownscale: false,
                minLineCount: 1,
                binarizer,
                maxNumberOfSymbols: 2,
            });
            for (const r of results) {
                const text = (r.text || "").trim().toUpperCase();
                if (isValidStudentSheetBarcode(text) || /^GA-[A-Z0-9-]+$/i.test(text)) {
                    return text;
                }
            }
        }
    } catch (err) {
        console.warn("[OMR-Vision] Code128 decode exception:", err);
    }

    return null;
}

/**
 * Downsample warped 1260x1782 RGBA canonical buffer by 3x -> 420x594 preview image for UI review.
 */
function buildReviewPreviewRgba(warpedRgba: Uint8ClampedArray): {
    data: Uint8ClampedArray;
    width: number;
    height: number;
    scale: number;
} {
    const scale = 3;
    const width = Math.floor(OMR_CANONICAL_WIDTH_PX / scale); // 420
    const height = Math.floor(OMR_CANONICAL_HEIGHT_PX / scale); // 594
    const data = new Uint8ClampedArray(width * height * 4);

    for (let y = 0; y < height; y++) {
        const sy = y * scale;
        for (let x = 0; x < width; x++) {
            const sx = x * scale;
            const s = (sy * OMR_CANONICAL_WIDTH_PX + sx) * 4;
            const d = (y * width + x) * 4;
            data[d] = warpedRgba[s]!;
            data[d + 1] = warpedRgba[s + 1]!;
            data[d + 2] = warpedRgba[s + 2]!;
            data[d + 3] = 255;
        }
    }
    return { data, width, height, scale };
}

export type SheetMismatchKind =
    | "WRONG_EXAM_CODE"
    | "PREVIOUS_EXAM_SHEET"
    | "WRONG_SHEET_BARCODE"
    | "MARKING_MODE_MISMATCH"
    | "QUESTION_COUNT_MISMATCH"
    | "OPTION_COUNT_MISMATCH"
    | "MISSING_SHEET_CODE"
    | "CORRUPT_SHEET_CODES";

export interface ExpectedExamHint {
    examId?: string;
    examCode: string;
    examTitle?: string;
    totalQuestions: number;
    optionsCount: number;
    markingMode?: string;
    validStudentBarcodes?: string[];
    gridStartYPage1Mm?: number;
    availHeightPage1Mm?: number;
    infoYMm?: number;
}

export interface ProcessOmrFrameInput {
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
    expectedExam?: ExpectedExamHint;
    /** Skip soft-blur / lighting early abort when user triggers explicit capture */
    forceProcess?: boolean;
    /** Only run fast corner & quality detection without warping/bubble extraction (for live preview overlay) */
    previewProbeOnly?: boolean;
}

export interface LiveFrameProbeResult {
    ok: true;
    corners: SheetCorners | null;
    perspectiveScore: number;
    fiducialConfidence: number;
    lighting: LightingReport;
    blur: BlurReport;
    readyForAutoCapture: boolean;
}

export interface ProcessedOmrSheetResult {
    ok: true;
    corners: SheetCorners;
    perspectiveScore: number;
    lighting: LightingReport;
    blur: BlurReport;
    isUpsideDownFixed: boolean;
    qrPayload: OmrSheetQrMetadata | null;
    candidateQrPayload?: OmrSheetQrMetadata | null;
    qrExamMismatch: string | null;
    sheetMismatchKind?: SheetMismatchKind | null;
    detectedSheetCode?: string | null;
    detectedBarcode: string | null;
    detectedStudentIdentifier?: string | null;
    decoderWarning?: string;
    markingMode: "MANUAL" | "AUTOMATIC";
    readings: ScannedQuestionReading[];
    answers: Record<string, string[]>;
    averageConfidence: number;
    flaggedQuestions: number[];
    problemCount: number;
    shadowRemoved?: boolean;
    boundaryAssisted?: boolean;
    reviewPreview: {
        data: Uint8ClampedArray;
        width: number;
        height: number;
        scale: number;
    };
    cleanPreview?: {
        data: Uint8ClampedArray;
        width: number;
        height: number;
        scale: number;
    };
}

export interface ProcessOmrFailureResult {
    ok: false;
    stage: "lighting" | "blur" | "fiducials";
    reason: string;
    lighting: LightingReport;
    blur: BlurReport;
    corners: SheetCorners | null;
    perspectiveScore: number;
}

export type OmrVisionProcessOutput = ProcessedOmrSheetResult | ProcessOmrFailureResult;

function buildCleanExamPrefix(examCode: string): string {
    return (
        (examCode || "OMR")
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "")
            .slice(0, 6) || "OMR"
    );
}

export function validateScannedSheetAgainstExam(params: {
    expectedExam?: ExpectedExamHint;
    qrPayload: OmrSheetQrMetadata | null;
    candidateQrPayload: OmrSheetQrMetadata | null;
    detectedBarcode: string | null;
}): {
    mismatchReason: string | null;
    mismatchKind: SheetMismatchKind | null;
    detectedSheetCode: string | null;
} {
    const { expectedExam, qrPayload, candidateQrPayload, detectedBarcode } = params;
    const headerCode = qrPayload?.examCode?.trim().toUpperCase() || null;
    const candCode = candidateQrPayload?.examCode?.trim().toUpperCase() || null;
    const activeQrExamCode = headerCode || candCode || null;
    const detectedSheetCode = activeQrExamCode || detectedBarcode || null;

    if (!expectedExam) {
        return {
            mismatchReason: null,
            mismatchKind: null,
            detectedSheetCode,
        };
    }

    const expectedCode = expectedExam.examCode.trim().toUpperCase();
    const expectedPrefix = buildCleanExamPrefix(expectedCode);
    const expectedMode = normalizeMarkingMode(expectedExam.markingMode);

    // 1. Conflicting QR codes on the same paper
    if (headerCode && candCode && headerCode !== candCode) {
        return {
            mismatchKind: "CORRUPT_SHEET_CODES",
            detectedSheetCode: `${headerCode} / ${candCode}`,
            mismatchReason: `Wrong OMR-Sheet! Header code "${headerCode}" and sheet QR code "${candCode}" do not match.`,
        };
    }

    // 2. Dedicated Exam Code mismatch (wrong exam or previous exam with a different code)
    if (activeQrExamCode && activeQrExamCode !== expectedCode) {
        return {
            mismatchKind: "WRONG_EXAM_CODE",
            detectedSheetCode: activeQrExamCode,
            mismatchReason:
                activeQrExamCode === "EXTERNAL-QR"
                    ? `Wrong OMR-Sheet! The QR code on this paper is not a valid GenAlpha OMR sheet for "${expectedCode}".`
                    : `Wrong OMR-Sheet! This sheet belongs to exam "${activeQrExamCode}", not "${expectedCode}".`,
        };
    }

    // 3. Dedicated Exam ID mismatch (catches previous/recreated exams even if examCode was reused)
    const activeQrExamId =
        qrPayload?.examId?.trim() || candidateQrPayload?.examId?.trim() || null;
    const expectedExamId = expectedExam.examId?.trim() || null;
    if (expectedExamId && activeQrExamId && activeQrExamId !== expectedExamId) {
        return {
            mismatchKind: "PREVIOUS_EXAM_SHEET",
            detectedSheetCode: activeQrExamCode || detectedBarcode,
            mismatchReason: `Wrong or Previous OMR-Sheet! This sheet was printed for a previous or different exam record, not the current "${expectedCode}" exam.`,
        };
    }

    // 4. Missing / unreadable dedicated OMR sheet code
    if (!activeQrExamCode && !detectedBarcode) {
        return {
            mismatchKind: "MISSING_SHEET_CODE",
            detectedSheetCode: null,
            mismatchReason: `Wrong or Unverified OMR-Sheet! Dedicated sheet code for "${expectedCode}" was not found on this paper. Ensure you are scanning an official OMR sheet with its QR code clearly visible.`,
        };
    }

    // 5. Dedicated student sheet barcode verification (prefix + exact issued sheet list)
    if (detectedBarcode) {
        const cleanBc = detectedBarcode.trim().toUpperCase();
        const bcMatch = /^GA-([A-Z0-9]{1,6})-([A-F0-9]{8})$/i.exec(cleanBc);
        if (bcMatch && bcMatch[1]!.toUpperCase() !== expectedPrefix) {
            return {
                mismatchKind: "WRONG_SHEET_BARCODE",
                detectedSheetCode: cleanBc,
                mismatchReason: `Wrong or Previous OMR-Sheet! Dedicated sheet code "${cleanBc}" does not belong to exam "${expectedCode}".`,
            };
        }

        if (
            Array.isArray(expectedExam.validStudentBarcodes) &&
            expectedExam.validStudentBarcodes.length > 0
        ) {
            const issuedSet = new Set(
                expectedExam.validStudentBarcodes.map((b) => b.trim().toUpperCase())
            );
            if (!issuedSet.has(cleanBc)) {
                return {
                    mismatchKind: "WRONG_SHEET_BARCODE",
                    detectedSheetCode: cleanBc,
                    mismatchReason: `Wrong or Previous OMR-Sheet! Dedicated sheet code "${cleanBc}" was not issued for exam "${expectedCode}" (it belongs to a previous exam or another class).`,
                };
            }
        }
    }

    // 6. Marking mode mismatch (e.g. Manual generic sheet scanned under Automatic exam or vice versa)
    const sheetIsAutomatic =
        qrPayload?.markingMode === "AUTOMATIC" ||
        candidateQrPayload?.kind === "candidate" ||
        Boolean(detectedBarcode);
    const sheetExplicitlyManual =
        (qrPayload?.kind === "manifest" && qrPayload.markingMode === "MANUAL") ||
        (candidateQrPayload?.kind === "manifest" && candidateQrPayload.markingMode === "MANUAL");

    if (expectedMode === "AUTOMATIC" && sheetExplicitlyManual && !sheetIsAutomatic) {
        return {
            mismatchKind: "MARKING_MODE_MISMATCH",
            detectedSheetCode,
            mismatchReason: `Wrong OMR-Sheet! This is a Manual generic sheet, but exam "${expectedCode}" requires Automatic student-dedicated OMR sheets.`,
        };
    }

    if (expectedMode === "MANUAL" && sheetIsAutomatic) {
        return {
            mismatchKind: "MARKING_MODE_MISMATCH",
            detectedSheetCode: detectedBarcode || detectedSheetCode,
            mismatchReason: `Wrong OMR-Sheet! This is an Automatic student-dedicated sheet, but exam "${expectedCode}" uses Manual OMR sheets.`,
        };
    }

    // 7. Question count / Option count mismatch (catches outdated draft prints of the exam)
    const manifestMeta =
        qrPayload?.kind === "manifest"
            ? qrPayload
            : candidateQrPayload?.kind === "manifest"
                ? candidateQrPayload
                : qrPayload;

    if (
        manifestMeta?.totalQuestions &&
        expectedExam.totalQuestions &&
        manifestMeta.totalQuestions !== expectedExam.totalQuestions
    ) {
        return {
            mismatchKind: "QUESTION_COUNT_MISMATCH",
            detectedSheetCode,
            mismatchReason: `Wrong or Outdated OMR-Sheet! This sheet has ${manifestMeta.totalQuestions} questions, but exam "${expectedCode}" has ${expectedExam.totalQuestions} questions.`,
        };
    }

    if (
        manifestMeta?.optionsCount &&
        expectedExam.optionsCount &&
        manifestMeta.optionsCount !== expectedExam.optionsCount
    ) {
        return {
            mismatchKind: "OPTION_COUNT_MISMATCH",
            detectedSheetCode,
            mismatchReason: `Wrong or Outdated OMR-Sheet! This sheet has ${manifestMeta.optionsCount} options per question, but exam "${expectedCode}" uses ${expectedExam.optionsCount} options.`,
        };
    }

    return {
        mismatchReason: null,
        mismatchKind: null,
        detectedSheetCode,
    };
}
export function probeLiveCameraFrame(
    rgba: Uint8ClampedArray,
    width: number,
    height: number
): LiveFrameProbeResult {
    const luma = rgbaToLuma(rgba, width, height);
    const lighting = lightingAnalyzer.analyzeFromLuma(luma, width, height);
    const blur = measureLaplacianSharpness(luma, width, height);
    const fiducials = detectSheetFiducials(luma, width, height);

    const readyForAutoCapture = Boolean(
        fiducials.corners &&
        fiducials.perspectiveScore >= 0.72 &&
        fiducials.confidence >= 0.52 &&
        lighting.isAcceptable &&
        blur.isSharp
    );

    return {
        ok: true,
        corners: fiducials.corners,
        perspectiveScore: fiducials.perspectiveScore,
        fiducialConfidence: fiducials.confidence,
        lighting,
        blur,
        readyForAutoCapture,
    };
}

/**
 * Full offline OMR sheet pipeline:
 * 1. Lighting + sharpness QA
 * 2. 4-fiducial contour lock + planar homography warp -> 1260x1782 canonical A4
 * 3. Header QR decode (with 180-deg flip auto-recovery)
 * 4. Student Code-128 barcode decode (ZXing + TS scanline fallback + QR barcode backup)
 * 5. Adaptive bubble core dark extraction via @repo/omr-core exact millimeter grid
 */
export async function processOmrSheetFrame(
    input: ProcessOmrFrameInput
): Promise<OmrVisionProcessOutput> {
    const { rgba, width, height, expectedExam, forceProcess = false } = input;
    const srcLuma = rgbaToLuma(rgba, width, height);
    const lighting = lightingAnalyzer.analyzeFromLuma(srcLuma, width, height);
    const blur = measureLaplacianSharpness(srcLuma, width, height);

    if (!forceProcess && !lighting.isAcceptable) {
        return {
            ok: false,
            stage: "lighting",
            reason:
                lighting.recommendation === "turn_on_torch"
                    ? "Frame is too dark. Enable the flashlight or move into brighter light."
                    : "Strong glare detected across the sheet. Tilt slightly away from direct reflections.",
            lighting,
            blur,
            corners: null,
            perspectiveScore: 0,
        };
    }

    if (!forceProcess && !blur.isSharp) {
        return {
            ok: false,
            stage: "blur",
            reason: "Hold steady so the OMR sheet comes into crisp focus.",
            lighting,
            blur,
            corners: null,
            perspectiveScore: 0,
        };
    }

    const fiducials = detectSheetFiducials(srcLuma, width, height);
    if (!fiducials.corners) {
        return {
            ok: false,
            stage: "fiducials",
            reason:
                "Could not lock all 4 corner alignment squares. Ensure all 4 black squares at the A4 corners are clearly visible.",
            lighting,
            blur,
            corners: null,
            perspectiveScore: 0,
        };
    }

    const warpedRgba = warpSheetToCanonicalA4(rgba, width, height, fiducials.corners);
    const illumination = removeShadowsAndCorrectIllumination(
        warpedRgba,
        OMR_CANONICAL_WIDTH_PX,
        OMR_CANONICAL_HEIGHT_PX
    );
    let mmToSrcH = solveSheetMmToSourceHomography(fiducials.corners);

    async function tryDecodeQrFromCandidates(
        crops: ImageCropBuffer[],
        maxZxingFallbacks = 3
    ) {
        // Pass 1: Fast pure-JS jsQR across every crop first (~2ms/crop)
        for (const crop of crops) {
            const parsed = decodeQrWithJsQr(crop);
            if (parsed) return parsed;
        }
        // Pass 2: Heavy ZXing WASM only on up to maxZxingFallbacks key crops when jsQR missed
        const zxingLimit = Math.min(maxZxingFallbacks, crops.length);
        for (let i = 0; i < zxingLimit; i++) {
            const parsed = await decodeQrWithZxing(crops[i]!);
            if (parsed) return parsed;
        }
        return null;
    }

    function buildCandidateInfoYs(knownY?: number, exactOnly = false): number[] {
        if (typeof knownY === "number" && exactOnly) {
            return [knownY];
        }
        const list: number[] = [];
        for (const y of [knownY, 56.7, 59.7, 62.7, 65.7, 68.7, 71.7, 74.7, 77.7]) {
            if (typeof y === "number" && !list.some((c) => Math.abs(c - y) < 1.8)) {
                list.push(y);
            }
        }
        return list;
    }

    let isUpsideDownFixed = false;
    const qrCropsCanonical = extractQrCropsFromCanonical(illumination.correctedRgba);
    const headerQrCropsNormal = [
        ...extractQrCropsFromSource(rgba, width, height, mmToSrcH, false),
        qrCropsCanonical.normal,
    ];
    const headerQrFoundByJsQr = headerQrCropsNormal.map((c) => decodeQrWithJsQr(c)).find(Boolean) || null;

    const initialHintInfoYs = buildCandidateInfoYs(
        headerQrFoundByJsQr?.infoYMm ?? expectedExam?.infoYMm,
        typeof headerQrFoundByJsQr?.infoYMm === "number"
    );
    let candidateQrPayload = await tryDecodeQrFromCandidates([
        ...extractCandidateQrCropsFromSource(rgba, width, height, mmToSrcH, initialHintInfoYs, false),
        extractCandidateQrCropFromCanonical(illumination.correctedRgba, initialHintInfoYs[0], false),
    ], headerQrFoundByJsQr ? 1 : 2);

    // If header jsQR missed, try ZXing on high-res source + shadow-cleaned canonical crop (capped to 1 if GA2 already decoded)
    let qrPayload =
        headerQrFoundByJsQr ||
        (await tryDecodeQrFromCandidates(headerQrCropsNormal, candidateQrPayload ? 1 : 3));

    if (!qrPayload && !candidateQrPayload) {
        const upsideDownHeaderCrops = [
            ...extractQrCropsFromSource(rgba, width, height, mmToSrcH, true),
            qrCropsCanonical.rotated180,
        ];
        const upsideDownHeaderJsQr = upsideDownHeaderCrops.map((c) => decodeQrWithJsQr(c)).find(Boolean) || null;
        const upsideDownCandQr = !upsideDownHeaderJsQr
            ? await tryDecodeQrFromCandidates(
                [
                    ...extractCandidateQrCropsFromSource(
                        rgba,
                        width,
                        height,
                        mmToSrcH,
                        initialHintInfoYs,
                        true
                    ),
                    extractCandidateQrCropFromCanonical(
                        illumination.correctedRgba,
                        initialHintInfoYs[0],
                        true
                    ),
                ],
                2
            )
            : null;
        const upsideDownHeaderQr =
            upsideDownHeaderJsQr ||
            (await tryDecodeQrFromCandidates(upsideDownHeaderCrops, upsideDownCandQr ? 1 : 3));

        if (upsideDownHeaderQr || upsideDownCandQr) {
            rotateRgba180InPlace(
                warpedRgba,
                OMR_CANONICAL_WIDTH_PX,
                OMR_CANONICAL_HEIGHT_PX
            );
            rotateRgba180InPlace(
                illumination.correctedRgba,
                OMR_CANONICAL_WIDTH_PX,
                OMR_CANONICAL_HEIGHT_PX
            );
            rotateLuma180InPlace(illumination.correctedLuma);
            rotateLuma180InPlace(illumination.correctedInkLuma);
            mmToSrcH = solveSheetMmToSourceHomography({
                topLeft: fiducials.corners.bottomRight,
                topRight: fiducials.corners.bottomLeft,
                bottomRight: fiducials.corners.topLeft,
                bottomLeft: fiducials.corners.topRight,
            });
            qrPayload = upsideDownHeaderQr;
            candidateQrPayload = upsideDownCandQr;
            isUpsideDownFixed = true;

            if (qrPayload && !candidateQrPayload) {
                const postFlipYs = buildCandidateInfoYs(
                    qrPayload.infoYMm ?? expectedExam?.infoYMm
                );
                candidateQrPayload = await tryDecodeQrFromCandidates([
                    ...extractCandidateQrCropsFromSource(
                        rgba,
                        width,
                        height,
                        mmToSrcH,
                        postFlipYs,
                        false
                    ),
                    extractCandidateQrCropFromCanonical(
                        illumination.correctedRgba,
                        postFlipYs[0],
                        false
                    ),
                ]);
            }
        }
    }

    const manifestMeta =
        qrPayload?.kind === "manifest"
            ? qrPayload
            : candidateQrPayload?.kind === "manifest"
                ? candidateQrPayload
                : qrPayload;

    const totalQuestions =
        manifestMeta?.totalQuestions || expectedExam?.totalQuestions || 50;
    const optionsCount = manifestMeta?.optionsCount || expectedExam?.optionsCount || 4;
    const markingMode = normalizeMarkingMode(
        qrPayload?.markingMode ||
        candidateQrPayload?.markingMode ||
        expectedExam?.markingMode
    );

    const resolvedSpec = resolveLayoutSpec({
        totalQuestions,
        optionsCount,
        qrGridStartYPage1Mm:
            manifestMeta?.gridStartYPage1Mm ?? expectedExam?.gridStartYPage1Mm,
        qrAvailHeightPage1Mm:
            manifestMeta?.availHeightPage1Mm ?? expectedExam?.availHeightPage1Mm,
        qrInfoYMm: manifestMeta?.infoYMm ?? expectedExam?.infoYMm,
        markingMode,
    });

    const detectedStudentIdentifier = candidateQrPayload?.studentIdentifier || null;
    let detectedBarcode: string | null =
        candidateQrPayload?.studentBarcode || qrPayload?.studentBarcode || null;

    if (markingMode === "AUTOMATIC" && !detectedBarcode && !detectedStudentIdentifier) {
        const hasKnownInfoY = typeof manifestMeta?.infoYMm === "number";
        const candidateInfoYs = buildCandidateInfoYs(
            manifestMeta?.infoYMm ?? expectedExam?.infoYMm,
            hasKnownInfoY
        );
        const barcodeCrops: ImageCropBuffer[] = [];
        for (const candidateY of candidateInfoYs) {
            barcodeCrops.push(
                extractStudentBarcodeCrop(illumination.correctedRgba, candidateY),
                extractStudentBarcodeCropFromSource(
                    rgba,
                    width,
                    height,
                    mmToSrcH,
                    candidateY,
                    14
                )
            );
        }

        // Pass 1: Fast pure-TS Code-128 scanline check across shadow-corrected + source crops (~2ms each)
        for (const crop of barcodeCrops) {
            detectedBarcode = decodeCode128ScanlineFromCrop(crop);
            if (detectedBarcode) break;
        }

        // Pass 2: Heavy ZXing WASM fallback capped on top priority crops when scanline missed
        if (!detectedBarcode) {
            const zxingMax = hasKnownInfoY ? 2 : 4;
            for (let i = 0; i < Math.min(zxingMax, barcodeCrops.length); i++) {
                detectedBarcode = await decodeCode128ZxingFromCrop(barcodeCrops[i]!);
                if (detectedBarcode) break;
            }
        }
    }

    const validation = validateScannedSheetAgainstExam({
        expectedExam,
        qrPayload,
        candidateQrPayload: candidateQrPayload || null,
        detectedBarcode,
    });

    const bubbles = extractSheetBubblesFromWarpedLuma(
        illumination.correctedLuma,
        resolvedSpec,
        illumination.correctedInkLuma
    );
    const reviewPreview = buildReviewPreviewRgba(warpedRgba);
    const cleanPreview = buildReviewPreviewRgba(illumination.correctedRgba);

    return {
        ok: true,
        corners: fiducials.corners,
        perspectiveScore: fiducials.perspectiveScore,
        lighting,
        blur,
        isUpsideDownFixed,
        qrPayload: qrPayload || candidateQrPayload,
        candidateQrPayload,
        qrExamMismatch: validation.mismatchReason,
        sheetMismatchKind: validation.mismatchKind,
        detectedSheetCode: validation.detectedSheetCode,
        detectedBarcode,
        detectedStudentIdentifier,
        ...(zxingLoadError ? { decoderWarning: zxingLoadError } : {}),
        markingMode,
        readings: bubbles.readings,
        answers: bubbles.answers,
        averageConfidence: bubbles.averageConfidence,
        flaggedQuestions: bubbles.flaggedQuestions,
        problemCount: bubbles.problemCount,
        shadowRemoved: illumination.shadowCorrected || lighting.hasShadow,
        boundaryAssisted: fiducials.detectionMethod === "boundary_assisted",
        reviewPreview,
        cleanPreview,
    };
}
