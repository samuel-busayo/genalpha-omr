import { beforeEach, describe, expect, it, vi } from "vitest";

const {
    mockFetch,
    mockInvoke,
    mockDbSaveSession,
    mockDbUpsertSavedAccount,
    mockDbSaveOnboardingState,
    mockDbSaveSchoolConfig,
    mockDbGetSession,
} = vi.hoisted(() => ({
    mockFetch: vi.fn(),
    mockInvoke: vi.fn(),
    mockDbSaveSession: vi.fn(),
    mockDbUpsertSavedAccount: vi.fn(),
    mockDbSaveOnboardingState: vi.fn(),
    mockDbSaveSchoolConfig: vi.fn(),
    mockDbGetSession: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-http", () => ({
    fetch: mockFetch,
}));

vi.mock("@tauri-apps/api/core", () => ({
    invoke: mockInvoke,
}));

vi.mock("../db", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../db")>();
    return {
        ...actual,
        dbSaveSession: mockDbSaveSession,
        dbUpsertSavedAccount: mockDbUpsertSavedAccount,
        dbSaveOnboardingState: mockDbSaveOnboardingState,
        dbSaveSchoolConfig: mockDbSaveSchoolConfig,
        dbGetSession: mockDbGetSession,
        appendLocalAuditLog: vi.fn().mockResolvedValue(undefined),
    };
});

import {
    loginAppUser,
    normalizeAuthenticatedUser,
    normalizeSubdomainInput,
    registerSchoolInApp,
} from "../auth";
import {
    buildDirectTenantPortalUrl,
    openUrlInAppBrowser,
    openUrlInExternalBrowser,
    sanitizeDownloadFilename,
    saveDocumentInSuite,
} from "../inAppBrowser";
import { getContrastInk, isLightHexColor, normalizeHexColor } from "../themeColors";
import { computeOmrSheetScale } from "../../components/OmrSheetPreview";

describe("Unified GenAlpha OMR Ecosystem v0.1.1", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // Simulate window.fetch when running outside Tauri internals
        (globalThis as any).window = globalThis as any;
        (globalThis as any).window.__TAURI_INTERNALS__ = {};
        mockDbSaveSession.mockResolvedValue(undefined);
        mockDbUpsertSavedAccount.mockResolvedValue([]);
        mockDbSaveOnboardingState.mockResolvedValue(undefined);
        mockDbSaveSchoolConfig.mockResolvedValue(undefined);
    });

    it("normalizes institution subdomains across web portal URL formats", () => {
        expect(normalizeSubdomainInput("https://kingsway.omrtech.app/login")).toBe("kingsway");
        expect(normalizeSubdomainInput("honeyland.genalphaedtech.com")).toBe("honeyland");
        expect(normalizeSubdomainInput("grace-omr.localhost:3000")).toBe("grace");
    });

    it("normalizes multi-campus Director and Campus Admin user payloads", () => {
        const director = normalizeAuthenticatedUser(
            {
                id: "u-dir",
                name: "Dr. Ada Obi",
                email: "director@kingsway.edu",
                role: "DIRECTOR",
                schoolId: "grp-1",
                groupId: "grp-1",
                schoolName: "Kingsway Group",
                campuses: [
                    { id: "c-1", name: "Kingsway Group", campusName: "Main Campus" },
                    { id: "c-2", name: "Kingsway Group", campusName: "Lekki Annex" },
                ],
            },
            "kingsway"
        );
        expect(director.role).toBe("DIRECTOR");
        expect(director.campuses).toHaveLength(2);
        expect(director.activeCampusId).toBe("c-1");
        expect(director.subdomain).toBe("kingsway");
    });

    it("persists session & Facebook-style saved account only when saveLoginDetails is enabled", async () => {
        mockFetch.mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({
                token: "jwt-dir-token",
                user: {
                    id: "u-1",
                    userId: "u-1",
                    name: "Principal Grace",
                    email: "admin@grace.edu",
                    role: "ADMIN",
                    schoolId: "sch-1",
                    schoolName: "Grace Academy",
                    examinerCode: "ADMIN",
                    subdomain: "grace",
                },
            }),
        });

        const savedRes = await loginAppUser({
            subdomain: "grace",
            identifier: "admin@grace.edu",
            password: "Password!1",
            saveLoginDetails: true,
        });
        expect(savedRes.success).toBe(true);
        expect(mockDbSaveSession).toHaveBeenCalledWith(
            expect.objectContaining({ role: "ADMIN" }),
            "jwt-dir-token",
            true
        );
        expect(mockDbUpsertSavedAccount).toHaveBeenCalledTimes(1);

        vi.clearAllMocks();
        const volatileRes = await loginAppUser({
            subdomain: "grace",
            identifier: "admin@grace.edu",
            password: "Password!1",
            saveLoginDetails: false,
        });
        expect(volatileRes.success).toBe(true);
        expect(mockDbSaveSession).toHaveBeenCalledWith(
            expect.objectContaining({ role: "ADMIN" }),
            "jwt-dir-token",
            false
        );
        expect(mockDbUpsertSavedAccount).not.toHaveBeenCalled();
    });

    it("stores provisioned SchoolConfig after in-app registration and prepares login redirect", async () => {
        mockFetch.mockResolvedValue({
            ok: true,
            status: 201,
            json: async () => ({
                portalUrl: "https://apexschool.omrtech.app/login",
                schoolName: "Apex Academy",
                adminEmail: "owner@apex.edu",
                subdomain: "apexschool",
                campusType: "MULTI",
            }),
        });

        const res = await registerSchoolInApp({
            campusType: "MULTI",
            schoolName: "Apex Academy",
            subdomain: "apexschool",
            schoolEmail: "info@apex.edu",
            adminName: "Owner Name",
            adminRole: "School Director",
            email: "owner@apex.edu",
            password: "StrongPassword1!",
        });

        expect(res.success).toBe(true);
        expect(res.portalUrl).toBe("https://apexschool.omrtech.app/login");
        expect(mockDbSaveSchoolConfig).toHaveBeenCalledWith(
            expect.objectContaining({
                subdomain: "apexschool",
                isMultiCampus: true,
            })
        );
    });

    it("validates built-in browser URL schemes and builds tenant routes cleanly", async () => {
        await expect(openUrlInAppBrowser("javascript:alert(1)")).rejects.toThrow(
            /Only http:\/\/ and https:\/\//i
        );
        expect(buildDirectTenantPortalUrl("https://www.omrtech.app", "kings", "/admin/exams")).toBe(
            "https://kings.omrtech.app/admin/exams"
        );
        expect(
            buildDirectTenantPortalUrl("http://localhost:3000", "kings", "/director")
        ).toBe("http://kings.localhost:3000/director");
    });

    it("sanitizes filenames and invokes Tauri save_download_file in suite", async () => {
        expect(sanitizeDownloadFilename("../../evil/path:sheet?.pdf")).toBe("path_sheet_.pdf");
        mockInvoke.mockResolvedValue("C:\\Users\\Test\\Downloads\\GenAlphaOMR\\sheet.pdf");

        const result = await saveDocumentInSuite({
            filename: "sheet.pdf",
            mimeType: "application/pdf",
            dataBase64: btoa("%PDF-1.4 sample"),
        });

        expect(mockInvoke).toHaveBeenCalledWith("save_download_file", {
            filename: "sheet.pdf",
            dataBase64: expect.any(String),
        });
        expect(result.saved).toBe(true);
        expect(result.mode).toBe("desktop-downloads");
    });

    it("opens valid external browser links via Tauri opener command and computes readable theme contrast", async () => {
        mockInvoke.mockResolvedValueOnce(undefined);
        const ok = await openUrlInExternalBrowser("https://dammyk.omrtech.app/login");
        expect(ok).toBe(true);
        expect(mockInvoke).toHaveBeenCalledWith("open_external_url", {
            url: "https://dammyk.omrtech.app/login",
        });

        await expect(openUrlInExternalBrowser("ftp://invalid.host")).rejects.toThrow(
            /Only http:\/\/ and https:\/\//i
        );

        expect(normalizeHexColor("#60A5FA", "#141f52")).toBe("#60a5fa");
        expect(isLightHexColor("#ffd700")).toBe(true);
        expect(getContrastInk("#ffd700")).toBe("#0f172a");
        expect(isLightHexColor("#141f52")).toBe(false);
        expect(getContrastInk("#141f52")).toBe("#ffffff");
    });

    it("computes responsive mobile downscaling for A4 OMR sheet previews", () => {
        expect(computeOmrSheetScale(0)).toBe(1);
        expect(computeOmrSheetScale(900)).toBe(1);
        expect(computeOmrSheetScale(794)).toBe(1);
        expect(computeOmrSheetScale(360)).toBeCloseTo(360 / 794, 4);
        expect(computeOmrSheetScale(120)).toBe(0.32);
    });
});

