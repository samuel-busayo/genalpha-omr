import {
    A4_HEIGHT_MM,
    A4_WIDTH_MM,
    DEFAULT_MAX_OMR_ROW_PITCH_MM,
    DEFAULT_MIN_OMR_ROW_PITCH_MM,
    MAX_OMR_QUESTIONS,
    MIN_SINGLE_PAGE_ROW_PITCH_MM,
    OMR_FIDUCIAL_CENTERS_MM,
    OMR_FIDUCIAL_SIZE_MM,
    OMR_FOOTER_LIMIT_Y_MM,
    OMR_GRID_AVAIL_WIDTH_MM,
    OMR_GRID_LEFT_MM,
    OPTION_LETTERS,
} from "./constants.js";
import type { OmrSheetGeometrySpec } from "./types.js";

export interface OmrPdfGridLayout {
    columns: 1 | 2 | 3 | 4;
    rows: number;
    colWidth: number;
    colGap: number;
    rowPitch: number;
    bubbleRadius: number;
    bubbleStep: number;
    firstBubbleOffsetFromCellLeft: number;
    qNumberOffsetX: number;
    qFontSize: number;
    optFontSize: number;
}

export interface HtmlOmrGridVisualSpec {
    columns: 1 | 2 | 3 | 4;
    rows: number;
    gridGapClass: string;
    cellPaddingClass: string;
    questionTextClass: string;
    bubbleClass: string;
    bubbleGroupGapClass: string;
}

export interface OmrBubbleCenterMm {
    option: string;
    cxMm: number;
    cyMm: number;
    radiusMm: number;
}

export interface OmrQuestionRowCoordsMm {
    questionNumber: number;
    rowIndex: number;
    colIndex: number;
    cellXMm: number;
    cellYMm: number;
    rowPitchMm: number;
    bubbles: OmrBubbleCenterMm[];
}

export function clampOmrQuestionCount(rawCount: number): number {
    const numeric = Math.round(Number(rawCount) || 50);
    return Math.min(MAX_OMR_QUESTIONS, Math.max(1, numeric));
}

/**
 * Ensures up to MAX_OMR_QUESTIONS (100) fit cleanly on Page 1 even if a school's header wraps extra lines.
 */
export function computeEffectiveMinRowPitchMm(
    questionCount: number,
    availHeightMm: number,
    preferredMinRowPitchMm: number = DEFAULT_MIN_OMR_ROW_PITCH_MM
): number {
    const safeCount = Math.max(1, Math.floor(questionCount));
    const maxColsNeeded = safeCount <= 60 ? 3 : 4;
    const rowsInMaxCols = Math.ceil(safeCount / maxColsNeeded);
    if (rowsInMaxCols * preferredMinRowPitchMm <= availHeightMm) {
        return preferredMinRowPitchMm;
    }
    const fittedPitch = availHeightMm / Math.max(1, rowsInMaxCols);
    return Math.max(MIN_SINGLE_PAGE_ROW_PITCH_MM, Math.min(preferredMinRowPitchMm, fittedPitch));
}

/**
 * Computes canonical millimeter geometry landmarks for an A4 sheet given the computed Page 1 header height.
 */
export function buildStandardSheetGeometry(params: {
    headerHeightMm: number;
    totalQuestions: number;
    optionsCount: number;
}): OmrSheetGeometrySpec {
    const headerTopMm = 13.5;
    const headerHeightMm = Math.max(27, Number(params.headerHeightMm) || 27);
    const metaYMm = headerTopMm + headerHeightMm + 2.0;
    const metaHeightMm = 8.0;
    const infoYMm = metaYMm + metaHeightMm + 2.4;
    const infoHeightMm = 39.5;
    const gridBarYMm = infoYMm + infoHeightMm + 3.2;
    const gridStartYPage1Mm = gridBarYMm + 9.5;
    const availHeightPage1Mm = Math.max(20, OMR_FOOTER_LIMIT_Y_MM - gridStartYPage1Mm);
    const clampedQ = clampOmrQuestionCount(params.totalQuestions);
    const minRowPitchMm = computeEffectiveMinRowPitchMm(clampedQ, availHeightPage1Mm);

    const candX = 18;
    const candW = 65.5;
    const bcBoxX = candX + 3.0;
    const bcBoxY = infoYMm + 18.2;
    const bcBoxW = candW - 6.0;

    // v2 Unified 31mm Master QR centered horizontally at x=105mm (89.5..120.5mm)
    const unifiedQrBoxMm = {
        x: 89.5,
        y: Number((infoYMm + 1.8).toFixed(2)),
        w: 31.0,
        h: 31.0,
    };

    return {
        paperSize: "A4",
        pageWidthMm: A4_WIDTH_MM,
        pageHeightMm: A4_HEIGHT_MM,
        singlePageGuaranteed: clampedQ <= MAX_OMR_QUESTIONS,
        headerTopMm,
        headerHeightMm: Number(headerHeightMm.toFixed(2)),
        metaYMm: Number(metaYMm.toFixed(2)),
        infoYMm: Number(infoYMm.toFixed(2)),
        infoHeightMm,
        gridLeftMm: OMR_GRID_LEFT_MM,
        gridAvailWidthMm: OMR_GRID_AVAIL_WIDTH_MM,
        gridStartYPage1Mm: Number(gridStartYPage1Mm.toFixed(2)),
        availHeightPage1Mm: Number(availHeightPage1Mm.toFixed(2)),
        footerLimitYMm: OMR_FOOTER_LIMIT_Y_MM,
        minRowPitchMm: Number(minRowPitchMm.toFixed(3)),
        fiducialSizeMm: OMR_FIDUCIAL_SIZE_MM,
        fiducialsMm: {
            topLeft: { ...OMR_FIDUCIAL_CENTERS_MM.topLeft },
            topRight: { ...OMR_FIDUCIAL_CENTERS_MM.topRight },
            bottomLeft: { ...OMR_FIDUCIAL_CENTERS_MM.bottomLeft },
            bottomRight: { ...OMR_FIDUCIAL_CENTERS_MM.bottomRight },
        },
        barcodeBoxMm: {
            x: Number((bcBoxX + 4.5).toFixed(2)),
            y: Number((bcBoxY + 1.5).toFixed(2)),
            w: Number((bcBoxW - 9.0).toFixed(2)),
            h: 11.2,
        },
        qrBoxMm: unifiedQrBoxMm,
        unifiedQrBoxMm,
        layoutVersion: 2,
    };
}

/**
 * Selects optimal number of answer grid columns (1..4) for a question count
 * so sparse exams spread out while up to 100 questions fit on a single A4 page.
 */
export function chooseOmrGridColumns(
    questionCount: number,
    availHeightMm: number,
    minRowPitchMm: number = DEFAULT_MIN_OMR_ROW_PITCH_MM
): 1 | 2 | 3 | 4 {
    const count = Math.max(1, Math.floor(questionCount));
    let cols: 1 | 2 | 3 | 4;

    if (count <= 12) {
        cols = 1;
    } else if (count <= 32) {
        cols = 2;
    } else if (count <= 60) {
        cols = 3;
    } else {
        cols = 4;
    }

    const safeAvailHeight = Math.max(minRowPitchMm, availHeightMm);
    while (cols < 4 && Math.ceil(count / cols) * minRowPitchMm > safeAvailHeight) {
        cols = (cols + 1) as 1 | 2 | 3 | 4;
    }

    return cols;
}

export function computeOmrPdfPageCapacity(
    availHeightMm: number,
    minRowPitchMm: number = DEFAULT_MIN_OMR_ROW_PITCH_MM,
    maxColumns: 1 | 2 | 3 | 4 = 4
): number {
    const safeMinPitch = Math.max(4.5, minRowPitchMm);
    const maxRows = Math.max(1, Math.floor(Math.max(safeMinPitch, availHeightMm) / safeMinPitch));
    return maxRows * maxColumns;
}

/**
 * Computes exact millimeter geometry for an adaptive PDF OMR answer grid that automatically
 * occupies available horizontal and vertical page space without overlapping rows or footers.
 */
export function computeOmrPdfGridLayout(
    questionCount: number,
    availWidthMm: number,
    availHeightMm: number,
    optionCount: number,
    minRowPitchMm: number = DEFAULT_MIN_OMR_ROW_PITCH_MM
): OmrPdfGridLayout {
    const safeCount = Math.max(1, Math.floor(questionCount));
    const safeOptions = Math.max(2, Math.floor(optionCount));
    const safeWidth = Math.max(40, availWidthMm);
    const safeHeight = Math.max(10, availHeightMm);
    const effectiveMinPitch = computeEffectiveMinRowPitchMm(safeCount, safeHeight, minRowPitchMm);

    const columns = chooseOmrGridColumns(safeCount, safeHeight, effectiveMinPitch);
    const colGap = columns === 1 ? 0 : columns === 2 ? 6 : columns === 3 ? 4 : 2;
    const colWidth = (safeWidth - colGap * (columns - 1)) / columns;
    const rows = Math.max(1, Math.ceil(safeCount / columns));

    const rowPitch = Math.min(DEFAULT_MAX_OMR_ROW_PITCH_MM, safeHeight / rows);

    const labelWidth =
        columns === 1 ? 22 : columns === 2 ? 16 : columns === 3 ? 13.5 : 11.5;
    const rightPad =
        columns === 1 ? 8 : columns === 2 ? 4 : columns === 3 ? 2.2 : 1.2;
    const qNumberOffsetX = columns === 1 ? 4 : columns === 2 ? 2.5 : 1.3;

    const bubblesSpanWidth = Math.max(12, colWidth - labelWidth - rightPad);

    const maxRByHeight = Math.max(1.45, (rowPitch - 1.55) / 2);
    const minBubbleGap = columns <= 2 ? 2.2 : 1.0;
    const maxRByWidth = Math.max(
        1.45,
        (bubblesSpanWidth - (safeOptions - 1) * minBubbleGap) / (2 * safeOptions)
    );
    const preferredMaxR =
        columns === 1 ? 3.8 : columns === 2 ? 3.3 : columns === 3 ? 2.7 : 2.25;
    const bubbleRadius = Math.max(1.45, Math.min(preferredMaxR, maxRByHeight, maxRByWidth));

    const usableCenterSpan = Math.max(
        (safeOptions - 1) * (2 * bubbleRadius + 0.9),
        bubblesSpanWidth - 2 * bubbleRadius
    );
    const maxStepCap =
        columns === 1 ? 30 : columns === 2 ? 14 : columns === 3 ? 9 : 6.6;
    const naturalStep = safeOptions > 1 ? usableCenterSpan / (safeOptions - 1) : 0;
    const minStep = 2 * bubbleRadius + 0.95;
    const bubbleStep =
        safeOptions > 1 ? Math.max(minStep, Math.min(naturalStep, maxStepCap)) : 0;

    const rightmostCenter = colWidth - rightPad - bubbleRadius;
    const rawFirstOffset = rightmostCenter - (safeOptions - 1) * bubbleStep;
    const firstBubbleOffsetFromCellLeft = Math.max(labelWidth + bubbleRadius, rawFirstOffset);

    const qFontSize =
        columns === 1
            ? Math.min(11.5, Math.max(9.5, rowPitch * 0.6))
            : columns === 2
                ? Math.min(10.2, Math.max(8.4, rowPitch * 0.72))
                : columns === 3
                    ? Math.min(9.0, Math.max(7.6, rowPitch * 0.85))
                    : Math.min(8.2, Math.max(7.2, rowPitch * 1.05));

    const optFontSize = Math.max(5.8, Math.min(9.5, bubbleRadius * 2.85));

    return {
        columns,
        rows,
        colWidth,
        colGap,
        rowPitch,
        bubbleRadius,
        bubbleStep,
        firstBubbleOffsetFromCellLeft,
        qNumberOffsetX,
        qFontSize,
        optFontSize,
    };
}

/**
 * Computes exact (cxMm, cyMm, radiusMm) coordinates for every bubble printed on Page 1.
 * Used identically by both the PDF exporter and mobile computer-vision bubble sampler.
 */
export function computeOmrBubbleCoordinatesMm(params: {
    totalQuestions: number;
    optionsCount: number;
    gridLeftMm?: number;
    gridAvailWidthMm?: number;
    gridStartYPage1Mm?: number;
    availHeightPage1Mm?: number;
    minRowPitchMm?: number;
}): {
    layout: OmrPdfGridLayout;
    rows: OmrQuestionRowCoordsMm[];
} {
    const safeCount = clampOmrQuestionCount(params.totalQuestions);
    const safeOptions = params.optionsCount === 5 ? 5 : 4;
    const optionLetters = OPTION_LETTERS.slice(0, safeOptions);
    const gridLeftMm = params.gridLeftMm ?? OMR_GRID_LEFT_MM;
    const availWidthMm = params.gridAvailWidthMm ?? OMR_GRID_AVAIL_WIDTH_MM;
    const gridStartY = params.gridStartYPage1Mm ?? 109.4;
    const availHeightMm =
        params.availHeightPage1Mm ?? Math.max(20, OMR_FOOTER_LIMIT_Y_MM - gridStartY);
    const minRowPitchMm = params.minRowPitchMm ?? DEFAULT_MIN_OMR_ROW_PITCH_MM;

    const layout = computeOmrPdfGridLayout(
        safeCount,
        availWidthMm,
        availHeightMm,
        safeOptions,
        minRowPitchMm
    );

    const cyOffset = layout.rowPitch * 0.48;
    const rows: OmrQuestionRowCoordsMm[] = [];
    const safeRows = Math.max(1, layout.rows);

    for (let i = 0; i < safeCount; i++) {
        const qNum = i + 1;
        const colIndex = Math.floor(i / safeRows);
        const rowIndex = i % safeRows;
        const cellXMm = gridLeftMm + colIndex * (layout.colWidth + layout.colGap);
        const cellYMm = gridStartY + rowIndex * layout.rowPitch;
        const cyMm = cellYMm + cyOffset;

        const bubbles: OmrBubbleCenterMm[] = optionLetters.map((opt, optIdx) => ({
            option: opt,
            cxMm: cellXMm + layout.firstBubbleOffsetFromCellLeft + optIdx * layout.bubbleStep,
            cyMm,
            radiusMm: layout.bubbleRadius,
        }));

        rows.push({
            questionNumber: qNum,
            rowIndex,
            colIndex,
            cellXMm,
            cellYMm,
            rowPitchMm: layout.rowPitch,
            bubbles,
        });
    }

    return { layout, rows };
}

export function getHtmlOmrGridVisualSpec(questionCount: number): HtmlOmrGridVisualSpec {
    const safeCount = clampOmrQuestionCount(questionCount);
    const columns = chooseOmrGridColumns(safeCount, 156);
    const rows = Math.max(1, Math.ceil(safeCount / columns));

    if (columns === 1) {
        return {
            columns,
            rows,
            gridGapClass: "gap-x-6 gap-y-1.5",
            cellPaddingClass: "py-2 px-4",
            questionTextClass: "text-sm w-10",
            bubbleClass: "h-8 w-8 text-xs",
            bubbleGroupGapClass: "gap-4",
        };
    }

    if (columns === 2) {
        return {
            columns,
            rows,
            gridGapClass: "gap-x-6 gap-y-1",
            cellPaddingClass: "py-1.5 px-3",
            questionTextClass: "text-xs w-8",
            bubbleClass: "h-7 w-7 text-[11px]",
            bubbleGroupGapClass: "gap-2.5",
        };
    }

    if (columns === 3) {
        return {
            columns,
            rows,
            gridGapClass: "gap-x-4 gap-y-1",
            cellPaddingClass: "py-1 px-2",
            questionTextClass: "text-[11px] w-7",
            bubbleClass: "h-6 w-6 text-[10px]",
            bubbleGroupGapClass: "gap-2",
        };
    }

    return {
        columns,
        rows,
        gridGapClass: "gap-x-4 gap-y-0.5",
        cellPaddingClass: "py-1 px-1.5",
        questionTextClass: "text-[11px] w-6",
        bubbleClass: "h-5 w-5 text-[9px]",
        bubbleGroupGapClass: "gap-1.5",
    };
}

