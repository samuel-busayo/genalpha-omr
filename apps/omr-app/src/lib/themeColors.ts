export function normalizeHexColor(
    raw: string | null | undefined,
    fallback = "#141f52"
): string {
    const clean = String(raw || "").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
        return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`.toLowerCase();
    }
    return fallback;
}

export function hexToRgbTuple(hex: string): [number, number, number] {
    const norm = normalizeHexColor(hex, "#141f52").slice(1);
    return [
        parseInt(norm.slice(0, 2), 16),
        parseInt(norm.slice(2, 4), 16),
        parseInt(norm.slice(4, 6), 16),
    ];
}

export function getRelativeLuminance(hex: string): number {
    const [r, g, b] = hexToRgbTuple(hex).map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function isLightHexColor(hex: string): boolean {
    return getRelativeLuminance(hex) > 0.52;
}

export function getContrastInk(hex: string): string {
    return isLightHexColor(hex) ? "#0f172a" : "#ffffff";
}

export function hexWithAlpha(hex: string, alpha: number): string {
    const [r, g, b] = hexToRgbTuple(hex);
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

export interface MenuThemePalette {
    primaryHex: string;
    secondaryHex: string;
    accentTextHex: string;
    lightPrimary: boolean;
    ink: string;
    mutedInk: string;
    border: string;
    surfaceHover: string;
    secondaryInk: string;
}

/**
 * Resolves sidebar / mobile menu drawer colors.
 * In Dark Mode, custom school theme colors are overridden with a uniform dark
 * slate & blue palette so menus stay consistent across Admin, Director, and Examiner views.
 */
export function getMenuThemePalette(
    themePrimary?: string | null,
    themeSecondary?: string | null,
    isDark = false
): MenuThemePalette {
    if (isDark) {
        return {
            primaryHex: "#0f172a",
            secondaryHex: "#2563eb",
            accentTextHex: "#93c5fd",
            lightPrimary: false,
            ink: "#f8fafc",
            mutedInk: "rgba(203, 213, 225, 0.86)",
            border: "#1e293b",
            surfaceHover: "rgba(148, 163, 184, 0.14)",
            secondaryInk: "#ffffff",
        };
    }

    const primaryHex = normalizeHexColor(themePrimary, "#141f52");
    const secondaryHex = normalizeHexColor(themeSecondary, "#ffd700");
    const lightPrimary = isLightHexColor(primaryHex);
    return {
        primaryHex,
        secondaryHex,
        accentTextHex: secondaryHex,
        lightPrimary,
        ink: getContrastInk(primaryHex),
        mutedInk: lightPrimary ? "rgba(15, 23, 42, 0.72)" : "rgba(226, 232, 240, 0.86)",
        border: lightPrimary ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.14)",
        surfaceHover: lightPrimary ? "rgba(15, 23, 42, 0.08)" : "rgba(255, 255, 255, 0.12)",
        secondaryInk: getContrastInk(secondaryHex),
    };
}

