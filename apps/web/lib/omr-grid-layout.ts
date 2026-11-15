export {
    DEFAULT_MAX_OMR_ROW_PITCH_MM,
    DEFAULT_MIN_OMR_ROW_PITCH_MM,
    buildStandardSheetGeometry,
    chooseOmrGridColumns,
    clampOmrQuestionCount,
    computeEffectiveMinRowPitchMm,
    computeOmrBubbleCoordinatesMm,
    computeOmrPdfGridLayout,
    computeOmrPdfPageCapacity,
    getHtmlOmrGridVisualSpec,
} from "@repo/omr-core";
export type {
    HtmlOmrGridVisualSpec,
    OmrBubbleCenterMm,
    OmrPdfGridLayout,
    OmrQuestionRowCoordsMm,
} from "@repo/omr-core";
