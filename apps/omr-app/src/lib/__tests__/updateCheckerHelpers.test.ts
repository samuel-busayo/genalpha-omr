import { describe, expect, it } from "vitest";
import {
    formatBytesMb,
    formatDownloadEta,
    formatDownloadSpeed,
    isNewerVersion,
} from "../../components/UpdateChecker";

describe("UpdateChecker resumable download helpers", () => {
    it("formats transfer speeds across B/s, KB/s, and MB/s cleanly", () => {
        expect(formatDownloadSpeed(0)).toBe("");
        expect(formatDownloadSpeed(-50)).toBe("");
        expect(formatDownloadSpeed(650)).toBe("650 B/s");
        expect(formatDownloadSpeed(45 * 1024)).toBe("45 KB/s");
        expect(formatDownloadSpeed(2.45 * 1024 * 1024)).toBe("2.5 MB/s");
    });

    it("formats download ETAs cleanly for seconds, minutes, and hours", () => {
        expect(formatDownloadEta(undefined)).toBe("");
        expect(formatDownloadEta(-1)).toBe("");
        expect(formatDownloadEta(0.4)).toBe("~1s left");
        expect(formatDownloadEta(28)).toBe("~28s left");
        expect(formatDownloadEta(125)).toBe("~2m 5s left");
        expect(formatDownloadEta(120)).toBe("~2m left");
        expect(formatDownloadEta(3720)).toBe("~1h 2m left");
    });

    it("formats byte sizes in megabytes", () => {
        expect(formatBytesMb(0)).toBe("0.0 MB");
        expect(formatBytesMb(10.5 * 1024 * 1024)).toBe("10.5 MB");
    });

    it("compares semantic release versions accurately including v0.1.5 -> v0.1.6", () => {
        expect(isNewerVersion("0.1.6", "0.1.5")).toBe(true);
        expect(isNewerVersion("v0.1.6", "0.1.5")).toBe(true);
        expect(isNewerVersion("0.1.6", "0.1.6")).toBe(false);
        expect(isNewerVersion("0.1.5", "0.1.6")).toBe(false);
        expect(isNewerVersion("0.2.0", "0.1.9")).toBe(true);
    });
});

