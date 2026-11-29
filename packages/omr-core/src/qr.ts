import { normalizeMarkingMode } from "./barcode.js";
import type { MarkingMode } from "./types.js";

export interface OmrSheetQrMetadata {
    version: 1 | 2;
    kind?: "manifest" | "candidate" | "unified";
    examId?: string;
    examIdHash?: string;
    examCode: string;
    markingMode: MarkingMode;
    totalQuestions?: number;
    optionsCount?: number;
    gridStartYPage1Mm?: number;
    availHeightPage1Mm?: number;
    infoYMm?: number;
    studentBarcode?: string;
    studentIdentifier?: string;
}

/**
 * Computes a deterministic 6-character uppercase hex fingerprint from an exam ID
 * (pure JS FNV-1a so it runs identically in browsers, Tauri WebView, and Node).
 */
export function computeShortExamFingerprint(examId?: string | null): string {
    const clean = (examId || "").trim();
    if (!clean) return "";
    let hash = 0x811c9dc5;
    for (let i = 0; i < clean.length; i++) {
        hash ^= clean.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).toUpperCase().padStart(8, "0").slice(0, 6);
}

function toQrAlphanumericField(raw?: string | null): string {
    return (raw || "")
        .trim()
        .toUpperCase()
        .replace(/[^0-9A-Z $%+\-./:]/g, "-");
}

function buildExamCodePrefix(examCode: string): string {
    return (
        (examCode || "OMR")
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "")
            .slice(0, 6) || "OMR"
    );
}

/**
 * Encodes ALL exam + calibration + student identity fields into ONE compact pure-Alphanumeric
 * QR payload (`GA3*...`) for the large 31mm center QR code on v2 OMR sheets.
 *
 * Uses QR Alphanumeric mode (5.5 bits/char) so:
 * - Manual mode (~36 chars) fits QR Version 2-M (25x25 modules = ~1.11mm/module)
 * - Automatic mode (~57 chars) fits QR Version 3-M (29x29 modules = ~0.97mm/module)
 */
export function encodeOmrUnifiedQrPayload(meta: {
    examId?: string;
    examCode: string;
    markingMode: MarkingMode | string;
    totalQuestions?: number;
    optionsCount?: number;
    gridStartYPage1Mm?: number;
    studentBarcode?: string;
    studentIdentifier?: string;
}): string {
    const mode = normalizeMarkingMode(meta.markingMode);
    const modeTag = mode === "AUTOMATIC" ? "A" : "M";
    const examCode = toQrAlphanumericField(meta.examCode || "OMR");
    const totalQ = Math.max(1, Math.round(meta.totalQuestions || 50));
    const opts = meta.optionsCount === 5 ? 5 : 4;
    const gridStartTenths = Math.round((meta.gridStartYPage1Mm ?? 105.1) * 10);
    const examHash = computeShortExamFingerprint(meta.examId);

    const base = `GA3*${examCode}*${modeTag}*${totalQ}*${opts}*${gridStartTenths}*${examHash}`;
    if (mode !== "AUTOMATIC") {
        return base;
    }

    const rawBc = toQrAlphanumericField(meta.studentBarcode);
    const expectedPrefix = `GA-${buildExamCodePrefix(examCode)}-`;
    // Compress standard `GA-<PREFIX>-<8HEX>` down to `<8HEX>` to stay inside QR Version 3-M (<=64 chars)
    const compactBc =
        rawBc.startsWith(expectedPrefix) && /^[0-9A-F]{8}$/.test(rawBc.slice(expectedPrefix.length))
            ? rawBc.slice(expectedPrefix.length)
            : rawBc;
    const studentId = toQrAlphanumericField(meta.studentIdentifier);

    if (!compactBc && !studentId) return base;
    return `${base}*${compactBc}*${studentId}`;
}

/**
 * Legacy encoder: top-right manifest `GA1|...` payload (kept for backward compatibility / tests).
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
    const examId = (meta.examId || "").trim().replace(/\|/g, "");

    const base = `GA1|${examCode}|${modeTag}|${totalQ}|${opts}|${gridStartTenths}|${availHTenths}|${infoYTenths}|${bc}`;
    return examId ? `${base}|${examId}` : base;
}

/**
 * Legacy encoder: candidate square `GA2|...` payload (kept for backward compatibility / tests).
 */
export function encodeOmrCandidateQrPayload(meta: {
    examId?: string;
    examCode: string;
    studentIdentifier: string;
    studentBarcode?: string;
}): string {
    const examCode = (meta.examCode || "OMR").trim().toUpperCase().replace(/\|/g, "-");
    const studentId = (meta.studentIdentifier || "").trim().replace(/\|/g, "-");
    const bc = (meta.studentBarcode || "").trim().toUpperCase().replace(/\|/g, "");
    const examId = (meta.examId || "").trim().replace(/\|/g, "");
    const base = `GA2|${examCode}|${studentId}|${bc}`;
    return examId ? `${base}|${examId}` : base;
}

/**
 * Parses v2 unified `GA3*...`, legacy header `GA1|...`, legacy candidate `GA2|...`,
 * or `EXAM:BARCODE` QR strings.
 */
export function decodeOmrSheetQrPayload(raw: string): OmrSheetQrMetadata | null {
    const trimmed = (raw || "").trim();
    if (!trimmed) return null;

    if (trimmed.startsWith("GA3*")) {
        const parts = trimmed.split("*");
        if (parts.length < 7) return null;
        const examCode = parts[1]?.trim().toUpperCase() || "";
        if (!examCode) return null;

        const markingMode: MarkingMode = parts[2] === "A" ? "AUTOMATIC" : "MANUAL";
        const totalQuestions = Number(parts[3]) || undefined;
        const optionsCount = Number(parts[4]) || undefined;
        const gridStartTenths = Number(parts[5]);
        const gridStartYPage1Mm = Number.isFinite(gridStartTenths)
            ? gridStartTenths / 10
            : undefined;
        const availHeightPage1Mm =
            typeof gridStartYPage1Mm === "number"
                ? Number(Math.max(20, 278.5 - gridStartYPage1Mm).toFixed(2))
                : undefined;
        const examIdHash = parts[6]?.trim().toUpperCase() || undefined;
        const rawBc = parts[7]?.trim().toUpperCase() || "";
        const studentBarcode = rawBc
            ? /^[0-9A-F]{8}$/.test(rawBc)
                ? `GA-${buildExamCodePrefix(examCode)}-${rawBc}`
                : rawBc
            : undefined;
        const studentIdentifier = parts[8]?.trim() || undefined;

        return {
            version: 2,
            kind: "unified",
            examCode,
            ...(examIdHash ? { examIdHash } : {}),
            markingMode,
            totalQuestions,
            optionsCount,
            gridStartYPage1Mm,
            availHeightPage1Mm,
            ...(studentBarcode ? { studentBarcode } : {}),
            ...(studentIdentifier ? { studentIdentifier } : {}),
        };
    }

    if (trimmed.startsWith("GA2|")) {
        const parts = trimmed.split("|");
        if (parts.length < 3) return null;
        const examCode = parts[1]?.trim().toUpperCase() || "";
        const studentIdentifier = parts[2]?.trim() || undefined;
        const studentBarcode = parts[3]?.trim().toUpperCase() || undefined;
        const examId = parts[4]?.trim() || undefined;
        if (!examCode || (!studentIdentifier && !studentBarcode)) return null;

        return {
            version: 1,
            kind: "candidate",
            ...(examId ? { examId } : {}),
            examCode,
            markingMode: "AUTOMATIC",
            studentIdentifier,
            studentBarcode,
        };
    }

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
        const examId = parts[9]?.trim() || undefined;

        return {
            version: 1,
            kind: "manifest",
            ...(examId ? { examId } : {}),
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

    if (/^https?:\/\//i.test(trimmed)) {
        return {
            version: 1,
            examCode: "EXTERNAL-QR",
            markingMode: "MANUAL",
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
