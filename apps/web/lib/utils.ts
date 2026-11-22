import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

export function hexToHsl(hex: string): string {
    let r = 0, g = 0, b = 0;
    if (hex.length === 4) {
        r = parseInt(hex.charAt(1) + hex.charAt(1), 16);
        g = parseInt(hex.charAt(2) + hex.charAt(2), 16);
        b = parseInt(hex.charAt(3) + hex.charAt(3), 16);
    } else if (hex.length === 7) {
        r = parseInt(hex.substring(1, 3), 16);
        g = parseInt(hex.substring(3, 5), 16);
        b = parseInt(hex.substring(5, 7), 16);
    }
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }
    return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

/**
 * Formats a student's name for lists/tables.
 * Accepts a single `fullName` string (or legacy `lastName, firstName, middleName` args).
 */
export function formatStudentListName(
    fullNameOrLast?: string | null,
    firstName?: string | null,
    middleName?: string | null
): string {
    if (firstName === undefined && middleName === undefined) {
        return (fullNameOrLast || "").trim() || "Candidate";
    }
    const ln = (fullNameOrLast || "").trim();
    const fnParts = (firstName || "").trim().split(/\s+/).filter(Boolean);
    const mnParts = (middleName || "").trim().split(/\s+/).filter(Boolean);

    const primaryFirst = fnParts[0] || "";
    const extraMiddle = [...fnParts.slice(1), ...mnParts];
    const middleInitials = extraMiddle
        .map((part) => {
            const clean = part.replace(/\./g, "");
            return clean ? `${clean.charAt(0).toUpperCase()}.` : "";
        })
        .filter(Boolean)
        .join(" ");

    const givenWithInitial = [primaryFirst, middleInitials].filter(Boolean).join(" ");
    if (ln && givenWithInitial) return `${ln}, ${givenWithInitial}`;
    return ln || givenWithInitial || "Candidate";
}

/**
 * Formats a student's unabbreviated full name.
 * Accepts a single `fullName` string (or legacy `lastName, firstName, middleName` args).
 */
export function formatStudentFullName(
    fullNameOrLast?: string | null,
    firstName?: string | null,
    middleName?: string | null
): string {
    if (firstName === undefined && middleName === undefined) {
        return (fullNameOrLast || "").trim() || "Candidate";
    }
    const ln = (fullNameOrLast || "").trim();
    const fn = (firstName || "").trim();
    const mn = (middleName || "").trim();
    const given = [fn, mn].filter(Boolean).join(" ");
    if (ln && given) return `${ln}, ${given}`;
    return ln || given || "Candidate";
}

export function formatOmrDuration(minutes?: number | null): string {
    const mins = Math.max(1, Number(minutes) || 60);
    if (mins >= 60) {
        const hrs = Math.floor(mins / 60);
        const rem = mins % 60;
        return rem > 0
            ? `${hrs}h ${rem}m (${mins} Mins)`
            : `${mins} Mins (${hrs} ${hrs === 1 ? "Hr" : "Hrs"})`;
    }
    return `${mins} Mins`;
}
