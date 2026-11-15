/**
 * Canonical A4 PDF & OMR Engine Constants shared across Web, API, and Mobile App.
 */

export const OMR_ENGINE_VERSION = "0.0.1";

export const MIN_OMR_QUESTIONS = 5;
export const MAX_OMR_QUESTIONS = 100;

export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;

export const OMR_FIDUCIAL_SIZE_MM = 6;

export interface Point2D {
    x: number;
    y: number;
}

/**
 * Exact millimeter centers of the 4 black 6x6mm corner fiducial squares printed
 * at (9,9), (195,9), (9,282), (195,282) on every A4 sheet in omr-sheet-pdf.ts.
 */
export const OMR_FIDUCIAL_CENTERS_MM: Readonly<{
    topLeft: Point2D;
    topRight: Point2D;
    bottomLeft: Point2D;
    bottomRight: Point2D;
}> = {
    topLeft: { x: 12, y: 12 },
    topRight: { x: 198, y: 12 },
    bottomLeft: { x: 12, y: 285 },
    bottomRight: { x: 198, y: 285 },
};

export const OMR_GRID_LEFT_MM = 18;
export const OMR_GRID_AVAIL_WIDTH_MM = 174;
export const OMR_FOOTER_LIMIT_Y_MM = 278.5;
export const OMR_DEFAULT_CONT_START_Y_MM = 30.5;

export const DEFAULT_MIN_OMR_ROW_PITCH_MM = 5.85;
export const MIN_SINGLE_PAGE_ROW_PITCH_MM = 4.9;
export const DEFAULT_MAX_OMR_ROW_PITCH_MM = 28;

export const OPTION_LETTERS = ["A", "B", "C", "D", "E"] as const;

