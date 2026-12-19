import { describe, expect, it } from "vitest";
import { getMenuThemePalette } from "../themeColors";

describe("getMenuThemePalette", () => {
    it("preserves custom school theme colors in light mode", () => {
        const light = getMenuThemePalette("#14532d", "#facc15", false);
        expect(light.primaryHex).toBe("#14532d");
        expect(light.secondaryHex).toBe("#facc15");
        expect(light.accentTextHex).toBe("#facc15");
        expect(light.ink).toBe("#ffffff");
        expect(light.secondaryInk).toBe("#0f172a");
    });

    it("overrides school colors with uniform dark slate & blue palette in dark mode", () => {
        const dark = getMenuThemePalette("#facc15", "#ef4444", true);
        expect(dark.primaryHex).toBe("#0f172a");
        expect(dark.secondaryHex).toBe("#2563eb");
        expect(dark.accentTextHex).toBe("#93c5fd");
        expect(dark.ink).toBe("#f8fafc");
        expect(dark.secondaryInk).toBe("#ffffff");
        expect(dark.border).toBe("#1e293b");
    });
});

