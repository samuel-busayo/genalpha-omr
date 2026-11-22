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
        isSharp: variance >= 32,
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
function buildAdaptiveDarkMask(luma: Uint8Array, width: number, height: number): Uint8Array {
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
    const thresholdFactor = 0.76; // Pixel dark if < 76% of local neighborhood mean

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
            if (luma[srcRow + x]! * count < sum * thresholdFactor && luma[srcRow + x]! < 165) {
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

/**
 * Detect the 4 corner A4 fiducial registration squares (10,10), (200,10), (10,287), (200,287 mm).
 */
export function detectSheetFiducials(
    luma: Uint8Array,
    width: number,
    height: number
): FiducialDetectionResult {
    const small = downscaleLuma(luma, width, height, 600);
    const mask = buildAdaptiveDarkMask(small.data, small.width, small.height);
    const blobs = extractFiducialCandidates(mask, small.width, small.height);

    if (blobs.length < 4) {
        return { corners: null, perspectiveScore: 0, confidence: 0 };
    }

    const W = small.width;
    const H = small.height;
    const pickNearestCornerCandidates = (tx: number, ty: number, qxMin: number, qxMax: number, qyMin: number, qyMax: number) =>
        blobs
            .filter((b) => b.cx >= qxMin && b.cx <= qxMax && b.cy >= qyMin && b.cy <= qyMax)
            .sort((a, b) => Math.hypot(a.cx - tx, a.cy - ty) - Math.hypot(b.cx - tx, b.cy - ty))
            .slice(0, 6);

    const tlPool = pickNearestCornerCandidates(0, 0, 0, W * 0.55, 0, H * 0.55);
    const trPool = pickNearestCornerCandidates(W, 0, W * 0.45, W, 0, H * 0.55);
    const blPool = pickNearestCornerCandidates(0, H, 0, W * 0.55, H * 0.45, H);
    const brPool = pickNearestCornerCandidates(W, H, W * 0.45, W, H * 0.45, H);

    if (!tlPool.length || !trPool.length || !blPool.length || !brPool.length) {
        return { corners: null, perspectiveScore: 0, confidence: 0 };
    }

    const A4_FIDUCIAL_RATIO = 190 / 277; // ~0.686

    let bestScore = -1;
    let bestQuad: [CandidateBlob, CandidateBlob, CandidateBlob, CandidateBlob] | null = null;

    for (const tl of tlPool) {
        for (const tr of trPool) {
            if (tr === tl || tr.cx <= tl.cx + W * 0.25) continue;
            for (const bl of blPool) {
                if (bl === tl || bl === tr || bl.cy <= tl.cy + H * 0.25) continue;
                for (const br of brPool) {
                    if (
                        br === tl ||
                        br === tr ||
                        br === bl ||
                        br.cx <= bl.cx + W * 0.25 ||
                        br.cy <= tr.cy + H * 0.25
                    ) {
                        continue;
                    }

                    // Area consistency among all 4 fiducial blocks
                    const areas = [tl.area, tr.area, bl.area, br.area];
                    const minArea = Math.min(...areas);
                    const maxArea = Math.max(...areas);
                    const areaConsistency = minArea / Math.max(1, maxArea);
                    if (areaConsistency < 0.35) continue;

                    // Shoelace quad area must cover substantial portion of sheet/frame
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
                    if (coverage < 0.16) continue;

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
                    if (parallelScore < 0.72) continue;

                    const diag1 = Math.hypot(br.cx - tl.cx, br.cy - tl.cy);
                    const diag2 = Math.hypot(bl.cx - tr.cx, bl.cy - tr.cy);
                    const diagScore = Math.min(diag1, diag2) / Math.max(1, diag1, diag2);

                    const aspect = avgW / Math.max(1, avgH);
                    const portraitFit = 1 - Math.min(1, Math.abs(aspect - A4_FIDUCIAL_RATIO) / 0.55);
                    const landscapeFit = 1 - Math.min(1, Math.abs(aspect - 1 / A4_FIDUCIAL_RATIO) / 0.55);
                    const aspectFit = Math.max(portraitFit, landscapeFit);
                    if (aspectFit < 0.25) continue;

                    const fillMean =
                        (tl.fillRatio + tr.fillRatio + bl.fillRatio + br.fillRatio) / 4;

                    const totalScore =
                        coverage * 2.2 +
                        areaConsistency * 1.4 +
                        parallelScore * 1.5 +
                        diagScore * 1.0 +
                        aspectFit * 1.3 +
                        fillMean * 0.6;

                    if (totalScore > bestScore) {
                        bestScore = totalScore;
                        bestQuad = [tl, tr, br, bl];
                    }
                }
            }
        }
    }

    if (!bestQuad) {
        return { corners: null, perspectiveScore: 0, confidence: 0 };
    }

    const invScale = 1 / small.scale;
    const estRadius = Math.max(
        ...bestQuad.map((b) => Math.max(b.maxX - b.minX, b.maxY - b.minY))
    ) * invScale * 0.65;

    const refined: SheetCorners = {
        topLeft: refineCentroidHighRes(
            luma,
            width,
            height,
            bestQuad[0].cx * invScale,
            bestQuad[0].cy * invScale,
            estRadius
        ),
        topRight: refineCentroidHighRes(
            luma,
            width,
            height,
            bestQuad[1].cx * invScale,
            bestQuad[1].cy * invScale,
            estRadius
        ),
        bottomRight: refineCentroidHighRes(
            luma,
            width,
            height,
            bestQuad[2].cx * invScale,
            bestQuad[2].cy * invScale,
            estRadius
        ),
        bottomLeft: refineCentroidHighRes(
            luma,
            width,
            height,
            bestQuad[3].cx * invScale,
            bestQuad[3].cy * invScale,
            estRadius
        ),
    };

    const perspectiveScore = perspectiveCorrectionService.calculatePerspectiveScore(refined);
    const confidence = Math.max(0, Math.min(1, bestScore / 7.2));

    return {
        corners: refined,
        perspectiveScore,
        confidence: Number(confidence.toFixed(3)),
    };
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
 * Normalize grayscale contrast of an RGBA crop using foreground/background luminance percentiles
 * so paper background sits near pure white (matching quiet-zone padding) under dim/uneven light.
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
    if (xEnd <= xStart || yEnd <= yStart) return;

    const hist = new Uint32Array(256);
    let total = 0;
    for (let y = yStart; y < yEnd; y++) {
        for (let x = xStart; x < xEnd; x++) {
            const p = (y * width + x) * 4;
            const lum = (data[p]! * 77 + data[p + 1]! * 150 + data[p + 2]! * 29) >> 8;
            hist[lum]!++;
            total++;
        }
    }
    if (total === 0) return;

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
    if (span < 28) return;

    for (let y = yStart; y < yEnd; y++) {
        for (let x = xStart; x < xEnd; x++) {
            const p = (y * width + x) * 4;
            const lum = (data[p]! * 77 + data[p + 1]! * 150 + data[p + 2]! * 29) >> 8;
            const norm = Math.max(0, Math.min(255, Math.round(((lum - lo) / span) * 255)));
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
 * Canonical header QR box coordinates (exact match to omr-sheet-pdf.ts top-right manifest box).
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

/**
 * Measure all answer bubbles across the warped 1260x1782 canonical A4 luma buffer
 * using the exact millimeter layout from @repo/omr-core.
 */
export function extractSheetBubblesFromWarpedLuma(
    warpedLuma: Uint8Array,
    spec: OmrLayoutSpecInput
): SheetBubbleExtractionResult {
    const pxMm = OMR_CANONICAL_PX_PER_MM;
    const { rows } = computeOmrBubbleCoordinatesMm({
        totalQuestions: spec.totalQuestions,
        optionsCount: spec.optionsCount,
        gridStartYPage1Mm: spec.gridStartYPage1Mm,
        availHeightPage1Mm: spec.availHeightPage1Mm,
        minRowPitchMm: spec.minRowPitchMm,
    });

    const readings: ScannedQuestionReading[] = [];
    const answers: Record<string, string[]> = {};
    const flaggedQuestions: number[] = [];
    let problemCount = 0;
    let confSum = 0;

    for (const row of rows) {
        const bubbleScores: ScannedBubbleScore[] = [];

        for (const b of row.bubbles) {
            const cxPx = b.cxMm * pxMm;
            const cyPx = b.cyMm * pxMm;
            const rPx = b.radiusMm * pxMm;

            // Inner circle (0.72 * radius) avoids printed 0.34mm border ring
            const innerR = Math.max(2.5, rPx * 0.72);
            const innerR2 = innerR * innerR;
            const ringMinR2 = (rPx * 1.18) ** 2;
            const ringMaxR2 = (rPx * 1.88) ** 2;

            const boxR = Math.ceil(rPx * 1.9);
            const x0 = Math.max(0, Math.floor(cxPx - boxR));
            const x1 = Math.min(OMR_CANONICAL_WIDTH_PX - 1, Math.ceil(cxPx + boxR));
            const y0 = Math.max(0, Math.floor(cyPx - boxR));
            const y1 = Math.min(OMR_CANONICAL_HEIGHT_PX - 1, Math.ceil(cyPx + boxR));

            const innerSamples: number[] = [];
            const ringSamples: number[] = [];

            for (let y = y0; y <= y1; y++) {
                const dy = y - cyPx;
                const dy2 = dy * dy;
                const rowOff = y * OMR_CANONICAL_WIDTH_PX;
                for (let x = x0; x <= x1; x++) {
                    const dx = x - cxPx;
                    const dist2 = dx * dx + dy2;
                    if (dist2 <= innerR2) {
                        innerSamples.push(warpedLuma[rowOff + x]!);
                    } else if (dist2 >= ringMinR2 && dist2 <= ringMaxR2) {
                        ringSamples.push(warpedLuma[rowOff + x]!);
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
            let innerSum = 0;
            // Threshold distinguishes heavy pen/pencil shade from light gray option hint letter
            const darkThreshold = Math.min(
                paperBaseline - 42,
                Math.round(paperBaseline * 0.72)
            );

            for (const lum of innerSamples) {
                innerSum += lum;
                if (lum <= darkThreshold) darkPixels++;
            }

            const nInner = Math.max(1, innerSamples.length);
            const inkFraction = darkPixels / nInner;
            const meanInner = innerSum / nInner;
            const darknessNorm = Math.max(
                0,
                Math.min(1, (paperBaseline - meanInner) / Math.max(45, paperBaseline - 28))
            );
            const fillScore = Math.max(
                0,
                Math.min(1, inkFraction * 0.62 + darknessNorm * 0.38)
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
            // Check for faint smudge below hard cutoff
            if (top1 - minRowFill >= 0.08 && top1 >= 0.2) {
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
