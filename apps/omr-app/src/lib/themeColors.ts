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

