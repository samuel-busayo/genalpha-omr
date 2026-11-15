import { normalizeMarkingMode } from "./barcode.js";
import type { MarkingMode } from "./types.js";

export interface OmrSheetQrMetadata {
    version: 1;
    examCode: string;
    markingMode: MarkingMode;
    totalQuestions?: number;
    optionsCount?: number;
    gridStartYPage1Mm?: number;
    availHeightPage1Mm?: number;
    infoYMm?: number;
    studentBarcode?: string;
}

/**
 * Encodes machine-readable sheet calibration metadata into a compact ASCII string
 * written to the Page 1 top-right QR matrix.
 */
export function encodeOmrSheetQrPayload(meta: Omit<OmrSheetQrMetadata, "version">): string {
    const modeTag = normalizeMarkingMode(meta.markingMode) === "AUTOMATIC" ? "A" : "M";
    const examCode = (meta.examCode || "OMR").trim().toUpperCase().replace(/\|/g, "-");
    const totalQ = Math.max(1, Math.round(meta.totalQuestions || 40));
    const opts = meta.optionsCount === 5 ? 5 : 4;
    const gridStartTenths = Math.round((meta.gridStartYPage1Mm ?? 109.4) * 10);
    const availHTenths = Math.round((meta.availHeightPage1Mm ?? 169.1) * 10);
    const infoYTenths = Math.round((meta.infoYMm ?? 56.7) * 10);
    const bc = (meta.studentBarcode || "").trim().toUpperCase().replace(/\|/g, "");

    return `GA1|${examCode}|${modeTag}|${totalQ}|${opts}|${gridStartTenths}|${availHTenths}|${infoYTenths}|${bc}`;
}

/**
 * Parses either structured `GA1|...` metadata QR payloads or legacy `EXAM:BARCODE` seed strings.
 */
export function decodeOmrSheetQrPayload(raw: string): OmrSheetQrMetadata | null {
    const trimmed = (raw || "").trim();
    if (!trimmed) return null;

    if (trimmed.startsWith("GA1|")) {
        const parts = trimmed.split("|");
        if (parts.length < 8) return null;
        const examCode = parts[1]?.trim().toUpperCase() || "";
        if (!examCode) return null;

        const markingMode: MarkingMode = parts[2] === "A" ? "AUTOMATIC" : "MANUAL";
        const totalQuestions = Number(parts[3]) || undefined;
        const optionsCount = Number(parts[4]) || undefined;
        const gridStartTenths = Number(parts[5]);
        const availHTenths = Number(parts[6]);
        const infoYTenths = Number(parts[7]);
        const studentBarcode = parts[8]?.trim().toUpperCase() || undefined;

        return {
            version: 1,
            examCode,
            markingMode,
            totalQuestions,
            optionsCount,
            gridStartYPage1Mm: Number.isFinite(gridStartTenths)
                ? gridStartTenths / 10
                : undefined,
            availHeightPage1Mm: Number.isFinite(availHTenths) ? availHTenths / 10 : undefined,
            infoYMm: Number.isFinite(infoYTenths) ? infoYTenths / 10 : undefined,
            studentBarcode,
        };
    }

    // Legacy fallback: "EXAMCODE:GA-..." or plain "EXAMCODE"
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx > 0) {
        const examCode = trimmed.slice(0, colonIdx).trim().toUpperCase();
        const barcode = trimmed.slice(colonIdx + 1).trim().toUpperCase();
        return {
            version: 1,
            examCode,
            markingMode: barcode ? "AUTOMATIC" : "MANUAL",
            studentBarcode: barcode || undefined,
        };
    }

    return {
        version: 1,
        examCode: trimmed.toUpperCase(),
        markingMode: "MANUAL",
    };
}

