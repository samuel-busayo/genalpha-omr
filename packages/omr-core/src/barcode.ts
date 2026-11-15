import type { MarkingMode } from "./types.js";

/**
 * ISO/IEC 15417 Code-128 (Set B) Bar/Space Patterns (values 0..106).
 * Symbols 0..105 sum to 11 modules; Stop symbol 106 sums to 13 modules.
 */
export const CODE128_PATTERNS: readonly string[] = [
    "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
    "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
    "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
    "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
    "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
    "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
    "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
    "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
    "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
    "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
    "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

const START_A = 103;
const START_B = 104;
const START_C = 105;
const STOP_CODE = 106;

export interface BarcodeBar {
    x: number;
    w: number;
}

export interface EncodedBarcode {
    text: string;
    totalModules: number;
    quietZoneModules: number;
    bars: BarcodeBar[];
}

export function normalizeMarkingMode(mode?: string | null): MarkingMode {
    return mode?.toUpperCase() === "AUTOMATIC" ? "AUTOMATIC" : "MANUAL";
}

export function isValidStudentSheetBarcode(raw?: string | null): boolean {
    if (!raw) return false;
    return /^GA-[A-Z0-9]{1,6}-[A-F0-9]{8}$/.test(raw.trim().toUpperCase());
}

export function encodeCode128B(rawText: string, quietZoneModules = 10): EncodedBarcode {
    const cleanText = (rawText || "OMR-SHEET")
        .split("")
        .map((ch) => {
            const code = ch.charCodeAt(0);
            return code >= 32 && code <= 126 ? ch : "-";
        })
        .join("");

    const codes: number[] = [START_B];
    let checksum = START_B;

    for (let i = 0; i < cleanText.length; i++) {
        const val = cleanText.charCodeAt(i) - 32;
        codes.push(val);
        checksum += val * (i + 1);
    }

    codes.push(checksum % 103);
    codes.push(STOP_CODE);

    const bars: BarcodeBar[] = [];
    let cursor = quietZoneModules;

    for (const symbol of codes) {
        const pattern = CODE128_PATTERNS[symbol];
        if (!pattern) continue;
        for (let i = 0; i < pattern.length; i++) {
            const width = Number(pattern[i]);
            const isBar = i % 2 === 0;
            if (isBar && width > 0) {
                bars.push({ x: cursor, w: width });
            }
            cursor += width;
        }
    }

    return {
        text: cleanText,
        totalModules: cursor + quietZoneModules,
        quietZoneModules,
        bars,
    };
}

function matchPatternCode(runs: number[], moduleSum: number): number | null {
    const expectedTotal = runs.reduce((acc, v) => acc + v, 0);
    if (expectedTotal <= 0) return null;

    let bestCode = -1;
    let bestErr = Number.POSITIVE_INFINITY;

    const maxCode = moduleSum === 13 ? 106 : 105;
    const minCode = moduleSum === 13 ? 106 : 0;

    for (let code = minCode; code <= maxCode; code++) {
        const pat = CODE128_PATTERNS[code];
        if (!pat || pat.length !== runs.length) continue;

        let err = 0;
        for (let i = 0; i < runs.length; i++) {
            const observedMod = (runs[i]! / expectedTotal) * moduleSum;
            const targetMod = Number(pat[i]);
            const diff = Math.abs(observedMod - targetMod);
            if (diff > 0.72) {
                err = Number.POSITIVE_INFINITY;
                break;
            }
            err += diff * diff;
        }

        if (err < bestErr) {
            bestErr = err;
            bestCode = code;
        }
    }

    return bestCode >= 0 && bestErr < 1.1 ? bestCode : null;
}

/**
 * Pure TypeScript 1D Code-128 Set B scanline decoder used as a zero-dependency fallback
 * when photographic perspective/lighting softens barcode edges.
 */
export function decodeCode128Scanline(luminanceRow: ArrayLike<number>): string | null {
    const len = luminanceRow.length;
    if (len < 60) return null;

    let minL = 255;
    let maxL = 0;
    for (let i = 0; i < len; i++) {
        const v = luminanceRow[i]!;
        if (v < minL) minL = v;
        if (v > maxL) maxL = v;
    }
    if (maxL - minL < 35) return null;
    const threshold = minL + (maxL - minL) * 0.48;

    const runs: Array<{ isBlack: boolean; count: number }> = [];
    let currentBlack = luminanceRow[0]! < threshold;
    let count = 1;
    for (let i = 1; i < len; i++) {
        const isBlack = luminanceRow[i]! < threshold;
        if (isBlack === currentBlack) {
            count++;
        } else {
            runs.push({ isBlack, count });
            currentBlack = isBlack;
            count = 1;
        }
    }
    runs.push({ isBlack: currentBlack, count });

    for (let startIdx = 0; startIdx + 12 < runs.length; startIdx++) {
        if (!runs[startIdx]!.isBlack) continue;
        const startSlice = runs.slice(startIdx, startIdx + 6).map((r) => r.count);
        const startCode = matchPatternCode(startSlice, 11);
        if (startCode !== START_B && startCode !== START_A && startCode !== START_C) {
            continue;
        }

        const symbols: number[] = [startCode];
        let cursor = startIdx + 6;
        let foundStop = false;

        while (cursor + 6 <= runs.length && symbols.length < 48) {
            if (cursor + 7 <= runs.length) {
                const stopSlice = runs.slice(cursor, cursor + 7).map((r) => r.count);
                if (matchPatternCode(stopSlice, 13) === STOP_CODE) {
                    foundStop = true;
                    break;
                }
            }
            const charSlice = runs.slice(cursor, cursor + 6).map((r) => r.count);
            const code = matchPatternCode(charSlice, 11);
            if (code === null) break;
            symbols.push(code);
            cursor += 6;
        }

        if (!foundStop || symbols.length < 3) continue;

        const payloadSymbols = symbols.slice(1, -1);
        const checkDigit = symbols[symbols.length - 1]!;
        let computedCheck = startCode;
        for (let i = 0; i < payloadSymbols.length; i++) {
            computedCheck += payloadSymbols[i]! * (i + 1);
        }
        if (computedCheck % 103 !== checkDigit) continue;

        let activeSet: "A" | "B" | "C" =
            startCode === START_C ? "C" : startCode === START_A ? "A" : "B";
        let out = "";
        for (const val of payloadSymbols) {
            if (val === 99) {
                activeSet = "C";
                continue;
            }
            if (val === 100) {
                activeSet = "B";
                continue;
            }
            if (val === 101) {
                activeSet = "A";
                continue;
            }
            if (val >= 95) continue;
            if (activeSet === "C") {
                out += String(val).padStart(2, "0");
            } else {
                out += String.fromCharCode(val + 32);
            }
        }

        if (out.trim().length >= 3) {
            return out.trim();
        }
    }

    return null;
}

