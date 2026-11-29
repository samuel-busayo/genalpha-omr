import {
    A4_HEIGHT_MM,
    A4_WIDTH_MM,
    OMR_FIDUCIAL_CENTERS_MM,
    computeOmrBubbleCoordinatesMm,
    normalizeMarkingMode,
} from "@repo/omr-core";

export const OMR_CANONICAL_PX_PER_MM = 6;
export const OMR_CANONICAL_WIDTH_PX = Math.round(A4_WIDTH_MM * OMR_CANONICAL_PX_PER_MM); // 1260
export const OMR_CANONICAL_HEIGHT_PX = Math.round(A4_HEIGHT_MM * OMR_CANONICAL_PX_PER_MM); // 1782

export interface Point2D {
    x: number;
    y: number;
}

export interface BoundingBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface SheetCorners {
    topLeft: Point2D;
    topRight: Point2D;
    bottomRight: Point2D;
    bottomLeft: Point2D;
}

export type BubbleReadState = "filled" | "empty" | "double_filled" | "smudged" | "unreadable";
export type ConfidenceCategory = "high" | "medium" | "low" | "problem";
export type HeatmapColor = "green" | "amber" | "red";
export type OmrEnhanceMode = "auto" | "no_shadow" | "high_contrast" | "original";

export interface ConfidenceAssessment {
    category: ConfidenceCategory;
    heatmapColor: HeatmapColor;
    requiresReview: boolean;
}

export interface LightingReport {
    isAcceptable: boolean;
    hasShadow: boolean;
    hasGlare: boolean;
    meanBrightness: number;
    contrast: number;
    recommendation: "ok" | "turn_on_torch" | "move_to_light" | "reduce_glare";
}

export interface BlurReport {
    isSharp: boolean;
    sharpnessScore: number;
}

export interface FiducialDetectionResult {
    corners: SheetCorners | null;
    perspectiveScore: number;
    confidence: number;
    detectionMethod?: "fiducials" | "boundary_assisted" | "manual";
}

export interface ScannedBubbleScore {
    option: string;
    fillScore: number;
    inkFraction: number;
    paperBaseline: number;
    cxPx: number;
    cyPx: number;
    radiusPx: number;
}

export interface ScannedQuestionReading {
    questionNumber: number;
    selectedOptions: string[];
    bubbleScores: ScannedBubbleScore[];
    state: BubbleReadState;
    confidence: number;
    confidenceAssessment: ConfidenceAssessment;
}

export interface ImageCropBuffer {
    data: Uint8ClampedArray;
    width: number;
    height: number;
}

export interface SheetBubbleExtractionResult {
    readings: ScannedQuestionReading[];
    answers: Record<string, string[]>;
    averageConfidence: number;
    flaggedQuestions: number[];
    problemCount: number;
}

export interface OmrLayoutSpecInput {
    totalQuestions: number;
    optionsCount: number;
    gridStartYPage1Mm?: number;
    availHeightPage1Mm?: number;
    minRowPitchMm?: number;
    infoYMm?: number;
}

/**
 * Compute per-question confidence band & UI heatmap color.
 */
export class ConfidenceEngine {
    assess(confidence: number, state: BubbleReadState): ConfidenceAssessment {
        if (state === "double_filled" || state === "unreadable") {
            return { category: "problem", heatmapColor: "red", requiresReview: true };
        }
        if (state === "smudged" || confidence < 0.72) {
            return { category: "low", heatmapColor: "amber", requiresReview: true };
        }
        if (confidence < 0.86) {
            return { category: "medium", heatmapColor: "amber", requiresReview: false };
        }
        return { category: "high", heatmapColor: "green", requiresReview: false };
    }
}

export class PerspectiveCorrectionService {
    calculatePerspectiveScore(corners: SheetCorners): number {
        const topWidth = Math.hypot(
            corners.topRight.x - corners.topLeft.x,
            corners.topRight.y - corners.topLeft.y
        );
        const bottomWidth = Math.hypot(
            corners.bottomRight.x - corners.bottomLeft.x,
            corners.bottomRight.y - corners.bottomLeft.y
        );
        const leftHeight = Math.hypot(
            corners.bottomLeft.x - corners.topLeft.x,
            corners.bottomLeft.y - corners.topLeft.y
        );
        const rightHeight = Math.hypot(
            corners.bottomRight.x - corners.topRight.x,
            corners.bottomRight.y - corners.topRight.y
        );

        const maxW = Math.max(topWidth, bottomWidth, 1);
        const maxH = Math.max(leftHeight, rightHeight, 1);
        const widthRatio = Math.min(topWidth, bottomWidth) / maxW;
        const heightRatio = Math.min(leftHeight, rightHeight) / maxH;

        return Math.round(((widthRatio + heightRatio) / 2) * 100) / 100;
    }
}

export class LightingAnalyzer {
    analyzeFromLuma(luma: Uint8Array, width: number, height: number): LightingReport {
        const x0 = Math.floor(width * 0.12);
        const x1 = Math.ceil(width * 0.88);
        const y0 = Math.floor(height * 0.12);
        const y1 = Math.ceil(height * 0.88);
        const stepX = Math.max(1, Math.floor((x1 - x0) / 160));
        const stepY = Math.max(1, Math.floor((y1 - y0) / 160));

        let sum = 0;
        let sqSum = 0;
        let brightCount = 0;
        let count = 0;

        // Track 4 quadrant means for shadow unevenness detection
        const qSum = [0, 0, 0, 0];
        const qCount = [0, 0, 0, 0];
        const midX = width >> 1;
        const midY = height >> 1;

        for (let y = y0; y < y1; y += stepY) {
            const rowOff = y * width;
            const yQuad = y >= midY ? 2 : 0;
            for (let x = x0; x < x1; x += stepX) {
                const v = luma[rowOff + x]! / 255;
                sum += v;
                sqSum += v * v;
                if (v > 0.96) brightCount++;
                count++;

                const q = yQuad + (x >= midX ? 1 : 0);
                qSum[q]! += v;
                qCount[q]! += 1;
            }
        }

        if (count === 0) {
            return {
                isAcceptable: false,
                hasShadow: false,
                hasGlare: false,
                meanBrightness: 0,
                contrast: 0,
                recommendation: "move_to_light",
            };
        }

        const mean = sum / count;
        const variance = Math.max(0, sqSum / count - mean * mean);
        const stdDev = Math.sqrt(variance);
        const glareFraction = brightCount / count;

        const qMeans = qSum.map((s, idx) => (qCount[idx]! > 0 ? s / qCount[idx]! : mean));
        const shadowSpread = Math.max(...qMeans) - Math.min(...qMeans);

        const isTooDark = mean < 0.24;
        const hasGlare = glareFraction > 0.55 || (mean > 0.88 && stdDev < 0.12);
        const hasShadow = shadowSpread > 0.26;

        let recommendation: LightingReport["recommendation"] = "ok";
        if (isTooDark) recommendation = "turn_on_torch";
        else if (hasGlare) recommendation = "reduce_glare";
        else if (hasShadow) recommendation = "move_to_light";

        return {
            isAcceptable: !isTooDark && !hasGlare,
            hasShadow,
            hasGlare,
            meanBrightness: Number(mean.toFixed(3)),
            contrast: Number(stdDev.toFixed(3)),
            recommendation,
        };
    }
}

export const confidenceEngine = new ConfidenceEngine();
export const perspectiveCorrectionService = new PerspectiveCorrectionService();
export const lightingAnalyzer = new LightingAnalyzer();

/**
 * Convert RGBA pixel buffer into BT.601 grayscale luma (Uint8Array).
 */
export function rgbaToLuma(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
    const total = width * height;
    const out = new Uint8Array(total);
    for (let i = 0, p = 0; i < total; i++, p += 4) {
        out[i] = (rgba[p]! * 77 + rgba[p + 1]! * 150 + rgba[p + 2]! * 29) >> 8;
    }
    return out;
}

/**
 * Downscale grayscale luma using area box sampling for fast stable fiducial & sharpness checks.
 */
function downscaleLuma(
    luma: Uint8Array,
    width: number,
    height: number,
    maxDim: number
): { data: Uint8Array; width: number; height: number; scale: number } {
    const longest = Math.max(width, height);
    if (longest <= maxDim) {
        return { data: luma, width, height, scale: 1 };
    }
    const scale = maxDim / longest;
    const dstW = Math.max(64, Math.round(width * scale));
    const dstH = Math.max(64, Math.round(height * scale));
    const out = new Uint8Array(dstW * dstH);

    for (let y = 0; y < dstH; y++) {
        const sy = Math.min(height - 1, Math.floor(y / scale));
        const srcRow = sy * width;
        const dstRow = y * dstW;
        for (let x = 0; x < dstW; x++) {
            const sx = Math.min(width - 1, Math.floor(x / scale));
            out[dstRow + x] = luma[srcRow + sx]!;
        }
    }
    return { data: out, width: dstW, height: dstH, scale };
}

/**
 * Measure discrete Laplacian variance as a focus/sharpness metric.
 */
export function measureLaplacianSharpness(
    luma: Uint8Array,
    width: number,
    height: number
): BlurReport {
    const small = downscaleLuma(luma, width, height, 480);
    const w = small.width;
    const h = small.height;
    const d = small.data;

    const x0 = Math.max(2, Math.floor(w * 0.15));
    const x1 = Math.min(w - 2, Math.ceil(w * 0.85));
    const y0 = Math.max(2, Math.floor(h * 0.15));
    const y1 = Math.min(h - 2, Math.ceil(h * 0.85));

    let sum = 0;
    let sqSum = 0;
    let count = 0;

    for (let y = y0; y < y1; y += 2) {
        const row = y * w;
        for (let x = x0; x < x1; x += 2) {
            const center = d[row + x]!;
            const lap =
                d[row - w + x]! +
                d[row + w + x]! +
                d[row + x - 1]! +
                d[row + x + 1]! -
                4 * center;
            sum += lap;
            sqSum += lap * lap;
            count++;
        }
    }

    if (count === 0) {
        return { isSharp: false, sharpnessScore: 0 };
    }
    const mean = sum / count;
    const variance = Math.max(0, sqSum / count - mean * mean);
    return {
        isSharp: variance >= 22,
        sharpnessScore: Number(variance.toFixed(1)),
    };
}

interface CandidateBlob {
    cx: number;
    cy: number;
    area: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    fillRatio: number;
}

/**
 * Compute adaptive threshold binary dark mask (1 = dark ink, 0 = light paper) using integral image.
 */
function buildAdaptiveDarkMask(
    luma: Uint8Array,
    width: number,
    height: number,
    thresholdFactor = 0.76,
    maxDarkLuma = 195
): Uint8Array {
    const integral = new Float64Array((width + 1) * (height + 1));
    const iw = width + 1;
    for (let y = 0; y < height; y++) {
        let rowSum = 0;
        const srcRow = y * width;
        const dstRow = (y + 1) * iw;
        const prevRow = y * iw;
        for (let x = 0; x < width; x++) {
            rowSum += luma[srcRow + x]!;
            integral[dstRow + x + 1] = integral[prevRow + x + 1]! + rowSum;
        }
    }

    const mask = new Uint8Array(width * height);
    const radius = Math.max(10, Math.round(Math.min(width, height) * 0.048));

    for (let y = 0; y < height; y++) {
        const yMin = Math.max(0, y - radius);
        const yMax = Math.min(height - 1, y + radius);
        const r1 = yMin * iw;
        const r2 = (yMax + 1) * iw;
        const srcRow = y * width;

        for (let x = 0; x < width; x++) {
            const xMin = Math.max(0, x - radius);
            const xMax = Math.min(width - 1, x + radius);
            const count = (xMax - xMin + 1) * (yMax - yMin + 1);
            const sum =
                integral[r2 + xMax + 1]! -
                integral[r1 + xMax + 1]! -
                integral[r2 + xMin]! +
                integral[r1 + xMin]!;
            const pix = luma[srcRow + x]!;
            if (pix * count < sum * thresholdFactor && pix < maxDarkLuma) {
                mask[srcRow + x] = 1;
            }
        }
    }
    return mask;
}

/**
 * Extract dark connected components matching printed square fiducial proportions.
 */
function extractFiducialCandidates(
    mask: Uint8Array,
    width: number,
    height: number
): CandidateBlob[] {
    const total = width * height;
    const visited = new Uint8Array(total);
    const blobs: CandidateBlob[] = [];
    const stack = new Int32Array(Math.min(total, 65536));

    const minArea = Math.max(18, Math.round(total * 0.00014));
    const maxArea = Math.round(total * 0.014);

    for (let idx = 0; idx < total; idx++) {
        if (mask[idx] === 0 || visited[idx] === 1) continue;

        let sp = 0;
        stack[sp++] = idx;
        visited[idx] = 1;

        let count = 0;
        let sumX = 0;
        let sumY = 0;
        let minX = width;
        let maxX = 0;
        let minY = height;
        let maxY = 0;
        let overflowed = false;

        while (sp > 0) {
            const cur = stack[--sp]!;
            const cx = cur % width;
            const cy = (cur - cx) / width;

            count++;
            sumX += cx;
            sumY += cy;
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;

            // Check 4-connected neighbors
            const neighbors = [
                cx > 0 ? cur - 1 : -1,
                cx + 1 < width ? cur + 1 : -1,
                cy > 0 ? cur - width : -1,
                cy + 1 < height ? cur + width : -1,
            ];
            for (const n of neighbors) {
                if (n >= 0 && mask[n] === 1 && visited[n] === 0) {
                    visited[n] = 1;
                    if (sp < stack.length) {
                        stack[sp++] = n;
                    } else {
                        overflowed = true;
                    }
                }
            }
        }

        if (overflowed || count < minArea || count > maxArea) continue;

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const aspect = bw / Math.max(1, bh);
        const fillRatio = count / Math.max(1, bw * bh);

        // Filled square target keeps balanced aspect ratio & solid center even under perspective tilt
        if (aspect >= 0.45 && aspect <= 2.25 && fillRatio >= 0.48) {
            // Check surrounding halo: fiducial sits on white paper margin (contrast check vs enclosing box)
            blobs.push({
                cx: sumX / count,
                cy: sumY / count,
                area: count,
                minX,
                maxX,
                minY,
                maxY,
                fillRatio,
            });
        }
    }

    return blobs;
}

function refineCentroidHighRes(
    luma: Uint8Array,
    width: number,
    height: number,
    approxX: number,
    approxY: number,
    radiusPx: number
): Point2D {
    const r = Math.max(8, Math.min(48, Math.round(radiusPx * 1.4)));
    const x0 = Math.max(0, Math.floor(approxX - r));
    const x1 = Math.min(width - 1, Math.ceil(approxX + r));
    const y0 = Math.max(0, Math.floor(approxY - r));
    const y1 = Math.min(height - 1, Math.ceil(approxY + r));

    let minLuma = 255;
    let maxLuma = 0;
    for (let y = y0; y <= y1; y++) {
        const row = y * width;
        for (let x = x0; x <= x1; x++) {
            const v = luma[row + x]!;
            if (v < minLuma) minLuma = v;
            if (v > maxLuma) maxLuma = v;
        }
    }

    const cutoff = minLuma + (maxLuma - minLuma) * 0.42;
    let sumX = 0;
    let sumY = 0;
    let wSum = 0;
    for (let y = y0; y <= y1; y++) {
        const row = y * width;
        for (let x = x0; x <= x1; x++) {
            const v = luma[row + x]!;
            if (v <= cutoff) {
                const weight = cutoff - v + 1;
                sumX += x * weight;
                sumY += y * weight;
                wSum += weight;
            }
        }
    }

    if (wSum <= 0) return { x: approxX, y: approxY };
    return { x: sumX / wSum, y: sumY / wSum };
}

function fitLineTheilSen(pts: Point2D[], vertical = false): { m: number; c: number } | null {
    if (pts.length < 4) return null;
    const slopes: number[] = [];
    const stride = Math.max(1, Math.floor(pts.length / 18));
    for (let i = 0; i < pts.length; i += stride) {
        for (let j = i + stride; j < pts.length; j += stride) {
            const a = pts[i]!;
            const b = pts[j]!;
            if (vertical) {
                const dy = b.y - a.y;
                if (Math.abs(dy) >= 6) slopes.push((b.x - a.x) / dy);
            } else {
                const dx = b.x - a.x;
                if (Math.abs(dx) >= 6) slopes.push((b.y - a.y) / dx);
            }
        }
    }
    if (slopes.length === 0) return null;
    slopes.sort((a, b) => a - b);
    const m = slopes[Math.floor(slopes.length / 2)]!;
    const intercepts = pts.map((p) => (vertical ? p.x - m * p.y : p.y - m * p.x)).sort((a, b) => a - b);
    const c = intercepts[Math.floor(intercepts.length / 2)]!;
    return { m, c };
}

function intersectEdges(
    horiz: { m: number; c: number },
    vert: { m: number; c: number }
): Point2D | null {
    const denom = 1 - horiz.m * vert.m;
    if (Math.abs(denom) < 1e-4) return null;
    const x = (vert.m * horiz.c + vert.c) / denom;
    const y = horiz.m * x + horiz.c;
    return { x, y };
}

/**
 * Detect the 4 outer paper corners of the bright sheet against a darker desk/background
 * via radial paper-region flood and robust line fitting along the 4 edges.
 */
export function detectDocumentBoundary(
    luma: Uint8Array,
    width: number,
    height: number
): { corners: SheetCorners; confidence: number } | null {
    const small = downscaleLuma(luma, width, height, 360);
    const W = small.width;
    const H = small.height;
    const d = small.data;

    // Sample center paper brightness (median-like 70th percentile inside central 40%)
    const cx0 = Math.floor(W * 0.3);
    const cx1 = Math.ceil(W * 0.7);
    const cy0 = Math.floor(H * 0.3);
    const cy1 = Math.ceil(H * 0.7);
    const centerSamples: number[] = [];
    for (let y = cy0; y < cy1; y += 2) {
        const row = y * W;
        for (let x = cx0; x < cx1; x += 2) {
            centerSamples.push(d[row + x]!);
        }
    }
    if (centerSamples.length < 16) return null;
    centerSamples.sort((a, b) => a - b);
    const paperRef = centerSamples[Math.floor(centerSamples.length * 0.72)]!;

    // Edge border median (to measure paper-vs-desk contrast)
    const borderSamples: number[] = [];
    for (let x = 2; x < W - 2; x += 3) {
        borderSamples.push(d[2 * W + x]!, d[(H - 3) * W + x]!);
    }
    for (let y = 2; y < H - 2; y += 3) {
        borderSamples.push(d[y * W + 2]!, d[y * W + (W - 3)]!);
    }
    borderSamples.sort((a, b) => a - b);
    const borderLow = borderSamples[Math.floor(borderSamples.length * 0.25)]!;
    const contrastGap = paperRef - borderLow;
    if (contrastGap < 18) return null;

    const cutoff = borderLow + contrastGap * 0.45;
    const leftPts: Point2D[] = [];
    const rightPts: Point2D[] = [];
    const topPts: Point2D[] = [];
    const bottomPts: Point2D[] = [];

    // Scan horizontal spans from mid-band toward left & right paper borders
    for (let y = Math.floor(H * 0.14); y <= Math.floor(H * 0.86); y += Math.max(2, Math.floor(H / 90))) {
        const row = y * W;
        let lx = -1;
        for (let x = 1; x < Math.floor(W * 0.48); x++) {
            if (d[row + x]! >= cutoff && d[row + x + 1]! >= cutoff && d[row + x + 2]! >= cutoff) {
                lx = x;
                break;
            }
        }
        let rx = -1;
        for (let x = W - 2; x > Math.ceil(W * 0.52); x--) {
            if (d[row + x]! >= cutoff && d[row + x - 1]! >= cutoff && d[row + x - 2]! >= cutoff) {
                rx = x;
                break;
            }
        }
        if (lx >= 1 && lx < W * 0.45) leftPts.push({ x: lx, y });
        if (rx > W * 0.55 && rx <= W - 2) rightPts.push({ x: rx, y });
    }

    // Scan vertical spans from center toward top & bottom paper borders
    for (let x = Math.floor(W * 0.14); x <= Math.floor(W * 0.86); x += Math.max(2, Math.floor(W / 90))) {
        let ty = -1;
        for (let y = 1; y < Math.floor(H * 0.48); y++) {
            if (d[y * W + x]! >= cutoff && d[(y + 1) * W + x]! >= cutoff && d[(y + 2) * W + x]! >= cutoff) {
                ty = y;
                break;
            }
        }
        let by = -1;
        for (let y = H - 2; y > Math.ceil(H * 0.52); y--) {
            if (d[y * W + x]! >= cutoff && d[(y - 1) * W + x]! >= cutoff && d[(y - 2) * W + x]! >= cutoff) {
                by = y;
                break;
            }
        }
        if (ty >= 1 && ty < H * 0.45) topPts.push({ x, y: ty });
        if (by > H * 0.55 && by <= H - 2) bottomPts.push({ x, y: by });
    }

    const topEdge = fitLineTheilSen(topPts, false);
    const botEdge = fitLineTheilSen(bottomPts, false);
    const leftEdge = fitLineTheilSen(leftPts, true);
    const rightEdge = fitLineTheilSen(rightPts, true);
    if (!topEdge || !botEdge || !leftEdge || !rightEdge) return null;

    const pTL = intersectEdges(topEdge, leftEdge);
    const pTR = intersectEdges(topEdge, rightEdge);
    const pBR = intersectEdges(botEdge, rightEdge);
    const pBL = intersectEdges(botEdge, leftEdge);
    if (!pTL || !pTR || !pBR || !pBL) return null;

    const invScale = 1 / small.scale;
    const corners: SheetCorners = {
        topLeft: { x: pTL.x * invScale, y: pTL.y * invScale },
        topRight: { x: pTR.x * invScale, y: pTR.y * invScale },
        bottomRight: { x: pBR.x * invScale, y: pBR.y * invScale },
        bottomLeft: { x: pBL.x * invScale, y: pBL.y * invScale },
    };

    const marginX = width * 0.12;
    const marginY = height * 0.12;
    for (const p of [corners.topLeft, corners.topRight, corners.bottomRight, corners.bottomLeft]) {
        if (p.x < -marginX || p.x > width + marginX || p.y < -marginY || p.y > height + marginY) {
            return null;
        }
    }

    const pScore = perspectiveCorrectionService.calculatePerspectiveScore(corners);
    if (pScore < 0.62) return null;

    const topW = Math.hypot(corners.topRight.x - corners.topLeft.x, corners.topRight.y - corners.topLeft.y);
    const leftH = Math.hypot(corners.bottomLeft.x - corners.topLeft.x, corners.bottomLeft.y - corners.topLeft.y);
    const quadCoverage = (topW * leftH) / Math.max(1, width * height);
    if (quadCoverage < 0.2 || quadCoverage > 1.15) return null;

    return {
        corners,
        confidence: Number(Math.min(0.95, (pScore * 0.7 + Math.min(1, contrastGap / 60) * 0.3)).toFixed(3)),
    };
}

function projectFiducialsFromPaperQuad(paperCorners: SheetCorners): SheetCorners {
    const unitPts: [Point2D, Point2D, Point2D, Point2D] = [
        { x: 0, y: 0 },
        { x: A4_WIDTH_MM, y: 0 },
        { x: A4_WIDTH_MM, y: A4_HEIGHT_MM },
        { x: 0, y: A4_HEIGHT_MM },
    ];
    const dstPts: [Point2D, Point2D, Point2D, Point2D] = [
        paperCorners.topLeft,
        paperCorners.topRight,
        paperCorners.bottomRight,
        paperCorners.bottomLeft,
    ];
    const H = solvePlanarHomography(unitPts, dstPts);
    const mapPt = (pt: Point2D): Point2D => {
        const w = H[6]! * pt.x + H[7]! * pt.y + H[8]!;
        return {
            x: (H[0]! * pt.x + H[1]! * pt.y + H[2]!) / w,
            y: (H[3]! * pt.x + H[4]! * pt.y + H[5]!) / w,
        };
    };
    return {
        topLeft: mapPt(OMR_FIDUCIAL_CENTERS_MM.topLeft),
        topRight: mapPt(OMR_FIDUCIAL_CENTERS_MM.topRight),
        bottomRight: mapPt(OMR_FIDUCIAL_CENTERS_MM.bottomRight),
        bottomLeft: mapPt(OMR_FIDUCIAL_CENTERS_MM.bottomLeft),
    };
}

/**
 * Verify that each blob in a candidate 4-corner quad is a solid printed square
 * rather than a circular shaded bubble (whose oriented diagonal corners fall on white paper).
 */
function isBlobSolidOrientedSquare(
    blob: CandidateBlob,
    u: Point2D,
    v: Point2D,
    luma: Uint8Array,
    width: number,
    height: number,
    invScale: number
): boolean {
    const sideFull = Math.max(8, Math.sqrt(blob.area) * invScale);
    // Keep refinement radius tight (~0.67 * sideFull after 1.4x factor) so nearby page borders cannot pull the centroid
    const refined = refineCentroidHighRes(
        luma,
        width,
        height,
        blob.cx * invScale,
        blob.cy * invScale,
        sideFull * 0.48
    );
    const cxFull = refined.x;
    const cyFull = refined.y;

    const sampleClamped = (px: number, py: number): number => {
        const ix = Math.max(0, Math.min(width - 1, Math.round(px)));
        const iy = Math.max(0, Math.min(height - 1, Math.round(py)));
        return luma[iy * width + ix]!;
    };

    // Average 5 central points so a printed letter inside an empty mark cannot skew baseline
    const cOff = sideFull * 0.12;
    const centerLuma =
        (sampleClamped(cxFull, cyFull) +
            sampleClamped(cxFull + cOff, cyFull) +
            sampleClamped(cxFull - cOff, cyFull) +
            sampleClamped(cxFull, cyFull + cOff) +
            sampleClamped(cxFull, cyFull - cOff)) /
        5;

    // Sample 8-direction surrounding halo (~0.80 * side from center) and use 75th percentile
    // so an adjacent page frame or dark desk edge on 2 sides never lowers the local paper baseline
    const haloOff = sideFull * 0.8;
    const haloSamples = [
        sampleClamped(cxFull + (-u.x - v.x) * haloOff, cyFull + (-u.y - v.y) * haloOff),
        sampleClamped(cxFull + (u.x - v.x) * haloOff, cyFull + (u.y - v.y) * haloOff),
        sampleClamped(cxFull + (u.x + v.x) * haloOff, cyFull + (u.y + v.y) * haloOff),
        sampleClamped(cxFull + (-u.x + v.x) * haloOff, cyFull + (-u.y + v.y) * haloOff),
        sampleClamped(cxFull - u.x * haloOff * 1.1, cyFull - u.y * haloOff * 1.1),
        sampleClamped(cxFull + u.x * haloOff * 1.1, cyFull + u.y * haloOff * 1.1),
        sampleClamped(cxFull - v.x * haloOff * 1.1, cyFull - v.y * haloOff * 1.1),
        sampleClamped(cxFull + v.x * haloOff * 1.1, cyFull + v.y * haloOff * 1.1),
    ].sort((a, b) => a - b);
    const haloLuma = haloSamples[6]!;
    const contrast = haloLuma - centerLuma;
    if (contrast < 20) return false;

    const cutoff = centerLuma + contrast * 0.56;
    // Diagonal corners at ±0.415*side stay strictly inside [-0.5s,+0.5s] of a printed square
    // while landing strictly OUTSIDE (sqrt(2)*0.415*sqrt(pi) = 1.04*r > r) any equal-area circular bubble
    const diagOff = sideFull * 0.415;
    const diagCorners = [
        sampleClamped(cxFull + (-u.x - v.x) * diagOff, cyFull + (-u.y - v.y) * diagOff),
        sampleClamped(cxFull + (u.x - v.x) * diagOff, cyFull + (u.y - v.y) * diagOff),
        sampleClamped(cxFull + (u.x + v.x) * diagOff, cyFull + (u.y + v.y) * diagOff),
        sampleClamped(cxFull + (-u.x + v.x) * diagOff, cyFull + (-u.y + v.y) * diagOff),
    ];

    let darkCorners = 0;
    for (const val of diagCorners) {
        if (val <= cutoff) darkCorners++;
    }
    if (darkCorners >= 3) return true;
    // On low-res captures (e.g. 460px wide) where a 6mm fiducial is only ~11-15px across,
    // JPEG quantization can soften 1-2 corners; a solid square still keeps fillRatio >= 0.86
    // (an inscribed circle cannot exceed pi/4 = 0.785).
    return sideFull <= 16 && blob.fillRatio >= 0.86 && darkCorners >= 2;
}

function pickBestQuadFromBlobs(
    blobs: CandidateBlob[],
    W: number,
    H: number,
    luma: Uint8Array,
    fullWidth: number,
    fullHeight: number,
    invScale: number
): [CandidateBlob, CandidateBlob, CandidateBlob, CandidateBlob] | null {
    if (blobs.length < 4) return null;
    const pickCornerPool = (
        tx: number,
        ty: number,
        qxMin: number,
        qxMax: number,
        qyMin: number,
        qyMax: number
    ) => {
        const inQuad = blobs.filter(
            (b) => b.cx >= qxMin && b.cx <= qxMax && b.cy >= qyMin && b.cy <= qyMax
        );
        const byNearest = [...inQuad]
            .sort((a, b) => Math.hypot(a.cx - tx, a.cy - ty) - Math.hypot(b.cx - tx, b.cy - ty))
            .slice(0, 8);
        // Also keep compact high-fill squares in case desk clutter sits closer to the raw image corner
        const bySolidSquare = [...inQuad]
            .filter((b) => b.fillRatio >= 0.72)
            .sort(
                (a, b) =>
                    Math.hypot(a.cx - tx, a.cy - ty) -
                    a.fillRatio * 65 -
                    (Math.hypot(b.cx - tx, b.cy - ty) - b.fillRatio * 65)
            )
            .slice(0, 6);
        const merged: CandidateBlob[] = [];
        const seen = new Set<CandidateBlob>();
        for (const item of [...byNearest, ...bySolidSquare]) {
            if (!seen.has(item)) {
                seen.add(item);
                merged.push(item);
            }
            if (merged.length >= 12) break;
        }
        return merged;
    };

    const tlPool = pickCornerPool(0, 0, 0, W * 0.55, 0, H * 0.55);
    const trPool = pickCornerPool(W, 0, W * 0.45, W, 0, H * 0.55);
    const blPool = pickCornerPool(0, H, 0, W * 0.55, H * 0.45, H);
    const brPool = pickCornerPool(W, H, W * 0.45, W, H * 0.45, H);

    if (!tlPool.length || !trPool.length || !blPool.length || !brPool.length) {
        return null;
    }

    const A4_FIDUCIAL_RATIO = 186 / 273; // ~0.681

    let bestScore = -1;
    let bestQuad: [CandidateBlob, CandidateBlob, CandidateBlob, CandidateBlob] | null = null;

    for (const tl of tlPool) {
        for (const tr of trPool) {
            if (tr === tl || tr.cx <= tl.cx + W * 0.22) continue;
            for (const bl of blPool) {
                if (bl === tl || bl === tr || bl.cy <= tl.cy + H * 0.22) continue;
                for (const br of brPool) {
                    if (
                        br === tl ||
                        br === tr ||
                        br === bl ||
                        br.cx <= bl.cx + W * 0.22 ||
                        br.cy <= tr.cy + H * 0.22
                    ) {
                        continue;
                    }

                    const areas = [tl.area, tr.area, bl.area, br.area];
                    const minArea = Math.min(...areas);
                    const maxArea = Math.max(...areas);
                    const overallAreaRatio = minArea / Math.max(1, maxArea);
                    // Allow strong perspective tilt (top fiducials smaller than bottom) while rejecting stray specks
                    if (overallAreaRatio < 0.24) continue;

                    const topPairAreaRatio =
                        Math.min(tl.area, tr.area) / Math.max(1, tl.area, tr.area);
                    const botPairAreaRatio =
                        Math.min(bl.area, br.area) / Math.max(1, bl.area, br.area);
                    const leftPairAreaRatio =
                        Math.min(tl.area, bl.area) / Math.max(1, tl.area, bl.area);
                    const rightPairAreaRatio =
                        Math.min(tr.area, br.area) / Math.max(1, tr.area, br.area);
                    // At least one opposite-edge axis (top/bottom or left/right) must have well-matched pair areas
                    // (under pitch tilt TL~TR and BL~BR stay >=0.80, whereas replacing 1 missing corner with a bubble drops both axes)
                    const pairConsistency = Math.max(
                        Math.min(topPairAreaRatio, botPairAreaRatio),
                        Math.min(leftPairAreaRatio, rightPairAreaRatio)
                    );
                    if (pairConsistency < 0.68) continue;

                    // Printed fiducial squares stay solidly filled even under 15-20 deg rotation
                    const fills = [tl.fillRatio, tr.fillRatio, bl.fillRatio, br.fillRatio];
                    const minFill = Math.min(...fills);
                    const maxFill = Math.max(...fills);
                    if (minFill < 0.56 || minFill < maxFill * 0.68) {
                        continue;
                    }

                    const quadArea =
                        0.5 *
                        Math.abs(
                            tl.cx * tr.cy -
                            tr.cx * tl.cy +
                            tr.cx * br.cy -
                            br.cx * tr.cy +
                            br.cx * bl.cy -
                            bl.cx * br.cy +
                            bl.cx * tl.cy -
                            tl.cx * bl.cy
                        );
                    const coverage = quadArea / (W * H);
                    if (coverage < 0.12) continue;

                    const topW = Math.hypot(tr.cx - tl.cx, tr.cy - tl.cy);
                    const botW = Math.hypot(br.cx - bl.cx, br.cy - bl.cy);
                    const leftH = Math.hypot(bl.cx - tl.cx, bl.cy - tl.cy);
                    const rightH = Math.hypot(br.cx - tr.cx, br.cy - tr.cy);
                    const avgW = (topW + botW) / 2;
                    const avgH = (leftH + rightH) / 2;
                    const parallelScore =
                        0.5 *
                        (Math.min(topW, botW) / Math.max(1, topW, botW) +
                            Math.min(leftH, rightH) / Math.max(1, leftH, rightH));
                    if (parallelScore < 0.62) continue;

                    // Projective area consistency: foreshortened top edge naturally shrinks top fiducial area by ~(topW/botW)^2.2
                    const expectedTbRatio = Math.pow(topW / Math.max(1, botW), 2.2);
                    const actualTbRatio =
                        ((tl.area + tr.area) * 0.5) / Math.max(1, (bl.area + br.area) * 0.5);
                    const projTbConsistency =
                        Math.min(actualTbRatio, expectedTbRatio) /
                        Math.max(1e-4, actualTbRatio, expectedTbRatio);

                    const expectedLrRatio = Math.pow(leftH / Math.max(1, rightH), 2.2);
                    const actualLrRatio =
                        ((tl.area + bl.area) * 0.5) / Math.max(1, (tr.area + br.area) * 0.5);
                    const projLrConsistency =
                        Math.min(actualLrRatio, expectedLrRatio) /
                        Math.max(1e-4, actualLrRatio, expectedLrRatio);

                    if (projTbConsistency < 0.36 || projLrConsistency < 0.36) continue;
                    const areaConsistency =
                        0.5 * pairConsistency + 0.5 * Math.min(projTbConsistency, projLrConsistency);

                    const diag1 = Math.hypot(br.cx - tl.cx, br.cy - tl.cy);
                    const diag2 = Math.hypot(bl.cx - tr.cx, bl.cy - tr.cy);
                    const diagScore = Math.min(diag1, diag2) / Math.max(1, diag1, diag2);

                    const aspect = avgW / Math.max(1, avgH);
                    const portraitFit = 1 - Math.min(1, Math.abs(aspect - A4_FIDUCIAL_RATIO) / 0.58);
                    const landscapeFit = 1 - Math.min(1, Math.abs(aspect - 1 / A4_FIDUCIAL_RATIO) / 0.58);
                    const aspectFit = Math.max(portraitFit, landscapeFit);
                    if (aspectFit < 0.22) continue;

                    // Reject quads where any selected corner is circular (such as a large shaded bubble),
                    // using each corner's own local sheet edge directions so perspective shear never skews BR/TR diagonals
                    const uTop = { x: (tr.cx - tl.cx) / Math.max(1, topW), y: (tr.cy - tl.cy) / Math.max(1, topW) };
                    const uBot = { x: (br.cx - bl.cx) / Math.max(1, botW), y: (br.cy - bl.cy) / Math.max(1, botW) };
                    const vLeft = { x: (bl.cx - tl.cx) / Math.max(1, leftH), y: (bl.cy - tl.cy) / Math.max(1, leftH) };
                    const vRight = { x: (br.cx - tr.cx) / Math.max(1, rightH), y: (br.cy - tr.cy) / Math.max(1, rightH) };
                    if (
                        !isBlobSolidOrientedSquare(tl, uTop, vLeft, luma, fullWidth, fullHeight, invScale) ||
                        !isBlobSolidOrientedSquare(tr, uTop, vRight, luma, fullWidth, fullHeight, invScale) ||
                        !isBlobSolidOrientedSquare(br, uBot, vRight, luma, fullWidth, fullHeight, invScale) ||
                        !isBlobSolidOrientedSquare(bl, uBot, vLeft, luma, fullWidth, fullHeight, invScale)
                    ) {
                        continue;
                    }

                    const fillMean =
                        (tl.fillRatio + tr.fillRatio + bl.fillRatio + br.fillRatio) / 4;

                    const totalScore =
                        coverage * 2.3 +
                        areaConsistency * 1.45 +
                        parallelScore * 1.35 +
                        diagScore * 1.0 +
                        aspectFit * 1.35 +
                        fillMean * 0.75;

                    if (totalScore > bestScore) {
                        bestScore = totalScore;
                        bestQuad = [tl, tr, br, bl];
                    }
                }
            }
        }
    }

    return bestQuad;
}

/**
 * Detect the 4 corner A4 fiducial registration squares (10,10), (200,10), (10,287), (200,287 mm),
 * falling back to softer adaptive threshold & paper boundary corner estimation if 1 corner is shaded/occluded.
 */
export function detectSheetFiducials(
    luma: Uint8Array,
    width: number,
    height: number
): FiducialDetectionResult {
    const small = downscaleLuma(luma, width, height, 600);
    const W = small.width;
    const H = small.height;
    const invScale = 1 / small.scale;

    let blobs = extractFiducialCandidates(buildAdaptiveDarkMask(small.data, W, H, 0.76, 195), W, H);
    let bestQuad = pickBestQuadFromBlobs(blobs, W, H, luma, width, height, invScale);

    // Retry with softer adaptive contrast if strong shadows/washout softened 1 square
    if (!bestQuad) {
        const softBlobs = extractFiducialCandidates(
            buildAdaptiveDarkMask(small.data, W, H, 0.85, 212),
            W,
            H
        );
        if (softBlobs.length > blobs.length) blobs = softBlobs;
        bestQuad = pickBestQuadFromBlobs(blobs, W, H, luma, width, height, invScale);
    }

    if (bestQuad) {
        const estRadius =
            Math.max(...bestQuad.map((b) => Math.max(b.maxX - b.minX, b.maxY - b.minY))) *
            invScale *
            0.52;

        const refined: SheetCorners = {
            topLeft: refineCentroidHighRes(luma, width, height, bestQuad[0].cx * invScale, bestQuad[0].cy * invScale, estRadius),
            topRight: refineCentroidHighRes(luma, width, height, bestQuad[1].cx * invScale, bestQuad[1].cy * invScale, estRadius),
            bottomRight: refineCentroidHighRes(luma, width, height, bestQuad[2].cx * invScale, bestQuad[2].cy * invScale, estRadius),
            bottomLeft: refineCentroidHighRes(luma, width, height, bestQuad[3].cx * invScale, bestQuad[3].cy * invScale, estRadius),
        };
        const perspectiveScore = perspectiveCorrectionService.calculatePerspectiveScore(refined);
        const fillMean = bestQuad.reduce((acc, b) => acc + b.fillRatio, 0) / 4;
        const confidence = Math.max(0.55, Math.min(0.99, perspectiveScore * 0.72 + fillMean * 0.28));

        return {
            corners: refined,
            perspectiveScore,
            confidence: Number(confidence.toFixed(3)),
            detectionMethod: "fiducials",
        };
    }

    // Fallback: locate bright A4 sheet boundary against desk, project fiducials, and snap any matched corners
    const boundary = detectDocumentBoundary(luma, width, height);
    if (!boundary) {
        return { corners: null, perspectiveScore: 0, confidence: 0 };
    }

    const projected = projectFiducialsFromPaperQuad(boundary.corners);
    const searchRadiusFull = Math.max(width, height) * 0.055;
    const estFidRadius = Math.max(width, height) * 0.015;

    const snapOrKeep = (proj: Point2D): { pt: Point2D; matched: boolean } => {
        let nearest: CandidateBlob | null = null;
        let minD = searchRadiusFull;
        for (const b of blobs) {
            const dist = Math.hypot(b.cx * invScale - proj.x, b.cy * invScale - proj.y);
            if (dist < minD) {
                minD = dist;
                nearest = b;
            }
        }
        if (nearest) {
            const r = Math.max(nearest.maxX - nearest.minX, nearest.maxY - nearest.minY) * invScale * 0.65;
            return {
                pt: refineCentroidHighRes(luma, width, height, nearest.cx * invScale, nearest.cy * invScale, r),
                matched: true,
            };
        }
        return { pt: proj, matched: false };
    };

    const sTL = snapOrKeep(projected.topLeft);
    const sTR = snapOrKeep(projected.topRight);
    const sBR = snapOrKeep(projected.bottomRight);
    const sBL = snapOrKeep(projected.bottomLeft);
    const matchedCount =
        (sTL.matched ? 1 : 0) +
        (sTR.matched ? 1 : 0) +
        (sBR.matched ? 1 : 0) +
        (sBL.matched ? 1 : 0);

    // Require either >=2 real fiducial locks or high boundary confidence
    if (matchedCount < 2 && boundary.confidence < 0.72) {
        return { corners: null, perspectiveScore: 0, confidence: 0 };
    }

    const finalCorners: SheetCorners = {
        topLeft: sTL.pt,
        topRight: sTR.pt,
        bottomRight: sBR.pt,
        bottomLeft: sBL.pt,
    };
    const pScore = perspectiveCorrectionService.calculatePerspectiveScore(finalCorners);
    const finalConf = Math.max(
        0.5,
        Math.min(0.95, boundary.confidence * 0.55 + (matchedCount / 4) * 0.45)
    );

    if (estFidRadius <= 0 || pScore < 0.62) {
        return { corners: null, perspectiveScore: 0, confidence: 0 };
    }

    return {
        corners: finalCorners,
        perspectiveScore: pScore,
        confidence: Number(finalConf.toFixed(3)),
        detectionMethod: "boundary_assisted",
    };
}

/**
 * Point-in-convex-quad test (accepts both CW and CCW winding via consistent cross-product signs).
 */
function isPointInsideQuad(pt: Point2D, quad: [Point2D, Point2D, Point2D, Point2D]): boolean {
    let pos = 0;
    let neg = 0;
    for (let i = 0; i < 4; i++) {
        const a = quad[i]!;
        const b = quad[(i + 1) % 4]!;
        const cross = (b.x - a.x) * (pt.y - a.y) - (b.y - a.y) * (pt.x - a.x);
        if (cross > 0) pos++;
        else if (cross < 0) neg++;
    }
    return pos === 0 || neg === 0;
}

/**
 * Verify whether a single source point already sits inside a compact dark fiducial square
 * surrounded by bright white paper (distinguishing fiducial-centered manual crops from paper-edge crops).
 */
function checkPointOnFiducialSquare(
    luma: Uint8Array,
    width: number,
    height: number,
    pt: Point2D,
    estSidePx: number
): Point2D | null {
    const rSearch = Math.max(8, Math.min(40, Math.round(estSidePx * 0.72)));
    const refined = refineCentroidHighRes(luma, width, height, pt.x, pt.y, rSearch);
    if (Math.hypot(refined.x - pt.x, refined.y - pt.y) > estSidePx * 1.1) {
        return null;
    }

    const sample = (px: number, py: number) => {
        const ix = Math.max(0, Math.min(width - 1, Math.round(px)));
        const iy = Math.max(0, Math.min(height - 1, Math.round(py)));
        return luma[iy * width + ix]!;
    };

    const cOff = Math.max(1, estSidePx * 0.14);
    const centerMean =
        (sample(refined.x, refined.y) +
            sample(refined.x + cOff, refined.y) +
            sample(refined.x - cOff, refined.y) +
            sample(refined.x, refined.y + cOff) +
            sample(refined.x, refined.y - cOff)) /
        5;

    const haloOff = Math.max(5, estSidePx * 0.95);
    const halo = [
        sample(refined.x - haloOff, refined.y),
        sample(refined.x + haloOff, refined.y),
        sample(refined.x, refined.y - haloOff),
        sample(refined.x, refined.y + haloOff),
        sample(refined.x - haloOff * 0.78, refined.y - haloOff * 0.78),
        sample(refined.x + haloOff * 0.78, refined.y - haloOff * 0.78),
        sample(refined.x + haloOff * 0.78, refined.y + haloOff * 0.78),
        sample(refined.x - haloOff * 0.78, refined.y + haloOff * 0.78),
    ].sort((a, b) => a - b);

    const haloHigh = halo[6]!;
    const haloMed = halo[4]!;
    // True fiducial square: dark center surrounded by bright white paper on at least 5 of 8 directions
    if (centerMean < 145 && haloHigh - centerMean >= 42 && haloMed - centerMean >= 28) {
        return refined;
    }
    return null;
}

/**
 * Smart fiducial auto-lock inside a CamScanner-style manual crop:
 * Users naturally drag the 4 green handles to EITHER the outer A4 paper edges (CamScanner style)
 * OR directly onto the 4 black corner alignment boxes. This function handles BOTH seamlessly:
 * 1) If all 4 manual handles already sit directly on solid black fiducial squares, sub-pixel refine them.
 * 2) Otherwise, mask everything outside a 9%-padded user quad to clean white paper (245) at native
 *    resolution (eliminating desk clutter with zero resampling blur) and run direct fiducial detection.
 * 3) If 1 corner is occluded/torn, project A4 fiducials from the paper quad and snap visible corners.
 */
export function refineFiducialsFromManualCrop(
    luma: Uint8Array,
    width: number,
    height: number,
    manualCorners: SheetCorners
): { corners: SheetCorners; snappedToFiducials: boolean } {
    const topW = Math.hypot(
        manualCorners.topRight.x - manualCorners.topLeft.x,
        manualCorners.topRight.y - manualCorners.topLeft.y
    );
    const botW = Math.hypot(
        manualCorners.bottomRight.x - manualCorners.bottomLeft.x,
        manualCorners.bottomRight.y - manualCorners.bottomLeft.y
    );
    const leftH = Math.hypot(
        manualCorners.bottomLeft.x - manualCorners.topLeft.x,
        manualCorners.bottomLeft.y - manualCorners.topLeft.y
    );
    const rightH = Math.hypot(
        manualCorners.bottomRight.x - manualCorners.topRight.x,
        manualCorners.bottomRight.y - manualCorners.topRight.y
    );
    const avgW = (topW + botW) / 2;
    const avgH = (leftH + rightH) / 2;
    if (avgW < 80 || avgH < 80) {
        return { corners: manualCorners, snappedToFiducials: false };
    }

    const estSidePx = Math.max(6, (avgW / 186) * 6.5);

    // Case 1: User already placed handles directly on all 4 black corner squares
    const directTL = checkPointOnFiducialSquare(luma, width, height, manualCorners.topLeft, estSidePx);
    const directTR = checkPointOnFiducialSquare(luma, width, height, manualCorners.topRight, estSidePx);
    const directBR = checkPointOnFiducialSquare(luma, width, height, manualCorners.bottomRight, estSidePx);
    const directBL = checkPointOnFiducialSquare(luma, width, height, manualCorners.bottomLeft, estSidePx);
    if (directTL && directTR && directBR && directBL) {
        return {
            corners: {
                topLeft: directTL,
                topRight: directTR,
                bottomRight: directBR,
                bottomLeft: directBL,
            },
            snappedToFiducials: true,
        };
    }

    // Case 2: Native-resolution clutter-free search inside user's padded quad (zero resampling blur!)
    const cx =
        (manualCorners.topLeft.x +
            manualCorners.topRight.x +
            manualCorners.bottomRight.x +
            manualCorners.bottomLeft.x) /
        4;
    const cy =
        (manualCorners.topLeft.y +
            manualCorners.topRight.y +
            manualCorners.bottomRight.y +
            manualCorners.bottomLeft.y) /
        4;
    const expand = (pt: Point2D, factor: number): Point2D => ({
        x: Math.max(0, Math.min(width - 1, cx + (pt.x - cx) * factor)),
        y: Math.max(0, Math.min(height - 1, cy + (pt.y - cy) * factor)),
    });
    const padQuad: [Point2D, Point2D, Point2D, Point2D] = [
        expand(manualCorners.topLeft, 1.09),
        expand(manualCorners.topRight, 1.09),
        expand(manualCorners.bottomRight, 1.09),
        expand(manualCorners.bottomLeft, 1.09),
    ];

    const roiX0 = Math.max(0, Math.floor(Math.min(...padQuad.map((p) => p.x))));
    const roiY0 = Math.max(0, Math.floor(Math.min(...padQuad.map((p) => p.y))));
    const roiX1 = Math.min(width - 1, Math.ceil(Math.max(...padQuad.map((p) => p.x))));
    const roiY1 = Math.min(height - 1, Math.ceil(Math.max(...padQuad.map((p) => p.y))));
    const roiW = roiX1 - roiX0 + 1;
    const roiH = roiY1 - roiY0 + 1;

    if (roiW >= 80 && roiH >= 80) {
        const maskedRoi = new Uint8Array(roiW * roiH);
        maskedRoi.fill(245);
        const relQuad: [Point2D, Point2D, Point2D, Point2D] = [
            { x: padQuad[0].x - roiX0, y: padQuad[0].y - roiY0 },
            { x: padQuad[1].x - roiX0, y: padQuad[1].y - roiY0 },
            { x: padQuad[2].x - roiX0, y: padQuad[2].y - roiY0 },
            { x: padQuad[3].x - roiX0, y: padQuad[3].y - roiY0 },
        ];
        for (let y = 0; y < roiH; y++) {
            const srcRow = (roiY0 + y) * width + roiX0;
            const dstRow = y * roiW;
            for (let x = 0; x < roiW; x++) {
                if (isPointInsideQuad({ x, y }, relQuad)) {
                    maskedRoi[dstRow + x] = luma[srcRow + x]!;
                }
            }
        }

        const roiDetect = detectSheetFiducials(maskedRoi, roiW, roiH);
        if (roiDetect.corners && roiDetect.detectionMethod === "fiducials") {
            const rc = roiDetect.corners;
            const mapped: SheetCorners = {
                topLeft: { x: rc.topLeft.x + roiX0, y: rc.topLeft.y + roiY0 },
                topRight: { x: rc.topRight.x + roiX0, y: rc.topRight.y + roiY0 },
                bottomRight: { x: rc.bottomRight.x + roiX0, y: rc.bottomRight.y + roiY0 },
                bottomLeft: { x: rc.bottomLeft.x + roiX0, y: rc.bottomLeft.y + roiY0 },
            };
            const detW =
                (Math.hypot(mapped.topRight.x - mapped.topLeft.x, mapped.topRight.y - mapped.topLeft.y) +
                    Math.hypot(
                        mapped.bottomRight.x - mapped.bottomLeft.x,
                        mapped.bottomRight.y - mapped.bottomLeft.y
                    )) /
                2;
            const detH =
                (Math.hypot(mapped.bottomLeft.x - mapped.topLeft.x, mapped.bottomLeft.y - mapped.topLeft.y) +
                    Math.hypot(
                        mapped.bottomRight.x - mapped.topRight.x,
                        mapped.bottomRight.y - mapped.topRight.y
                    )) /
                2;
            if (
                detW >= avgW * 0.62 &&
                detH >= avgH * 0.62 &&
                perspectiveCorrectionService.calculatePerspectiveScore(mapped) >= 0.58
            ) {
                return { corners: mapped, snappedToFiducials: true };
            }
        }
    }

    // Case 3: Paper-edge projection fallback (when user dragged handles to paper corners and 1 fiducial was occluded/faint)
    const projected = projectFiducialsFromPaperQuad(manualCorners);
    const pTL = checkPointOnFiducialSquare(luma, width, height, projected.topLeft, estSidePx * 1.35);
    const pTR = checkPointOnFiducialSquare(luma, width, height, projected.topRight, estSidePx * 1.35);
    const pBR = checkPointOnFiducialSquare(luma, width, height, projected.bottomRight, estSidePx * 1.35);
    const pBL = checkPointOnFiducialSquare(luma, width, height, projected.bottomLeft, estSidePx * 1.35);
    const projHits = (pTL ? 1 : 0) + (pTR ? 1 : 0) + (pBR ? 1 : 0) + (pBL ? 1 : 0);
    const directHits =
        (directTL ? 1 : 0) + (directTR ? 1 : 0) + (directBR ? 1 : 0) + (directBL ? 1 : 0);

    if (projHits >= 2 && projHits > directHits) {
        return {
            corners: {
                topLeft: pTL ?? projected.topLeft,
                topRight: pTR ?? projected.topRight,
                bottomRight: pBR ?? projected.bottomRight,
                bottomLeft: pBL ?? projected.bottomLeft,
            },
            snappedToFiducials: true,
        };
    }

    return { corners: manualCorners, snappedToFiducials: false };
}

/**
 * Solve 8-DOF planar homography H mapping `dst` -> `src` points using Gaussian elimination.
 */
function solvePlanarHomography(
    dstPts: [Point2D, Point2D, Point2D, Point2D],
    srcPts: [Point2D, Point2D, Point2D, Point2D]
): Float64Array {
    // Build 8x9 augmented linear system A * h = b
    const A: number[][] = [];
    for (let i = 0; i < 4; i++) {
        const x = dstPts[i]!.x;
        const y = dstPts[i]!.y;
        const u = srcPts[i]!.x;
        const v = srcPts[i]!.y;
        A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
        A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }

    // Gaussian elimination with partial pivoting
    const n = 8;
    for (let col = 0; col < n; col++) {
        let pivotRow = col;
        let maxAbs = Math.abs(A[col]![col]!);
        for (let row = col + 1; row < n; row++) {
            const val = Math.abs(A[row]![col]!);
            if (val > maxAbs) {
                maxAbs = val;
                pivotRow = row;
            }
        }
        if (pivotRow !== col) {
            const tmp = A[col]!;
            A[col] = A[pivotRow]!;
            A[pivotRow] = tmp;
        }
        const pivot = A[col]![col]!;
        if (Math.abs(pivot) < 1e-12) continue;

        for (let k = col; k <= n; k++) {
            A[col]![k]! /= pivot;
        }
        for (let row = 0; row < n; row++) {
            if (row === col) continue;
            const factor = A[row]![col]!;
            if (Math.abs(factor) < 1e-12) continue;
            for (let k = col; k <= n; k++) {
                A[row]![k]! -= factor * A[col]![k]!;
            }
        }
    }

    const h = new Float64Array(9);
    for (let i = 0; i < 8; i++) h[i] = A[i]![8]!;
    h[8] = 1;
    return h;
}

/**
 * Warp captured RGBA frame onto the canonical 1260x1782 (6 px/mm) A4 buffer using bilinear interpolation.
 */
export function warpSheetToCanonicalA4(
    srcRgba: Uint8ClampedArray,
    srcWidth: number,
    srcHeight: number,
    detectedCorners: SheetCorners
): Uint8ClampedArray {
    const pxMm = OMR_CANONICAL_PX_PER_MM;
    const dstW = OMR_CANONICAL_WIDTH_PX;
    const dstH = OMR_CANONICAL_HEIGHT_PX;

    const dstCorners: [Point2D, Point2D, Point2D, Point2D] = [
        { x: OMR_FIDUCIAL_CENTERS_MM.topLeft.x * pxMm, y: OMR_FIDUCIAL_CENTERS_MM.topLeft.y * pxMm },
        { x: OMR_FIDUCIAL_CENTERS_MM.topRight.x * pxMm, y: OMR_FIDUCIAL_CENTERS_MM.topRight.y * pxMm },
        {
            x: OMR_FIDUCIAL_CENTERS_MM.bottomRight.x * pxMm,
            y: OMR_FIDUCIAL_CENTERS_MM.bottomRight.y * pxMm,
        },
        {
            x: OMR_FIDUCIAL_CENTERS_MM.bottomLeft.x * pxMm,
            y: OMR_FIDUCIAL_CENTERS_MM.bottomLeft.y * pxMm,
        },
    ];

    const srcCorners: [Point2D, Point2D, Point2D, Point2D] = [
        detectedCorners.topLeft,
        detectedCorners.topRight,
        detectedCorners.bottomRight,
        detectedCorners.bottomLeft,
    ];

    const H = solvePlanarHomography(dstCorners, srcCorners);
    const out = new Uint8ClampedArray(dstW * dstH * 4);
    out.fill(255); // White margin outside bounds

    const maxSrcX = srcWidth - 1.001;
    const maxSrcY = srcHeight - 1.001;

    for (let y = 0; y < dstH; y++) {
        const h1y = H[1]! * y + H[2]!;
        const h4y = H[4]! * y + H[5]!;
        const h7y = H[7]! * y + H[8]!;
        let outIdx = y * dstW * 4;

        for (let x = 0; x < dstW; x++) {
            const w = H[6]! * x + h7y;
            const sx = (H[0]! * x + h1y) / w;
            const sy = (H[3]! * x + h4y) / w;

            if (sx >= 0 && sx < maxSrcX && sy >= 0 && sy < maxSrcY) {
                const x0 = sx | 0;
                const y0 = sy | 0;
                const fx = sx - x0;
                const fy = sy - y0;
                const w00 = (1 - fx) * (1 - fy);
                const w10 = fx * (1 - fy);
                const w01 = (1 - fx) * fy;
                const w11 = fx * fy;

                const p00 = (y0 * srcWidth + x0) * 4;
                const p10 = p00 + 4;
                const p01 = p00 + srcWidth * 4;
                const p11 = p01 + 4;

                out[outIdx] =
                    (srcRgba[p00]! * w00 +
                        srcRgba[p10]! * w10 +
                        srcRgba[p01]! * w01 +
                        srcRgba[p11]! * w11) |
                    0;
                out[outIdx + 1] =
                    (srcRgba[p00 + 1]! * w00 +
                        srcRgba[p10 + 1]! * w10 +
                        srcRgba[p01 + 1]! * w01 +
                        srcRgba[p11 + 1]! * w11) |
                    0;
                out[outIdx + 2] =
                    (srcRgba[p00 + 2]! * w00 +
                        srcRgba[p10 + 2]! * w10 +
                        srcRgba[p01 + 2]! * w01 +
                        srcRgba[p11 + 2]! * w11) |
                    0;
                out[outIdx + 3] = 255;
            }
            outIdx += 4;
        }
    }

    return out;
}

function smooth1DCurveBinomial(arr: Float32Array, passes = 2): Float32Array {
    let cur = new Float32Array(arr);
    const n = cur.length;
    if (n < 3) return cur;
    for (let p = 0; p < passes; p++) {
        const next = new Float32Array(n);
        next[0] = cur[0]! * 0.75 + cur[1]! * 0.25;
        next[n - 1] = cur[n - 1]! * 0.75 + cur[n - 2]! * 0.25;
        for (let i = 1; i < n - 1; i++) {
            const vm2 = i >= 2 ? cur[i - 2]! : cur[0]!;
            const vm1 = cur[i - 1]!;
            const v0 = cur[i]!;
            const vp1 = cur[i + 1]!;
            const vp2 = i + 2 < n ? cur[i + 2]! : cur[n - 1]!;
            next[i] = (vm2 + 4 * vm1 + 6 * v0 + 4 * vp1 + vp2) / 16;
        }
        cur = next;
    }
    return cur;
}

/**
 * Trace a curved outer sheet border line (6mm from A4 edge on every GenAlpha OMR sheet)
 * via 1D Viterbi dynamic programming, returning the pure non-planar bend residual relative
 * to the straight chord connecting the line's two endpoints.
 */
function traceCurvedBorderLine(
    luma: Uint8Array,
    width: number,
    height: number,
    opts: {
        axis: "vertical" | "horizontal";
        nominalPos: number;
        inwardSign: 1 | -1;
        spanStart: number;
        spanEnd: number;
        numBands?: number;
        maxShift?: number;
    }
): { coords: Float32Array; curve: Float32Array; hitRatio: number } | null {
    const {
        axis,
        nominalPos,
        inwardSign,
        spanStart,
        spanEnd,
        numBands = 28,
        maxShift = 34,
    } = opts;
    const states = maxShift * 2 + 1;
    const perpLimit = axis === "vertical" ? width : height;
    const bandLen = (spanEnd - spanStart) / numBands;
    const coords = new Float32Array(numBands);

    const rawContrast = new Float32Array(numBands * states);
    const unary = new Float32Array(numBands * states);

    for (let k = 0; k < numBands; k++) {
        const s0 = Math.round(spanStart + k * bandLen);
        const s1 = Math.round(spanStart + (k + 1) * bandLen);
        coords[k] = (s0 + s1) * 0.5;
        const stepS = Math.max(2, Math.floor((s1 - s0) / 14));
        const isEnd = k <= 1 || k >= numBands - 2;

        for (let si = 0; si < states; si++) {
            const d = si - maxShift;
            const pos = nominalPos + d;
            const idx = k * states + si;
            if (pos < 3 || pos > perpLimit - 4) {
                rawContrast[idx] = 0;
                unary[idx] = -1e5;
                continue;
            }

            let lineSum = 0;
            let inPaperSum = 0;
            let outPaperSum = 0;
            let samples = 0;

            const inP1 = Math.max(0, Math.min(perpLimit - 1, pos + inwardSign * 5));
            const inP2 = Math.max(0, Math.min(perpLimit - 1, pos + inwardSign * 8));
            const outP1 = Math.max(0, Math.min(perpLimit - 1, pos - inwardSign * 5));
            const posAdj = Math.max(0, Math.min(perpLimit - 1, pos + inwardSign));

            if (axis === "vertical") {
                for (let s = s0; s < s1; s += stepS) {
                    const row = s * width;
                    lineSum += Math.min(luma[row + pos]!, luma[row + posAdj]!);
                    inPaperSum += (luma[row + inP1]! + luma[row + inP2]!) * 0.5;
                    outPaperSum += luma[row + outP1]!;
                    samples++;
                }
            } else {
                const rPos = pos * width;
                const rAdj = posAdj * width;
                const rIn1 = inP1 * width;
                const rIn2 = inP2 * width;
                const rOut1 = outP1 * width;
                for (let s = s0; s < s1; s += stepS) {
                    lineSum += Math.min(luma[rPos + s]!, luma[rAdj + s]!);
                    inPaperSum += (luma[rIn1 + s]! + luma[rIn2 + s]!) * 0.5;
                    outPaperSum += luma[rOut1 + s]!;
                    samples++;
                }
            }

            if (samples === 0) {
                rawContrast[idx] = 0;
                unary[idx] = -1e5;
                continue;
            }

            const lineMean = lineSum / samples;
            const inPaper = inPaperSum / samples;
            const outPaper = outPaperSum / samples;
            const contrast = inPaper - lineMean;
            const bothSidesBrightBonus = outPaper >= 135 && inPaper >= 135 ? 10 : 0;
            rawContrast[idx] = contrast;

            const baseScore =
                contrast >= 20 && inPaper >= 115
                    ? Math.min(130, contrast) + bothSidesBrightBonus
                    : -28;
            const endPenalty = isEnd ? Math.abs(d) * 1.1 : Math.abs(d) * 0.12;
            unary[idx] = baseScore - endPenalty;
        }
    }

    // Viterbi DP enforcing smooth continuous curve (max ±5px jump per ~55px band)
    const dp = new Float32Array(numBands * states);
    const back = new Int16Array(numBands * states);
    for (let si = 0; si < states; si++) {
        dp[si] = unary[si]!;
        back[si] = si;
    }

    const maxStep = 5;
    for (let k = 1; k < numBands; k++) {
        const prevOff = (k - 1) * states;
        const curOff = k * states;
        for (let si = 0; si < states; si++) {
            let bestVal = -1e9;
            let bestPrev = si;
            const p0 = Math.max(0, si - maxStep);
            const p1 = Math.min(states - 1, si + maxStep);
            for (let pi = p0; pi <= p1; pi++) {
                const diff = si - pi;
                const val = dp[prevOff + pi]! - diff * diff * 2.8;
                if (val > bestVal) {
                    bestVal = val;
                    bestPrev = pi;
                }
            }
            dp[curOff + si] = unary[curOff + si]! + bestVal;
            back[curOff + si] = bestPrev;
        }
    }

    let bestEnd = maxShift;
    let bestEndScore = -1e9;
    const lastOff = (numBands - 1) * states;
    for (let si = 0; si < states; si++) {
        if (dp[lastOff + si]! > bestEndScore) {
            bestEndScore = dp[lastOff + si]!;
            bestEnd = si;
        }
    }

    const path = new Float32Array(numBands);
    let hits = 0;
    let curSi = bestEnd;
    for (let k = numBands - 1; k >= 0; k--) {
        path[k] = curSi - maxShift;
        if (rawContrast[k * states + curSi]! >= 22) hits++;
        curSi = back[k * states + curSi]!;
    }

    const hitRatio = hits / numBands;
    if (hitRatio < 0.72) return null;

    // Subtract linear chord connecting endpoints so only genuine non-planar page curvature is removed
    const med3 = (a: number, b: number, c: number) => [a, b, c].sort((x, y) => x - y)[1]!;
    const end0 = med3(path[0]!, path[1]!, path[2]!);
    const end1 = med3(path[numBands - 3]!, path[numBands - 2]!, path[numBands - 1]!);
    const rawCurve = new Float32Array(numBands);
    for (let k = 0; k < numBands; k++) {
        const t = k / (numBands - 1);
        const chord = end0 + (end1 - end0) * t;
        rawCurve[k] = Math.max(-36, Math.min(36, path[k]! - chord));
    }

    const curve = smooth1DCurveBinomial(rawCurve, 2);
    return { coords, curve, hitRatio };
}

/**
 * Trace the curved 7mm dark horizontal "OMR ANSWER RESPONSE GRID" banner right above Row 1
 * so mid-page vertical arch/sag is unbent directly where the answer bubbles begin.
 */
function traceMidGridBannerCurve(
    luma: Uint8Array,
    width: number,
    height: number
): { yAnchor: number; coords: Float32Array; curve: Float32Array } | null {
    const yMin = Math.max(40, Math.round(height * 0.26)); // ~463px (77mm)
    const yMax = Math.min(height - 60, Math.round(height * 0.43)); // ~766px (127mm)
    const midX0 = Math.round(width * 0.22);
    const midX1 = Math.round(width * 0.78);

    // 1. Locate global Y center of the thick dark horizontal banner
    let bestY = -1;
    let bestScore = 0;
    for (let y = yMin; y <= yMax; y += 3) {
        let barSum = 0;
        let aboveSum = 0;
        let belowSum = 0;
        let count = 0;
        for (let x = midX0; x <= midX1; x += 12) {
            const bVal =
                (luma[(y - 10) * width + x]! +
                    luma[y * width + x]! +
                    luma[(y + 10) * width + x]!) /
                3;
            const aVal = (luma[(y - 26) * width + x]! + luma[(y - 22) * width + x]!) * 0.5;
            const dVal = (luma[(y + 24) * width + x]! + luma[(y + 28) * width + x]!) * 0.5;
            barSum += bVal;
            aboveSum += aVal;
            belowSum += dVal;
            count++;
        }
        if (count === 0) continue;
        const barMean = barSum / count;
        const flankMean = Math.min(aboveSum / count, belowSum / count);
        const contrast = flankMean - barMean;
        if (barMean < 135 && flankMean > 155 && contrast > bestScore) {
            bestScore = contrast;
            bestY = y;
        }
    }

    if (bestY < 0 || bestScore < 45) return null;

    // 2. Track the exact banner center Y across 20 horizontal slices via Viterbi DP
    const numBands = 20;
    const xStart = Math.round(width * 0.11); // ~138px (23mm)
    const xEnd = Math.round(width * 0.89); // ~1121px (187mm)
    const bandW = (xEnd - xStart) / numBands;
    const maxShift = 34;
    const states = maxShift * 2 + 1;
    const coords = new Float32Array(numBands);
    const rawContrast = new Float32Array(numBands * states);
    const unary = new Float32Array(numBands * states);

    for (let k = 0; k < numBands; k++) {
        const sx0 = Math.round(xStart + k * bandW);
        const sx1 = Math.round(xStart + (k + 1) * bandW);
        coords[k] = (sx0 + sx1) * 0.5;
        for (let si = 0; si < states; si++) {
            const d = si - maxShift;
            const y = bestY + d;
            const idx = k * states + si;
            if (y < 32 || y > height - 32) {
                unary[idx] = -1e5;
                continue;
            }
            let barSum = 0;
            let aboveSum = 0;
            let belowSum = 0;
            let n = 0;
            for (let x = sx0; x < sx1; x += 4) {
                barSum +=
                    (luma[(y - 10) * width + x]! +
                        luma[y * width + x]! +
                        luma[(y + 10) * width + x]!) /
                    3;
                aboveSum += (luma[(y - 26) * width + x]! + luma[(y - 22) * width + x]!) * 0.5;
                belowSum += (luma[(y + 24) * width + x]! + luma[(y + 28) * width + x]!) * 0.5;
                n++;
            }
            if (n === 0) {
                unary[idx] = -1e5;
                continue;
            }
            const barMean = barSum / n;
            const flank = Math.min(aboveSum / n, belowSum / n);
            const c = flank - barMean;
            rawContrast[idx] = c;
            unary[idx] = barMean < 145 && c >= 38 ? Math.min(150, c) - Math.abs(d) * 0.1 : -30;
        }
    }

    const dp = new Float32Array(numBands * states);
    const back = new Int16Array(numBands * states);
    for (let si = 0; si < states; si++) {
        dp[si] = unary[si]!;
        back[si] = si;
    }
    const maxStep = 5;
    for (let k = 1; k < numBands; k++) {
        const prevOff = (k - 1) * states;
        const curOff = k * states;
        for (let si = 0; si < states; si++) {
            let bestVal = -1e9;
            let bestPrev = si;
            for (let pi = Math.max(0, si - maxStep); pi <= Math.min(states - 1, si + maxStep); pi++) {
                const diff = si - pi;
                const val = dp[prevOff + pi]! - diff * diff * 2.5;
                if (val > bestVal) {
                    bestVal = val;
                    bestPrev = pi;
                }
            }
            dp[curOff + si] = unary[curOff + si]! + bestVal;
            back[curOff + si] = bestPrev;
        }
    }

    let bestEnd = maxShift;
    let bestEndScore = -1e9;
    const lastOff = (numBands - 1) * states;
    for (let si = 0; si < states; si++) {
        if (dp[lastOff + si]! > bestEndScore) {
            bestEndScore = dp[lastOff + si]!;
            bestEnd = si;
        }
    }

    const path = new Float32Array(numBands);
    let hits = 0;
    let curSi = bestEnd;
    for (let k = numBands - 1; k >= 0; k--) {
        path[k] = curSi - maxShift;
        if (rawContrast[k * states + curSi]! >= 38) hits++;
        curSi = back[k * states + curSi]!;
    }
    if (hits / numBands < 0.75) return null;

    const med3 = (a: number, b: number, c: number) => [a, b, c].sort((x, y) => x - y)[1]!;
    const end0 = med3(path[0]!, path[1]!, path[2]!);
    const end1 = med3(path[numBands - 3]!, path[numBands - 2]!, path[numBands - 1]!);
    const rawCurve = new Float32Array(numBands);
    for (let k = 0; k < numBands; k++) {
        const t = k / (numBands - 1);
        const chord = end0 + (end1 - end0) * t;
        rawCurve[k] = Math.max(-36, Math.min(36, path[k]! - chord));
    }

    return {
        yAnchor: bestY + (end0 + end1) * 0.5,
        coords,
        curve: smooth1DCurveBinomial(rawCurve, 2),
    };
}

function sampleCurveToLut(
    len: number,
    coords: Float32Array | null,
    curve: Float32Array | null
): Float32Array {
    const lut = new Float32Array(len);
    if (!coords || !curve || coords.length < 2) return lut;
    const n = coords.length;
    const cFirst = coords[0]!;
    const cLast = coords[n - 1]!;
    for (let i = 0; i < len; i++) {
        if (i <= cFirst) {
            // Taper smoothly to 0 toward pinned corner fiducial
            const frac = Math.max(0, i / Math.max(1, cFirst));
            lut[i] = curve[0]! * frac;
        } else if (i >= cLast) {
            const frac = Math.max(0, (len - 1 - i) / Math.max(1, len - 1 - cLast));
            lut[i] = curve[n - 1]! * frac;
        } else {
            const pos = ((i - cFirst) / (cLast - cFirst)) * (n - 1);
            const idx0 = Math.min(n - 2, Math.floor(pos));
            const frac = pos - idx0;
            lut[i] = curve[idx0]! + (curve[idx0 + 1]! - curve[idx0]!) * frac;
        }
    }
    return lut;
}

/**
 * Flatten non-planar paper curl / arched / bent sheet distortion on the canonical 1260x1782 A4 warp
 * by tracing the sheet's own printed outer frame borders and mid-page grid banner via Viterbi DP
 * and applying a smooth Coons-patch bilinear unbend. No-op on flat or borderless sheets.
 */
export function unbendCurvedSheet(
    warpedRgba: Uint8ClampedArray,
    width = OMR_CANONICAL_WIDTH_PX,
    height = OMR_CANONICAL_HEIGHT_PX
): {
    rgba: Uint8ClampedArray;
    curveCorrected: boolean;
    maxBendPx: number;
} {
    const luma = rgbaToLuma(warpedRgba, width, height);
    const pxMm = OMR_CANONICAL_PX_PER_MM;

    const leftCurve = traceCurvedBorderLine(luma, width, height, {
        axis: "vertical",
        nominalPos: Math.round(6 * pxMm), // 36px
        inwardSign: 1,
        spanStart: Math.round(20 * pxMm),
        spanEnd: Math.round(277 * pxMm),
    });
    const rightCurve = traceCurvedBorderLine(luma, width, height, {
        axis: "vertical",
        nominalPos: Math.round(204 * pxMm), // 1224px
        inwardSign: -1,
        spanStart: Math.round(20 * pxMm),
        spanEnd: Math.round(277 * pxMm),
    });
    const topCurve = traceCurvedBorderLine(luma, width, height, {
        axis: "horizontal",
        nominalPos: Math.round(6 * pxMm), // 36px
        inwardSign: 1,
        spanStart: Math.round(20 * pxMm),
        spanEnd: Math.round(190 * pxMm),
    });
    const botCurve = traceCurvedBorderLine(luma, width, height, {
        axis: "horizontal",
        nominalPos: Math.round(291 * pxMm), // 1746px
        inwardSign: -1,
        spanStart: Math.round(20 * pxMm),
        spanEnd: Math.round(190 * pxMm),
    });
    const midBanner = traceMidGridBannerCurve(luma, width, height);

    const dxL = sampleCurveToLut(height, leftCurve?.coords ?? null, leftCurve?.curve ?? null);
    const dxR = sampleCurveToLut(height, rightCurve?.coords ?? null, rightCurve?.curve ?? null);
    const dyT = sampleCurveToLut(width, topCurve?.coords ?? null, topCurve?.curve ?? null);
    const dyB = sampleCurveToLut(width, botCurve?.coords ?? null, botCurve?.curve ?? null);
    const dyM = midBanner
        ? sampleCurveToLut(width, midBanner.coords, midBanner.curve)
        : null;

    let maxBend = 0;
    for (let y = 0; y < height; y++) {
        const m = Math.max(Math.abs(dxL[y]!), Math.abs(dxR[y]!));
        if (m > maxBend) maxBend = m;
    }
    for (let x = 0; x < width; x++) {
        const m = Math.max(
            Math.abs(dyT[x]!),
            Math.abs(dyB[x]!),
            dyM ? Math.abs(dyM[x]!) : 0
        );
        if (m > maxBend) maxBend = m;
    }

    if (maxBend < 1.5) {
        return {
            rgba: warpedRgba,
            curveCorrected: false,
            maxBendPx: Number(maxBend.toFixed(2)),
        };
    }

    const out = new Uint8ClampedArray(width * height * 4);
    out.fill(255);
    const xLRef = OMR_FIDUCIAL_CENTERS_MM.topLeft.x * pxMm; // 72
    const xRRef = OMR_FIDUCIAL_CENTERS_MM.topRight.x * pxMm; // 1188
    const yTRef = OMR_FIDUCIAL_CENTERS_MM.topLeft.y * pxMm; // 72
    const yBRef = OMR_FIDUCIAL_CENTERS_MM.bottomLeft.y * pxMm; // 1710
    const xSpan = Math.max(1, xRRef - xLRef);
    const ySpan = Math.max(1, yBRef - yTRef);
    const yMid = midBanner ? midBanner.yAnchor : (yTRef + yBRef) * 0.5;
    const yTopMidSpan = Math.max(1, yMid - yTRef);
    const yMidBotSpan = Math.max(1, yBRef - yMid);
    const maxX = width - 1.001;
    const maxY = height - 1.001;

    for (let y = 0; y < height; y++) {
        const lShift = dxL[y]!;
        const rShift = dxR[y]!;
        const useMid = Boolean(dyM);
        const aboveMid = y <= yMid;
        const vy = useMid
            ? aboveMid
                ? Math.max(0, Math.min(1, (y - yTRef) / yTopMidSpan))
                : Math.max(0, Math.min(1, (y - yMid) / yMidBotSpan))
            : Math.max(0, Math.min(1, (y - yTRef) / ySpan));
        const invVy = 1 - vy;
        let outIdx = y * width * 4;

        for (let x = 0; x < width; x++) {
            const u = Math.max(0, Math.min(1, (x - xLRef) / xSpan));
            const dx = lShift * (1 - u) + rShift * u;
            const dy = dyM
                ? aboveMid
                    ? dyT[x]! * invVy + dyM[x]! * vy
                    : dyM[x]! * invVy + dyB[x]! * vy
                : dyT[x]! * invVy + dyB[x]! * vy;

            const sx = x + dx;
            const sy = y + dy;
            if (sx >= 0 && sx < maxX && sy >= 0 && sy < maxY) {
                const x0 = sx | 0;
                const y0 = sy | 0;
                const fx = sx - x0;
                const fy = sy - y0;
                const w00 = (1 - fx) * (1 - fy);
                const w10 = fx * (1 - fy);
                const w01 = (1 - fx) * fy;
                const w11 = fx * fy;
                const p00 = (y0 * width + x0) * 4;
                const p10 = p00 + 4;
                const p01 = p00 + width * 4;
                const p11 = p01 + 4;

                out[outIdx] =
                    (warpedRgba[p00]! * w00 +
                        warpedRgba[p10]! * w10 +
                        warpedRgba[p01]! * w01 +
                        warpedRgba[p11]! * w11) |
                    0;
                out[outIdx + 1] =
                    (warpedRgba[p00 + 1]! * w00 +
                        warpedRgba[p10 + 1]! * w10 +
                        warpedRgba[p01 + 1]! * w01 +
                        warpedRgba[p11 + 1]! * w11) |
                    0;
                out[outIdx + 2] =
                    (warpedRgba[p00 + 2]! * w00 +
                        warpedRgba[p10 + 2]! * w10 +
                        warpedRgba[p01 + 2]! * w01 +
                        warpedRgba[p11 + 2]! * w11) |
                    0;
                out[outIdx + 3] = 255;
            }
            outIdx += 4;
        }
    }

    return {
        rgba: out,
        curveCorrected: true,
        maxBendPx: Number(maxBend.toFixed(2)),
    };
}

/**
 * Rotate RGBA buffer by 180 degrees in-place (for sheets scanned upside down).
 */
export function rotateRgba180InPlace(rgba: Uint8ClampedArray, width: number, height: number): void {
    const totalPixels = width * height;
    const half = totalPixels >> 1;
    for (let i = 0; i < half; i++) {
        const j = totalPixels - 1 - i;
        const p1 = i * 4;
        const p2 = j * 4;
        for (let c = 0; c < 4; c++) {
            const tmp = rgba[p1 + c]!;
            rgba[p1 + c] = rgba[p2 + c]!;
            rgba[p2 + c] = tmp;
        }
    }
}

/**
 * Rotate 1-channel luma buffer by 180 degrees in-place.
 */
export function rotateLuma180InPlace(luma: Uint8Array): void {
    let left = 0;
    let right = luma.length - 1;
    while (left < right) {
        const tmp = luma[left]!;
        luma[left] = luma[right]!;
        luma[right] = tmp;
        left++;
        right--;
    }
}

/**
 * Crop a rectangular region in millimeter coordinates from the canonical 1260x1782 RGBA buffer.
 */
export function cropCanonicalRegionMm(
    warpedRgba: Uint8ClampedArray,
    xMm: number,
    yMm: number,
    wMm: number,
    hMm: number,
    rotate180 = false
): ImageCropBuffer {
    const pxMm = OMR_CANONICAL_PX_PER_MM;
    const x0 = Math.max(0, Math.floor(xMm * pxMm));
    const y0 = Math.max(0, Math.floor(yMm * pxMm));
    const x1 = Math.min(OMR_CANONICAL_WIDTH_PX, Math.ceil((xMm + wMm) * pxMm));
    const y1 = Math.min(OMR_CANONICAL_HEIGHT_PX, Math.ceil((yMm + hMm) * pxMm));
    const width = Math.max(1, x1 - x0);
    const height = Math.max(1, y1 - y0);
    const data = new Uint8ClampedArray(width * height * 4);

    for (let y = 0; y < height; y++) {
        const srcY = y0 + y;
        const dstY = rotate180 ? height - 1 - y : y;
        for (let x = 0; x < width; x++) {
            const srcX = x0 + x;
            const dstX = rotate180 ? width - 1 - x : x;
            const s = (srcY * OMR_CANONICAL_WIDTH_PX + srcX) * 4;
            const d = (dstY * width + dstX) * 4;
            data[d] = warpedRgba[s]!;
            data[d + 1] = warpedRgba[s + 1]!;
            data[d + 2] = warpedRgba[s + 2]!;
            data[d + 3] = 255;
        }
    }

    return { data, width, height };
}

/**
 * Solve 3x3 planar homography mapping sheet coordinates in millimeters directly to raw camera pixel coordinates.
 */
export function solveSheetMmToSourceHomography(detectedCorners: SheetCorners): Float64Array {
    const mmCorners: [Point2D, Point2D, Point2D, Point2D] = [
        OMR_FIDUCIAL_CENTERS_MM.topLeft,
        OMR_FIDUCIAL_CENTERS_MM.topRight,
        OMR_FIDUCIAL_CENTERS_MM.bottomRight,
        OMR_FIDUCIAL_CENTERS_MM.bottomLeft,
    ];
    const srcCorners: [Point2D, Point2D, Point2D, Point2D] = [
        detectedCorners.topLeft,
        detectedCorners.topRight,
        detectedCorners.bottomRight,
        detectedCorners.bottomLeft,
    ];
    return solvePlanarHomography(mmCorners, srcCorners);
}

/**
 * Bridge isolated dark blocks surrounded by lit paper and apply bilateral edge-preserving
 * smoothing using pre-bridged luma weights derived from the paper surface.
 */
function smoothChannelWithLumaRef(
    srcGrid: Float32Array,
    rawLumaGrid: Float32Array,
    bridgedLumaRef: Float32Array,
    gw: number,
    gh: number
): Float32Array {
    const bridged = new Float32Array(srcGrid);
    for (let gy = 0; gy < gh; gy++) {
        for (let gx = 0; gx < gw; gx++) {
            const idx = gy * gw + gx;
            const c = rawLumaGrid[idx]!;
            const lIdx = gx > 1 ? idx - 2 : -1;
            const rIdx = gx + 2 < gw ? idx + 2 : -1;
            const uIdx = gy > 1 ? (gy - 2) * gw + gx : -1;
            const dIdx = gy + 2 < gh ? (gy + 2) * gw + gx : -1;

            const lVal = lIdx >= 0 ? rawLumaGrid[lIdx]! : 0;
            const rVal = rIdx >= 0 ? rawLumaGrid[rIdx]! : 0;
            const uVal = uIdx >= 0 ? rawLumaGrid[uIdx]! : 0;
            const dVal = dIdx >= 0 ? rawLumaGrid[dIdx]! : 0;

            const horizOppMin = Math.min(lVal, rVal);
            const vertOppMin = Math.min(uVal, dVal);
            if (Math.max(horizOppMin, vertOppMin) - c > 45) {
                if (horizOppMin >= vertOppMin && lIdx >= 0 && rIdx >= 0) {
                    bridged[idx] = (srcGrid[lIdx]! + srcGrid[rIdx]!) * 0.5;
                } else if (uIdx >= 0 && dIdx >= 0) {
                    bridged[idx] = (srcGrid[uIdx]! + srcGrid[dIdx]!) * 0.5;
                }
            }
        }
    }

    const smooth = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
        for (let gx = 0; gx < gw; gx++) {
            const idx = gy * gw + gx;
            const centerRef = bridgedLumaRef[idx]!;
            let sum = bridged[idx]! * 4;
            let wt = 4;
            for (const [dy, dx] of [
                [-1, 0],
                [1, 0],
                [0, -1],
                [0, 1],
            ] as const) {
                const ny = gy + dy;
                const nx = gx + dx;
                if (ny >= 0 && ny < gh && nx >= 0 && nx < gw) {
                    const nIdx = ny * gw + nx;
                    if (Math.abs(bridgedLumaRef[nIdx]! - centerRef) <= 32) {
                        sum += bridged[nIdx]!;
                        wt += 1;
                    }
                }
            }
            smooth[idx] = sum / wt;
        }
    }
    return smooth;
}

/**
 * Remove shadows & uneven illumination across the canonical sheet using a multi-scale
 * local background surface (90th-percentile paper grid -> smoothed -> divided out),
 * returning shadow-corrected luma, chroma-normalized ink luma (for red/blue pen marks),
 * and contrast-enhanced grayscale RGBA for QR/barcode/UI.
 */
export function removeShadowsAndCorrectIllumination(
    warpedRgba: Uint8ClampedArray,
    width: number,
    height: number,
    mode: OmrEnhanceMode = "auto"
): {
    correctedLuma: Uint8Array;
    correctedInkLuma: Uint8Array;
    correctedRgba: Uint8ClampedArray;
    shadowCorrected: boolean;
} {
    const rawLuma = rgbaToLuma(warpedRgba, width, height);
    const total = width * height;

    if (mode === "original") {
        const correctedLuma = new Uint8Array(rawLuma);
        const correctedInkLuma = new Uint8Array(total);
        const correctedRgba = new Uint8ClampedArray(warpedRgba);
        for (let i = 0; i < total; i++) {
            const p = i * 4;
            const r = warpedRgba[p]!;
            const g = warpedRgba[p + 1]!;
            const b = warpedRgba[p + 2]!;
            const minC = Math.min(r, g, b);
            const chroma = Math.max(r, g, b) - minC;
            const lum = rawLuma[i]!;
            if (chroma > 24) {
                const w = Math.min(1, (chroma - 24) / 36);
                const colored = Math.min(lum, Math.round(minC * 0.85 + lum * 0.15));
                correctedInkLuma[i] = Math.round(lum * (1 - w) + colored * w);
            } else {
                correctedInkLuma[i] = lum;
            }
        }
        return {
            correctedLuma,
            correctedInkLuma,
            correctedRgba,
            shadowCorrected: false,
        };
    }

    // Keep blockSize >= 18px (~3mm) even in no_shadow mode so shaded bubbles (~25px dia) never become the local background
    const blockSize = Math.max(18, Math.round(Math.min(width, height) / 72)); // ~18px (3mm at 6px/mm)
    const gw = Math.max(2, Math.ceil(width / blockSize));
    const gh = Math.max(2, Math.ceil(height / blockSize));
    const grid = new Float32Array(gw * gh);
    const gridR = new Float32Array(gw * gh);
    const gridG = new Float32Array(gw * gh);
    const gridB = new Float32Array(gw * gh);

    let minBg = 255;
    let maxBg = 0;

    // 1. Estimate white paper background per 3mm block via 90th-percentile luma + white-paper RGB
    const cellSamples: number[] = [];
    for (let gy = 0; gy < gh; gy++) {
        const y0 = gy * blockSize;
        const y1 = Math.min(height, y0 + blockSize);
        for (let gx = 0; gx < gw; gx++) {
            const x0 = gx * blockSize;
            const x1 = Math.min(width, x0 + blockSize);
            cellSamples.length = 0;
            for (let y = y0; y < y1; y += 2) {
                const rowOff = y * width;
                for (let x = x0; x < x1; x += 2) {
                    cellSamples.push(rawLuma[rowOff + x]!);
                }
            }
            const gIdx = gy * gw + gx;
            if (cellSamples.length === 0) {
                grid[gIdx] = 245;
                gridR[gIdx] = 245;
                gridG[gIdx] = 245;
                gridB[gIdx] = 245;
                continue;
            }
            cellSamples.sort((a, b) => a - b);
            const p80 = cellSamples[Math.floor(cellSamples.length * 0.8)]!;
            const p90 = cellSamples[Math.floor(cellSamples.length * 0.9)]!;
            const p96 = cellSamples[Math.floor(cellSamples.length * 0.96)]!;
            const bgVal = Math.max(40, p90);
            grid[gIdx] = bgVal;
            if (p90 < minBg) minBg = p90;
            if (p90 > maxBg) maxBg = p90;

            let sumR = 0;
            let sumG = 0;
            let sumB = 0;
            let paperCount = 0;
            for (let y = y0; y < y1; y += 2) {
                const rowOff = y * width;
                for (let x = x0; x < x1; x += 2) {
                    const lum = rawLuma[rowOff + x]!;
                    if (lum >= p80 && lum <= p96) {
                        const p = (rowOff + x) * 4;
                        sumR += warpedRgba[p]!;
                        sumG += warpedRgba[p + 1]!;
                        sumB += warpedRgba[p + 2]!;
                        paperCount++;
                    }
                }
            }
            if (paperCount > 0) {
                gridR[gIdx] = Math.max(40, sumR / paperCount);
                gridG[gIdx] = Math.max(40, sumG / paperCount);
                gridB[gIdx] = Math.max(40, sumB / paperCount);
            } else {
                gridR[gIdx] = bgVal;
                gridG[gIdx] = bgVal;
                gridB[gIdx] = bgVal;
            }
        }
    }

    // 2. Bridge narrow dark printed stripes & apply edge-preserving bilateral smooth
    // Compute bridged-luma scalar grid matching original luma path exactly
    const bridgeGap = mode === "no_shadow" ? 36 : 45;
    const bridged = new Float32Array(grid);
    for (let gy = 0; gy < gh; gy++) {
        for (let gx = 0; gx < gw; gx++) {
            const c = grid[gy * gw + gx]!;
            const l = gx > 1 ? grid[gy * gw + gx - 2]! : 0;
            const r = gx + 2 < gw ? grid[gy * gw + gx + 2]! : 0;
            const u = gy > 1 ? grid[(gy - 2) * gw + gx]! : 0;
            const d = gy + 2 < gh ? grid[(gy + 2) * gw + gx]! : 0;
            const oppBright = Math.max(Math.min(l, r), Math.min(u, d));
            if (oppBright - c > bridgeGap) {
                bridged[gy * gw + gx] = oppBright;
            }
        }
    }
    const smooth = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) {
        for (let gx = 0; gx < gw; gx++) {
            const center = bridged[gy * gw + gx]!;
            let sum = center * 4;
            let wt = 4;
            for (const [dy, dx] of [
                [-1, 0],
                [1, 0],
                [0, -1],
                [0, 1],
            ] as const) {
                const ny = gy + dy;
                const nx = gx + dx;
                if (ny >= 0 && ny < gh && nx >= 0 && nx < gw) {
                    const nb = bridged[ny * gw + nx]!;
                    if (Math.abs(nb - center) <= 32) {
                        sum += nb;
                        wt += 1;
                    }
                }
            }
            smooth[gy * gw + gx] = sum / wt;
        }
    }

    const smoothR = smoothChannelWithLumaRef(gridR, grid, bridged, gw, gh);
    const smoothG = smoothChannelWithLumaRef(gridG, grid, bridged, gw, gh);
    const smoothB = smoothChannelWithLumaRef(gridB, grid, bridged, gw, gh);

    const correctedLuma = new Uint8Array(total);
    const correctedInkLuma = new Uint8Array(total);
    const correctedRgba = new Uint8ClampedArray(total * 4);
    const targetPaper = mode === "auto" ? 248 : 252;

    // 3. Divide out spatial shadow field + subtle crispness boost + colored-ink sensitivity
    for (let y = 0; y < height; y++) {
        const fyFull = (y + 0.5) / blockSize - 0.5;
        const gy0 = Math.max(0, Math.min(gh - 1, Math.floor(fyFull)));
        const gy1 = Math.max(0, Math.min(gh - 1, gy0 + 1));
        const ty = Math.max(0, Math.min(1, fyFull - gy0));
        const row0 = gy0 * gw;
        const row1 = gy1 * gw;
        const pixRow = y * width;

        for (let x = 0; x < width; x++) {
            const fxFull = (x + 0.5) / blockSize - 0.5;
            const gx0 = Math.max(0, Math.min(gw - 1, Math.floor(fxFull)));
            const gx1 = Math.max(0, Math.min(gw - 1, gx0 + 1));
            const tx = Math.max(0, Math.min(1, fxFull - gx0));

            const w00 = (1 - tx) * (1 - ty);
            const w10 = tx * (1 - ty);
            const w01 = (1 - tx) * ty;
            const w11 = tx * ty;
            const i00 = row0 + gx0;
            const i10 = row0 + gx1;
            const i01 = row1 + gx0;
            const i11 = row1 + gx1;

            const bg = Math.max(
                42,
                smooth[i00]! * w00 + smooth[i10]! * w10 + smooth[i01]! * w01 + smooth[i11]! * w11
            );
            const bgR = Math.max(
                42,
                smoothR[i00]! * w00 + smoothR[i10]! * w10 + smoothR[i01]! * w01 + smoothR[i11]! * w11
            );
            const bgG = Math.max(
                42,
                smoothG[i00]! * w00 + smoothG[i10]! * w10 + smoothG[i01]! * w01 + smoothG[i11]! * w11
            );
            const bgB = Math.max(
                42,
                smoothB[i00]! * w00 + smoothB[i10]! * w10 + smoothB[i01]! * w01 + smoothB[i11]! * w11
            );

            const idx = pixRow + x;
            const normalized = Math.min(255, Math.round((rawLuma[idx]! * targetPaper) / bg));
            let enhanced: number;
            if (mode === "high_contrast") {
                enhanced =
                    normalized >= 218
                        ? Math.min(255, 248 + Math.round(((normalized - 218) / 37) * 7))
                        : normalized <= 178
                            ? Math.max(0, Math.round((normalized - 32) * 1.05))
                            : normalized;
            } else if (mode === "no_shadow") {
                enhanced =
                    normalized >= 220
                        ? Math.min(255, 246 + Math.round(((normalized - 220) / 35) * 9))
                        : normalized < 165
                            ? Math.max(0, Math.round(normalized * 0.86))
                            : normalized;
            } else {
                // Default "auto": flatten bright paper variation above 232 while preserving mid-gray hint letters (>178)
                enhanced =
                    normalized >= 232
                        ? Math.min(255, 240 + Math.round(((normalized - 232) / 23) * 15))
                        : normalized < 155
                            ? Math.max(0, Math.round(normalized * 0.9))
                            : normalized;
            }

            correctedLuma[idx] = enhanced;
            const p = idx * 4;
            const nR = Math.min(255, Math.round((warpedRgba[p]! * targetPaper) / bgR));
            const nG = Math.min(255, Math.round((warpedRgba[p + 1]! * targetPaper) / bgG));
            const nB = Math.min(255, Math.round((warpedRgba[p + 2]! * targetPaper) / bgB));
            const minN = Math.min(nR, nG, nB);
            const chromaN = Math.max(nR, nG, nB) - minN;
            if (chromaN > 24) {
                const chromaWeight = Math.min(1, (chromaN - 24) / 36);
                const coloredInk = Math.min(enhanced, Math.round(minN * 0.85 + enhanced * 0.15));
                correctedInkLuma[idx] = Math.round(
                    enhanced * (1 - chromaWeight) + coloredInk * chromaWeight
                );
            } else {
                correctedInkLuma[idx] = enhanced;
            }

            correctedRgba[p] = enhanced;
            correctedRgba[p + 1] = enhanced;
            correctedRgba[p + 2] = enhanced;
            correctedRgba[p + 3] = 255;
        }
    }

    return {
        correctedLuma,
        correctedInkLuma,
        correctedRgba,
        shadowCorrected: maxBg - minBg > 24 || minBg < 210 || mode !== "auto",
    };
}

/**
 * Local illumination flattening + percentile contrast stretch for QR & Code-128 crops
 * so diagonally shadowed codes become crisp black-on-white before decoding.
 */
function normalizeCropLuminanceInPlace(
    data: Uint8ClampedArray,
    width: number,
    height: number,
    quietPad: number
): void {
    const xStart = quietPad;
    const xEnd = width - quietPad;
    const yStart = quietPad;
    const yEnd = height - quietPad;
    const innerW = xEnd - xStart;
    const innerH = yEnd - yStart;
    if (innerW <= 4 || innerH <= 4) return;

    const luma = new Uint8Array(innerW * innerH);
    for (let y = 0; y < innerH; y++) {
        for (let x = 0; x < innerW; x++) {
            const p = ((y + yStart) * width + (x + xStart)) * 4;
            luma[y * innerW + x] = (data[p]! * 77 + data[p + 1]! * 150 + data[p + 2]! * 29) >> 8;
        }
    }

    // Coarse local paper illumination block normalization when crop is large enough
    const block = Math.max(16, Math.round(Math.min(innerW, innerH) / 5));
    const gw = Math.max(1, Math.ceil(innerW / block));
    const gh = Math.max(1, Math.ceil(innerH / block));
    const flat = new Uint8Array(innerW * innerH);

    if (gw > 1 || gh > 1) {
        const bgGrid = new Float32Array(gw * gh);
        const samp: number[] = [];
        for (let gy = 0; gy < gh; gy++) {
            const by0 = gy * block;
            const by1 = Math.min(innerH, by0 + block);
            for (let gx = 0; gx < gw; gx++) {
                const bx0 = gx * block;
                const bx1 = Math.min(innerW, bx0 + block);
                samp.length = 0;
                for (let yy = by0; yy < by1; yy += 2) {
                    for (let xx = bx0; xx < bx1; xx += 2) {
                        samp.push(luma[yy * innerW + xx]!);
                    }
                }
                samp.sort((a, b) => a - b);
                bgGrid[gy * gw + gx] = Math.max(40, samp[Math.floor(samp.length * 0.88)] || 245);
            }
        }
        for (let y = 0; y < innerH; y++) {
            const fy = (y + 0.5) / block - 0.5;
            const gy0 = Math.max(0, Math.min(gh - 1, Math.floor(fy)));
            const gy1 = Math.max(0, Math.min(gh - 1, gy0 + 1));
            const ty = Math.max(0, Math.min(1, fy - gy0));
            for (let x = 0; x < innerW; x++) {
                const fx = (x + 0.5) / block - 0.5;
                const gx0 = Math.max(0, Math.min(gw - 1, Math.floor(fx)));
                const gx1 = Math.max(0, Math.min(gw - 1, gx0 + 1));
                const tx = Math.max(0, Math.min(1, fx - gx0));
                const bgTop = bgGrid[gy0 * gw + gx0]! * (1 - tx) + bgGrid[gy0 * gw + gx1]! * tx;
                const bgBot = bgGrid[gy1 * gw + gx0]! * (1 - tx) + bgGrid[gy1 * gw + gx1]! * tx;
                const bg = Math.max(40, bgTop * (1 - ty) + bgBot * ty);
                flat[y * innerW + x] = Math.min(255, Math.round((luma[y * innerW + x]! * 248) / bg));
            }
        }
    } else {
        flat.set(luma);
    }

    const hist = new Uint32Array(256);
    const total = innerW * innerH;
    for (let i = 0; i < total; i++) {
        hist[flat[i]!]!++;
    }

    const loTarget = Math.floor(total * 0.04);
    const hiTarget = Math.floor(total * 0.88);
    let acc = 0;
    let lo = 0;
    let hi = 255;
    for (let i = 0; i < 256; i++) {
        acc += hist[i]!;
        if (acc <= loTarget) lo = i;
        if (acc <= hiTarget) hi = i;
    }

    const span = hi - lo;
    if (span < 24) return;

    for (let y = 0; y < innerH; y++) {
        for (let x = 0; x < innerW; x++) {
            const p = ((y + yStart) * width + (x + xStart)) * 4;
            const norm = Math.max(
                0,
                Math.min(255, Math.round(((flat[y * innerW + x]! - lo) / span) * 255))
            );
            data[p] = norm;
            data[p + 1] = norm;
            data[p + 2] = norm;
            data[p + 3] = 255;
        }
    }
}

/**
 * Directly sample a canonical A4 millimeter rectangle from the full-resolution raw camera buffer
 * at arbitrary target pixel density (avoiding intermediate canonical downsampling blur).
 */
export function warpRegionMmFromSource(
    srcRgba: Uint8ClampedArray,
    srcWidth: number,
    srcHeight: number,
    mmToSrcH: Float64Array,
    opts: {
        xMm: number;
        yMm: number;
        wMm: number;
        hMm: number;
        pxPerMm: number;
        rotate180?: boolean;
        quietZonePx?: number;
        normalizeContrast?: boolean;
    }
): ImageCropBuffer {
    const {
        xMm,
        yMm,
        wMm,
        hMm,
        pxPerMm,
        rotate180 = false,
        quietZonePx = 16,
        normalizeContrast = true,
    } = opts;
    const innerW = Math.max(1, Math.round(wMm * pxPerMm));
    const innerH = Math.max(1, Math.round(hMm * pxPerMm));
    const pad = Math.max(0, quietZonePx);
    const width = innerW + pad * 2;
    const height = innerH + pad * 2;

    const data = new Uint8ClampedArray(width * height * 4);
    data.fill(255);

    const maxSrcX = srcWidth - 1.001;
    const maxSrcY = srcHeight - 1.001;

    for (let dy = 0; dy < innerH; dy++) {
        const sheetYMm = rotate180
            ? yMm + hMm - (dy + 0.5) / pxPerMm
            : yMm + (dy + 0.5) / pxPerMm;
        const h1y = mmToSrcH[1]! * sheetYMm + mmToSrcH[2]!;
        const h4y = mmToSrcH[4]! * sheetYMm + mmToSrcH[5]!;
        const h7y = mmToSrcH[7]! * sheetYMm + mmToSrcH[8]!;

        for (let dx = 0; dx < innerW; dx++) {
            const sheetXMm = rotate180
                ? xMm + wMm - (dx + 0.5) / pxPerMm
                : xMm + (dx + 0.5) / pxPerMm;
            const w = mmToSrcH[6]! * sheetXMm + h7y;
            const sx = (mmToSrcH[0]! * sheetXMm + h1y) / w;
            const sy = (mmToSrcH[3]! * sheetXMm + h4y) / w;

            if (sx >= 0 && sx < maxSrcX && sy >= 0 && sy < maxSrcY) {
                const x0 = sx | 0;
                const y0 = sy | 0;
                const fx = sx - x0;
                const fy = sy - y0;
                const w00 = (1 - fx) * (1 - fy);
                const w10 = fx * (1 - fy);
                const w01 = (1 - fx) * fy;
                const w11 = fx * fy;

                const p00 = (y0 * srcWidth + x0) * 4;
                const p10 = p00 + 4;
                const p01 = p00 + srcWidth * 4;
                const p11 = p01 + 4;

                const d = ((dy + pad) * width + (dx + pad)) * 4;
                data[d] =
                    (srcRgba[p00]! * w00 +
                        srcRgba[p10]! * w10 +
                        srcRgba[p01]! * w01 +
                        srcRgba[p11]! * w11) |
                    0;
                data[d + 1] =
                    (srcRgba[p00 + 1]! * w00 +
                        srcRgba[p10 + 1]! * w10 +
                        srcRgba[p01 + 1]! * w01 +
                        srcRgba[p11 + 1]! * w11) |
                    0;
                data[d + 2] =
                    (srcRgba[p00 + 2]! * w00 +
                        srcRgba[p10 + 2]! * w10 +
                        srcRgba[p01 + 2]! * w01 +
                        srcRgba[p11 + 2]! * w11) |
                    0;
                data[d + 3] = 255;
            }
        }
    }

    if (normalizeContrast) {
        normalizeCropLuminanceInPlace(data, width, height, pad);
    }

    return { data, width, height };
}

/**
 * Canonical crop around the v2 31x31mm Unified Center Master QR (x=89.5..120.5, y=infoY+1.8..infoY+32.8),
 * preserving clean white quiet zones while excluding the dark caption bar underneath.
 */
export function extractUnifiedQrCropFromCanonical(
    warpedRgba: Uint8ClampedArray,
    infoYMm = 52.9,
    rotate180 = false
): ImageCropBuffer {
    const baseX = 86.8;
    const baseY = infoYMm + 0.3;
    const wMm = 36.4;
    const hMm = 33.3;
    const xMm = rotate180 ? A4_WIDTH_MM - (baseX + wMm) : baseX;
    const yMm = rotate180 ? A4_HEIGHT_MM - (baseY + hMm) : baseY;
    return cropCanonicalRegionMm(warpedRgba, xMm, yMm, wMm, hMm, rotate180);
}

/**
 * Direct-from-source high-resolution crops around the v2 31x31mm Unified Center Master QR,
 * sweeping candidate header heights cleanly for single-pass Exam + Student QR decoding.
 */
export function extractUnifiedQrCropsFromSource(
    srcRgba: Uint8ClampedArray,
    srcWidth: number,
    srcHeight: number,
    mmToSrcH: Float64Array,
    candidateInfoYs: number[],
    rotate180 = false
): ImageCropBuffer[] {
    return candidateInfoYs.map((infoY) => {
        const baseX = 86.8;
        const baseY = infoY + 0.3;
        const wMm = 36.4;
        const hMm = 33.3;
        const xMm = rotate180 ? A4_WIDTH_MM - (baseX + wMm) : baseX;
        const yMm = rotate180 ? A4_HEIGHT_MM - (baseY + hMm) : baseY;
        return warpRegionMmFromSource(srcRgba, srcWidth, srcHeight, mmToSrcH, {
            xMm,
            yMm,
            wMm,
            hMm,
            pxPerMm: 11,
            rotate180,
            quietZonePx: 24,
            normalizeContrast: true,
        });
    });
}

/**
 * Wide upper-sheet crop (x=18..192, y=14..104mm) used as a last-resort fallback sweep
 * if a QR code was printed outside expected header/info Y coordinates.
 */
export function extractUpperSheetWideCropFromSource(
    srcRgba: Uint8ClampedArray,
    srcWidth: number,
    srcHeight: number,
    mmToSrcH: Float64Array,
    rotate180 = false
): ImageCropBuffer {
    const baseX = 18;
    const baseY = 14;
    const wMm = 174;
    const hMm = 90;
    const xMm = rotate180 ? A4_WIDTH_MM - (baseX + wMm) : baseX;
    const yMm = rotate180 ? A4_HEIGHT_MM - (baseY + hMm) : baseY;
    return warpRegionMmFromSource(srcRgba, srcWidth, srcHeight, mmToSrcH, {
        xMm,
        yMm,
        wMm,
        hMm,
        pxPerMm: 5,
        rotate180,
        quietZonePx: 16,
        normalizeContrast: true,
    });
}

/**
 * Canonical header QR box coordinates (exact match to legacy v1 omr-sheet-pdf.ts top-right manifest box).
 */
export function extractQrCropsFromCanonical(warpedRgba: Uint8ClampedArray): {
    normal: ImageCropBuffer;
    rotated180: ImageCropBuffer;
} {
    // Tight crop excludes the solid header navy bar (y=16..21.8) and side QS/OPTS text (x>=167.5)
    return {
        normal: cropCanonicalRegionMm(warpedRgba, 148.2, 22.6, 18.2, 18.2, false),
        rotated180: cropCanonicalRegionMm(
            warpedRgba,
            A4_WIDTH_MM - (148.2 + 18.2),
            A4_HEIGHT_MM - (22.6 + 18.2),
            18.2,
            18.2,
            true
        ),
    };
}

/**
 * Extract high-resolution direct-from-source QR crops around the PDF manifest QR (149.6, 23.8, 15.5x15.5mm).
 */
export function extractQrCropsFromSource(
    srcRgba: Uint8ClampedArray,
    srcWidth: number,
    srcHeight: number,
    mmToSrcH: Float64Array,
    rotate180 = false
): ImageCropBuffer[] {
    const regions = [
        // Tight crop excluding dark navy header bar & adjacent QS text
        { xMm: 148.4, yMm: 22.6, wMm: 17.8, hMm: 17.8, pxPerMm: 12 },
        // Higher magnification + slightly wider allowance for slight fiducial jitter
        { xMm: 147.8, yMm: 22.1, wMm: 19.0, hMm: 19.0, pxPerMm: 15 },
    ];
    return regions.map((r) => {
        const xMm = rotate180 ? A4_WIDTH_MM - (r.xMm + r.wMm) : r.xMm;
        const yMm = rotate180 ? A4_HEIGHT_MM - (r.yMm + r.hMm) : r.yMm;
        return warpRegionMmFromSource(srcRgba, srcWidth, srcHeight, mmToSrcH, {
            xMm,
            yMm,
            wMm: r.wMm,
            hMm: r.hMm,
            pxPerMm: r.pxPerMm,
            rotate180,
            quietZonePx: 20,
            normalizeContrast: true,
        });
    });
}

/**
 * Canonical Code-128 student sheet barcode tray crop (exact match to omr-sheet-pdf.ts infoY + 19.7mm bars).
 */
export function extractStudentBarcodeCrop(
    warpedRgba: Uint8ClampedArray,
    infoYMm = 63.5
): ImageCropBuffer {
    return cropCanonicalRegionMm(warpedRgba, 22.5, infoYMm + 19.2, 88, 12.2, false);
}

/**
 * Canonical crop around the 25x25mm Square Candidate Exam QR in the Candidate Identification card.
 */
export function extractCandidateQrCropFromCanonical(
    warpedRgba: Uint8ClampedArray,
    infoYMm = 63.7,
    rotate180 = false
): ImageCropBuffer {
    const baseX = 83.2;
    const baseY = infoYMm + 6.8;
    const wMm = 29.1;
    const hMm = 29.2;
    const xMm = rotate180 ? A4_WIDTH_MM - (baseX + wMm) : baseX;
    const yMm = rotate180 ? A4_HEIGHT_MM - (baseY + hMm) : baseY;
    return cropCanonicalRegionMm(warpedRgba, xMm, yMm, wMm, hMm, rotate180);
}

/**
 * Direct-from-source high-resolution crops around the 25x25mm Square Candidate Exam QR
 * (x=85.25..110.25, y=infoY+8.0..infoY+33.0), sweeping candidate header heights cleanly.
 */
export function extractCandidateQrCropsFromSource(
    srcRgba: Uint8ClampedArray,
    srcWidth: number,
    srcHeight: number,
    mmToSrcH: Float64Array,
    candidateInfoYs: number[],
    rotate180 = false
): ImageCropBuffer[] {
    return candidateInfoYs.map((infoY) => {
        const baseX = 83.2;
        const baseY = infoY + 6.8;
        const wMm = 29.1;
        const hMm = 29.2;
        const xMm = rotate180 ? A4_WIDTH_MM - (baseX + wMm) : baseX;
        const yMm = rotate180 ? A4_HEIGHT_MM - (baseY + hMm) : baseY;
        return warpRegionMmFromSource(srcRgba, srcWidth, srcHeight, mmToSrcH, {
            xMm,
            yMm,
            wMm,
            hMm,
            pxPerMm: 11,
            rotate180,
            quietZonePx: 24,
            normalizeContrast: true,
        });
    });
}

/**
 * Direct-from-source high-resolution Code-128 barcode crop isolating the black bar tray
 * (x=22.5..110.5, y=infoY+19.3..infoY+31.4) while avoiding surrounding borders & human text.
 */
export function extractStudentBarcodeCropFromSource(
    srcRgba: Uint8ClampedArray,
    srcWidth: number,
    srcHeight: number,
    mmToSrcH: Float64Array,
    infoYMm: number,
    pxPerMm = 14
): ImageCropBuffer {
    return warpRegionMmFromSource(srcRgba, srcWidth, srcHeight, mmToSrcH, {
        xMm: 22.0,
        yMm: infoYMm + 19.3,
        wMm: 89.0,
        hMm: 12.1,
        pxPerMm,
        rotate180: false,
        quietZonePx: 20,
        normalizeContrast: true,
    });
}

/**
 * Extract single 1D horizontal mid-band luminance profile (averaged vertically) for Code-128 fallback.
 */
export function computeBarcodeMidbandLuma(crop: ImageCropBuffer): Uint8Array {
    const yStart = Math.floor(crop.height * 0.28);
    const yEnd = Math.ceil(crop.height * 0.72);
    const bandRows = Math.max(1, yEnd - yStart);
    const row = new Uint8Array(crop.width);

    for (let x = 0; x < crop.width; x++) {
        let sum = 0;
        for (let y = yStart; y < yEnd; y++) {
            const p = (y * crop.width + x) * 4;
            sum += (crop.data[p]! * 77 + crop.data[p + 1]! * 150 + crop.data[p + 2]! * 29) >> 8;
        }
        row[x] = Math.round(sum / bandRows);
    }
    return row;
}

type BubbleRowCoord = ReturnType<typeof computeOmrBubbleCoordinatesMm>["rows"][number];

const RING_ALIGN_ANGLES = 12;
const RING_COS = Array.from({ length: RING_ALIGN_ANGLES }, (_, k) =>
    Math.cos((k * Math.PI * 2) / RING_ALIGN_ANGLES)
);
const RING_SIN = Array.from({ length: RING_ALIGN_ANGLES }, (_, k) =>
    Math.sin((k * Math.PI * 2) / RING_ALIGN_ANGLES)
);

function sampleCanonicalBilinear(luma: Uint8Array, x: number, y: number): number {
    const cx = Math.max(0, Math.min(OMR_CANONICAL_WIDTH_PX - 1.001, x));
    const cy = Math.max(0, Math.min(OMR_CANONICAL_HEIGHT_PX - 1.001, y));
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const fx = cx - x0;
    const fy = cy - y0;
    const row0 = y0 * OMR_CANONICAL_WIDTH_PX;
    const row1 = row0 + OMR_CANONICAL_WIDTH_PX;
    const v00 = luma[row0 + x0]!;
    const v10 = luma[row0 + x0 + 1]!;
    const v01 = luma[row1 + x0]!;
    const v11 = luma[row1 + x0 + 1]!;
    const top = v00 + (v10 - v00) * fx;
    const bot = v01 + (v11 - v01) * fx;
    return top + (bot - top) * fy;
}

function scoreBubbleRingAt(
    luma: Uint8Array,
    cx: number,
    cy: number,
    rPx: number
): { total: number; moatBright: number } {
    const rOut = rPx + Math.min(3.5, Math.max(2.2, rPx * 0.24));
    const rMoat = rPx * 0.64;
    let total = 0;
    let moatSum = 0;

    for (let k = 0; k < RING_ALIGN_ANGLES; k++) {
        const cosK = RING_COS[k]!;
        const sinK = RING_SIN[k]!;
        const ringLum = sampleCanonicalBilinear(luma, cx + cosK * rPx, cy + sinK * rPx);
        const outLum = sampleCanonicalBilinear(luma, cx + cosK * rOut, cy + sinK * rOut);
        const moatLum = sampleCanonicalBilinear(luma, cx + cosK * rMoat, cy + sinK * rMoat);
        const outerEdge = Math.max(-25, Math.min(130, outLum - ringLum));
        const innerMoat = Math.max(0, Math.min(110, moatLum - ringLum));
        total += outerEdge + innerMoat * 0.4;
        moatSum += moatLum;
    }

    return { total, moatBright: moatSum / RING_ALIGN_ANGLES };
}

/**
 * Estimate per-bubble sub-pixel (dx, dy) corrections to compensate for non-planar
 * bent/curved paper, folds, creases, and local row tilt/compression across A..D:
 * 1) Per-column multi-row top seed lock (wide ±24px X / ±30px Y, strictly below half-pitch so A..D/rows never jump);
 * 2) Progressive row-by-row curve propagation down each column tracking up to ±36px smooth bend drift;
 * 3) Median-3 + 3-tap smoothing along each column;
 * 4) Per-bubble fine lock within ±6px regularized along each row's linear baseline.
 */
function estimatePerBubbleAlignments(
    luma: Uint8Array,
    rows: BubbleRowCoord[],
    pxMm: number
): Array<Array<{ dx: number; dy: number }>> {
    const rawRowOffsets: Array<{ dx: number; dy: number }> = Array.from(
        { length: rows.length },
        () => ({ dx: 0, dy: 0 })
    );

    const scoreRowRingOnly = (row: BubbleRowCoord, dxShift: number, dyShift: number): number => {
        let sum = 0;
        for (const b of row.bubbles) {
            const { total } = scoreBubbleRingAt(
                luma,
                b.cxMm * pxMm + dxShift,
                b.cyMm * pxMm + dyShift,
                b.radiusMm * pxMm
            );
            sum += total;
        }
        return sum;
    };

    const byCol = new Map<number, number[]>();
    for (let i = 0; i < rows.length; i++) {
        const col = rows[i]!.colIndex;
        const list = byCol.get(col) ?? [];
        list.push(i);
        byCol.set(col, list);
    }

    for (const indices of byCol.values()) {
        indices.sort((ia, ib) => rows[ia]!.rowIndex - rows[ib]!.rowIndex);
        if (indices.length === 0) continue;

        const firstRow = rows[indices[0]!]!;
        const b0 = firstRow.bubbles[0];
        if (!b0) continue;
        const b1 = firstRow.bubbles[1];
        const bubbleStepPx = b1 ? Math.abs(b1.cxMm - b0.cxMm) * pxMm : b0.radiusMm * pxMm * 3.1;
        const rowPitchPx = firstRow.rowPitchMm * pxMm;

        // Hard anti-jump caps stay strictly below half of option step and row pitch
        const absMaxDx = Math.max(8, Math.min(34, Math.floor(bubbleStepPx * 0.43)));
        const absMaxDy = Math.max(12, Math.min(40, Math.floor(rowPitchPx * 0.45)));
        const seedMaxDx = Math.min(22, absMaxDx);
        const seedMaxDy = Math.min(28, absMaxDy);

        // 1. Multi-row column seed lock across top 3 rows (rigid 12-circle template resists shaded bubbles)
        const seedCount = Math.min(3, indices.length);
        const seedRows = indices.slice(0, seedCount).map((idx) => rows[idx]!);
        let seedDx = 0;
        let seedDy = 0;
        let bestSeedScore = -Infinity;

        const scoreSeed = (dx: number, dy: number) => {
            let s = 0;
            for (const sr of seedRows) {
                s += scoreRowRingOnly(sr, dx, dy);
            }
            return s - (dx * dx * 0.22 + dy * dy * 0.14) * seedCount;
        };

        for (let dy = -seedMaxDy; dy <= seedMaxDy; dy += 3) {
            for (let dx = -seedMaxDx; dx <= seedMaxDx; dx += 3) {
                const s = scoreSeed(dx, dy);
                if (s > bestSeedScore) {
                    bestSeedScore = s;
                    seedDx = dx;
                    seedDy = dy;
                }
            }
        }
        const sfX0 = Math.max(-seedMaxDx, seedDx - 3);
        const sfX1 = Math.min(seedMaxDx, seedDx + 3);
        const sfY0 = Math.max(-seedMaxDy, seedDy - 3);
        const sfY1 = Math.min(seedMaxDy, seedDy + 3);
        for (let dy = sfY0; dy <= sfY1; dy++) {
            for (let dx = sfX0; dx <= sfX1; dx++) {
                const s = scoreSeed(dx, dy);
                if (s > bestSeedScore) {
                    bestSeedScore = s;
                    seedDx = dx;
                    seedDy = dy;
                }
            }
        }

        // 2. Progressive row-by-row tracking down the column following smooth bends/ripples
        let trackDx = seedDx;
        let trackDy = seedDy;
        const stepDx = 9;
        const stepDy = 10;

        for (let pos = 0; pos < indices.length; pos++) {
            const idx = indices[pos]!;
            const row = rows[idx]!;
            const cX = Math.round(trackDx);
            const cY = Math.round(trackDy);
            const x0 = Math.max(-absMaxDx, cX - stepDx);
            const x1 = Math.min(absMaxDx, cX + stepDx);
            const y0 = Math.max(-absMaxDy, cY - stepDy);
            const y1 = Math.min(absMaxDy, cY + stepDy);

            let bestDx = cX;
            let bestDy = cY;
            let bestScore = -Infinity;

            const scoreRow = (dx: number, dy: number) => {
                const ddx = dx - trackDx;
                const ddy = dy - trackDy;
                return (
                    scoreRowRingOnly(row, dx, dy) -
                    (ddx * ddx * 2.4 + ddy * ddy * 1.5) -
                    (dx * dx * 0.08 + dy * dy * 0.05)
                );
            };

            for (let dy = y0; dy <= y1; dy += 2) {
                for (let dx = x0; dx <= x1; dx += 2) {
                    const s = scoreRow(dx, dy);
                    if (s > bestScore) {
                        bestScore = s;
                        bestDx = dx;
                        bestDy = dy;
                    }
                }
            }

            const fx0 = Math.max(x0, bestDx - 2);
            const fx1 = Math.min(x1, bestDx + 2);
            const fy0 = Math.max(y0, bestDy - 2);
            const fy1 = Math.min(y1, bestDy + 2);
            for (let dy = fy0; dy <= fy1; dy++) {
                for (let dx = fx0; dx <= fx1; dx++) {
                    const s = scoreRow(dx, dy);
                    if (s > bestScore) {
                        bestScore = s;
                        bestDx = dx;
                        bestDy = dy;
                    }
                }
            }

            rawRowOffsets[idx] = { dx: bestDx, dy: bestDy };
            // Damped tracker prevents a single heavily shaded row from pulling subsequent rows off course
            trackDx = trackDx * 0.35 + bestDx * 0.65;
            trackDy = trackDy * 0.35 + bestDy * 0.65;
        }
    }

    const rowOffsets = rawRowOffsets.map((o) => ({ ...o }));

    const median3 = (a: number, b: number, c: number): number => {
        if (a <= b) {
            if (b <= c) return b;
            return a <= c ? c : a;
        }
        if (a <= c) return a;
        return b <= c ? c : b;
    };

    for (const indices of byCol.values()) {
        indices.sort((ia, ib) => rows[ia]!.rowIndex - rows[ib]!.rowIndex);
        if (indices.length < 3) continue;

        const medDx = indices.map((idx, pos) => {
            const prev = pos > 0 ? rawRowOffsets[indices[pos - 1]!]!.dx : rawRowOffsets[idx]!.dx;
            const curr = rawRowOffsets[idx]!.dx;
            const next =
                pos + 1 < indices.length
                    ? rawRowOffsets[indices[pos + 1]!]!.dx
                    : rawRowOffsets[idx]!.dx;
            return median3(prev, curr, next);
        });
        const medDy = indices.map((idx, pos) => {
            const prev = pos > 0 ? rawRowOffsets[indices[pos - 1]!]!.dy : rawRowOffsets[idx]!.dy;
            const curr = rawRowOffsets[idx]!.dy;
            const next =
                pos + 1 < indices.length
                    ? rawRowOffsets[indices[pos + 1]!]!.dy
                    : rawRowOffsets[idx]!.dy;
            return median3(prev, curr, next);
        });

        for (let pos = 0; pos < indices.length; pos++) {
            const idx = indices[pos]!;
            const prevW = pos > 0 ? 0.25 : 0;
            const nextW = pos + 1 < indices.length ? 0.25 : 0;
            const selfW = 1 - prevW - nextW;
            rowOffsets[idx] = {
                dx:
                    (pos > 0 ? medDx[pos - 1]! * 0.25 : 0) +
                    medDx[pos]! * selfW +
                    (pos + 1 < indices.length ? medDx[pos + 1]! * 0.25 : 0),
                dy:
                    (pos > 0 ? medDy[pos - 1]! * 0.25 : 0) +
                    medDy[pos]! * selfW +
                    (pos + 1 < indices.length ? medDy[pos + 1]! * 0.25 : 0),
            };
        }
    }

    // Refine each individual bubble around its row alignment, then regularize along row line
    const bubbleAlignments: Array<Array<{ dx: number; dy: number }>> = new Array(rows.length);

    for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
        const row = rows[rowIdx]!;
        const baseOff = rowOffsets[rowIdx]!;
        const rawB: Array<{ dx: number; dy: number; weight: number }> = [];

        for (const b of row.bubbles) {
            const baseCx = b.cxMm * pxMm + baseOff.dx;
            const baseCy = b.cyMm * pxMm + baseOff.dy;
            const rPx = b.radiusMm * pxMm;
            const maxLocal = Math.min(6, Math.max(3, Math.floor(rPx * 0.42)));

            let bestLocX = 0;
            let bestLocY = 0;
            let bestLocScore = -Infinity;
            let bestMoatBright = 0;

            for (let ddy = -maxLocal; ddy <= maxLocal; ddy += 2) {
                for (let ddx = -maxLocal; ddx <= maxLocal; ddx += 2) {
                    const { total, moatBright } = scoreBubbleRingAt(
                        luma,
                        baseCx + ddx,
                        baseCy + ddy,
                        rPx
                    );
                    const s = total - (ddx * ddx + ddy * ddy) * 0.9;
                    if (s > bestLocScore) {
                        bestLocScore = s;
                        bestLocX = ddx;
                        bestLocY = ddy;
                        bestMoatBright = moatBright;
                    }
                }
            }

            const fx0 = Math.max(-maxLocal, bestLocX - 1);
            const fx1 = Math.min(maxLocal, bestLocX + 1);
            const fy0 = Math.max(-maxLocal, bestLocY - 1);
            const fy1 = Math.min(maxLocal, bestLocY + 1);
            for (let ddy = fy0; ddy <= fy1; ddy++) {
                for (let ddx = fx0; ddx <= fx1; ddx++) {
                    const { total, moatBright } = scoreBubbleRingAt(
                        luma,
                        baseCx + ddx,
                        baseCy + ddy,
                        rPx
                    );
                    const s = total - (ddx * ddx + ddy * ddy) * 0.9;
                    if (s > bestLocScore) {
                        bestLocScore = s;
                        bestLocX = ddx;
                        bestLocY = ddy;
                        bestMoatBright = moatBright;
                    }
                }
            }

            // Unshaded crisp circles (bright interior moat) get stronger weight in linear fit
            const unshadedBonus = bestMoatBright > 190 ? 1.8 : 0.7;
            const wt = Math.max(10, Math.min(2500, bestLocScore)) * unshadedBonus;
            rawB.push({
                dx: baseOff.dx + bestLocX,
                dy: baseOff.dy + bestLocY,
                weight: wt,
            });
        }

        const n = rawB.length;
        if (n < 2) {
            bubbleAlignments[rowIdx] = rawB.map((r) => ({ dx: r.dx, dy: r.dy }));
            continue;
        }

        let wSum = 0;
        let wxSum = 0;
        let wDxSum = 0;
        let wDySum = 0;
        for (let k = 0; k < n; k++) {
            const w = rawB[k]!.weight;
            wSum += w;
            wxSum += w * k;
            wDxSum += w * rawB[k]!.dx;
            wDySum += w * rawB[k]!.dy;
        }
        const xBar = wxSum / wSum;
        const dxBar = wDxSum / wSum;
        const dyBar = wDySum / wSum;

        let denom = 0;
        let numX = 0;
        let numY = 0;
        for (let k = 0; k < n; k++) {
            const w = rawB[k]!.weight;
            const d = k - xBar;
            denom += w * d * d;
            numX += w * d * (rawB[k]!.dx - dxBar);
            numY += w * d * (rawB[k]!.dy - dyBar);
        }
        const clampSlope = (s: number) => Math.max(-3.5, Math.min(3.5, s));
        const slopeX = denom > 1e-3 ? clampSlope(numX / denom) : 0;
        const slopeY = denom > 1e-3 ? clampSlope(numY / denom) : 0;

        const clampResid = (val: number) => Math.max(-1.5, Math.min(1.5, val));
        bubbleAlignments[rowIdx] = rawB.map((rb, k) => {
            const lineDx = dxBar + slopeX * (k - xBar);
            const lineDy = dyBar + slopeY * (k - xBar);
            return {
                dx: lineDx + clampResid(rb.dx - lineDx),
                dy: lineDy + clampResid(rb.dy - lineDy),
            };
        });
    }

    return bubbleAlignments;
}

/**
 * Measure all answer bubbles across the warped 1260x1782 canonical A4 luma buffer
 * using the exact millimeter layout from @repo/omr-core, compensating for local
 * paper crease drift / row tilt and rejecting printed center letters.
 */
export function extractSheetBubblesFromWarpedLuma(
    warpedLuma: Uint8Array,
    spec: OmrLayoutSpecInput,
    inkLuma?: Uint8Array
): SheetBubbleExtractionResult {
    const pxMm = OMR_CANONICAL_PX_PER_MM;
    const { rows } = computeOmrBubbleCoordinatesMm({
        totalQuestions: spec.totalQuestions,
        optionsCount: spec.optionsCount,
        gridStartYPage1Mm: spec.gridStartYPage1Mm,
        availHeightPage1Mm: spec.availHeightPage1Mm,
        minRowPitchMm: spec.minRowPitchMm,
    });

    const sampleBuffer = inkLuma ?? warpedLuma;
    const perBubbleAlignments = estimatePerBubbleAlignments(warpedLuma, rows, pxMm);

    const readings: ScannedQuestionReading[] = [];
    const answers: Record<string, string[]> = {};
    const flaggedQuestions: number[] = [];
    let problemCount = 0;
    let confSum = 0;

    for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
        const row = rows[rowIdx]!;
        const rowBubbleAligns = perBubbleAlignments[rowIdx] ?? [];
        const bubbleScores: ScannedBubbleScore[] = [];

        for (let optIdx = 0; optIdx < row.bubbles.length; optIdx++) {
            const b = row.bubbles[optIdx]!;
            const align = rowBubbleAligns[optIdx] ?? { dx: 0, dy: 0 };
            const cxPx = b.cxMm * pxMm + align.dx;
            const cyPx = b.cyMm * pxMm + align.dy;
            const rPx = b.radiusMm * pxMm;

            // Sample circular moat between printed A/B/C/D letter (<0.48r) and outer circle ring (>0.82r);
            // keep inner core (<0.48r) separately only to catch dense solid center blobs (>45% filled).
            const beltInnerR = Math.max(2.0, rPx * 0.49);
            const beltOuterR = Math.min(rPx * 0.76, Math.max(beltInnerR + 1.8, rPx - 2.4));
            const beltInnerR2 = beltInnerR * beltInnerR;
            const beltOuterR2 = beltOuterR * beltOuterR;
            const ringMinR2 = (rPx * 1.18) ** 2;
            const ringMaxR2 = Math.min(rPx * 1.88, rPx * 1.18 + 9) ** 2;

            const boxR = Math.ceil(rPx * 1.9);
            const x0 = Math.max(0, Math.floor(cxPx - boxR));
            const x1 = Math.min(OMR_CANONICAL_WIDTH_PX - 1, Math.ceil(cxPx + boxR));
            const y0 = Math.max(0, Math.floor(cyPx - boxR));
            const y1 = Math.min(OMR_CANONICAL_HEIGHT_PX - 1, Math.ceil(cyPx + boxR));

            const beltSamples: number[] = [];
            const coreSamples: number[] = [];
            const ringSamples: number[] = [];

            for (let y = y0; y <= y1; y++) {
                const dy = y - cyPx;
                const dy2 = dy * dy;
                const rowOff = y * OMR_CANONICAL_WIDTH_PX;
                for (let x = x0; x <= x1; x++) {
                    const dx = x - cxPx;
                    const dist2 = dx * dx + dy2;
                    const pix = sampleBuffer[rowOff + x]!;
                    if (dist2 < beltInnerR2) {
                        coreSamples.push(pix);
                    } else if (dist2 <= beltOuterR2) {
                        beltSamples.push(pix);
                    } else if (dist2 >= ringMinR2 && dist2 <= ringMaxR2) {
                        ringSamples.push(pix);
                    }
                }
            }

            // Local paper background brightness from 80th percentile of annulus
            let paperBaseline = 240;
            if (ringSamples.length > 0) {
                ringSamples.sort((a, b) => a - b);
                paperBaseline = ringSamples[Math.floor(ringSamples.length * 0.8)]!;
            }

            let darkPixels = 0;
            let softPixels = 0;
            let beltSum = 0;
            const darkThreshold = Math.min(
                paperBaseline - 42,
                Math.round(paperBaseline * 0.72)
            );
            const pencilThreshold = paperBaseline - 28;

            for (const lum of beltSamples) {
                beltSum += lum;
                if (lum <= darkThreshold) darkPixels++;
                if (lum <= pencilThreshold) softPixels++;
            }

            const nBelt = Math.max(1, beltSamples.length);
            const inkFraction = darkPixels / nBelt;
            const meanBelt = beltSum / nBelt;
            const darknessNorm = Math.max(
                0,
                Math.min(1, (paperBaseline - meanBelt) / Math.max(45, paperBaseline - 28))
            );
            const beltFraction = softPixels / nBelt;
            const beltDrop = Math.max(0, paperBaseline - meanBelt);
            const pencilSignal = Math.min(
                1,
                beltFraction * 0.65 + Math.max(0, (beltDrop - 22) / 130) * 0.35
            );

            // Detect solidly filled center blobs without reacting to bold printed A/B/C/D center letters
            // (real sheets' printed letters reach ~0.72 core ink density with <=0.02 outer dark belt ink).
            let coreDarkPixels = 0;
            for (const lum of coreSamples) {
                if (lum <= darkThreshold) coreDarkPixels++;
            }
            const coreInkFraction = coreDarkPixels / Math.max(1, coreSamples.length);
            const solidCoreSignal =
                coreInkFraction > 0.78 && inkFraction >= 0.03 && beltFraction >= 0.14
                    ? Math.min(
                        0.85,
                        ((coreInkFraction - 0.78) / 0.2) * 0.42 +
                        beltFraction * 0.95 +
                        inkFraction * 0.65
                    )
                    : 0;

            const baseFill = inkFraction * 0.62 + darknessNorm * 0.38;
            const fillScore = Math.max(
                0,
                Math.min(1, Math.max(baseFill, pencilSignal * 0.78, solidCoreSignal))
            );

            bubbleScores.push({
                option: b.option,
                fillScore: Number(fillScore.toFixed(3)),
                inkFraction: Number(inkFraction.toFixed(3)),
                paperBaseline,
                cxPx: Number(cxPx.toFixed(1)),
                cyPx: Number(cyPx.toFixed(1)),
                radiusPx: Number(rPx.toFixed(1)),
            });
        }

        // Compare relative to the cleanest bubble in this question row
        const sortedScores = [...bubbleScores].sort((a, b) => b.fillScore - a.fillScore);
        const minRowFill = sortedScores[sortedScores.length - 1]?.fillScore ?? 0;
        const top1 = sortedScores[0]?.fillScore ?? 0;
        const top2 = sortedScores[1]?.fillScore ?? 0;

        // If minRowFill is unusually high (>0.50), the candidate shaded ALL bubbles -> treat all >=0.45 as marked
        const baseBaseline = minRowFill > 0.5 ? 0 : minRowFill;
        const fillCutoff = Math.max(0.24, baseBaseline + 0.14);

        const marked = bubbleScores.filter((bs) => bs.fillScore >= fillCutoff);
        const selectedOptions = marked.map((m) => m.option);

        let state: BubbleReadState = "empty";
        let confidence = 0.92;

        if (selectedOptions.length === 0) {
            // Check for faint erased smudge below hard cutoff without triggering on minor blank noise
            if (top1 - minRowFill >= 0.11 && top1 >= 0.2) {
                state = "smudged";
                confidence = 0.62;
            } else {
                state = "empty";
                confidence = Math.max(0.8, Math.min(0.99, 0.98 - (top1 - minRowFill) * 1.4));
            }
        } else if (selectedOptions.length === 1) {
            const gap = top1 - top2;
            if (gap >= 0.15 && top1 >= 0.34) {
                state = "filled";
                confidence = Math.max(0.75, Math.min(0.99, 0.72 + gap * 0.65));
            } else {
                state = "smudged";
                confidence = Math.max(0.45, Math.min(0.71, 0.45 + gap * 1.6));
            }
        } else {
            state = "double_filled";
            confidence = 0.35;
        }

        const confidenceAssessment = confidenceEngine.assess(confidence, state);
        if (confidenceAssessment.requiresReview) {
            flaggedQuestions.push(row.questionNumber);
        }
        if (confidenceAssessment.category === "problem") {
            problemCount++;
        }

        answers[String(row.questionNumber)] = selectedOptions;
        confSum += confidence;

        readings.push({
            questionNumber: row.questionNumber,
            selectedOptions,
            bubbleScores,
            state,
            confidence: Number(confidence.toFixed(3)),
            confidenceAssessment,
        });
    }

    const avgConf =
        readings.length > 0 ? Number((confSum / readings.length).toFixed(3)) : 0;

    return {
        readings,
        answers,
        averageConfidence: avgConf,
        flaggedQuestions,
        problemCount,
    };
}

/**
 * Helper to resolve active layout defaults from an exam's manifest + optional QR overrides.
 */
export function resolveLayoutSpec(opts: {
    totalQuestions: number;
    optionsCount: number;
    qrGridStartYPage1Mm?: number;
    qrAvailHeightPage1Mm?: number;
    qrInfoYMm?: number;
    markingMode?: string;
}): OmrLayoutSpecInput {
    const mode = normalizeMarkingMode(opts.markingMode);
    const infoY = opts.qrInfoYMm ?? (mode === "AUTOMATIC" ? 64 : 62);
    return {
        totalQuestions: opts.totalQuestions,
        optionsCount: opts.optionsCount,
        gridStartYPage1Mm: opts.qrGridStartYPage1Mm,
        availHeightPage1Mm: opts.qrAvailHeightPage1Mm,
        infoYMm: infoY,
    };
}
