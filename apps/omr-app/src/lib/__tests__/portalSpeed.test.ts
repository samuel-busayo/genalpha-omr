import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    buildPortalCacheKey,
    clearPortalCache,
    ensurePortalCacheScope,
    getCachedPortalData,
    setCachedPortalData,
} from "../portalCache";
import { portalFetch } from "../portalApi";

function createMockLocalStorage() {
    const store = new Map<string, string>();
    return {
        get length() {
            return store.size;
        },
        key(index: number) {
            return Array.from(store.keys())[index] ?? null;
        },
        getItem(key: string) {
            return store.get(key) ?? null;
        },
        setItem(key: string, value: string) {
            store.set(key, String(value));
        },
        removeItem(key: string) {
            store.delete(key);
        },
        clear() {
            store.clear();
        },
    };
}

vi.mock("@tauri-apps/plugin-http", () => ({
    fetch: vi.fn(),
}));

vi.mock("../inAppBrowser", () => ({
    isTauriEnvironment: () => false,
}));

vi.mock("../auth", () => ({
    getStoredAuth: vi.fn(async () => ({ token: "mock-session-token-123456" })),
}));

vi.mock("../config", () => ({
    ENDPOINTS: {
        portalPath: (p: string) => `https://omrtech.app/api/omr/portal${p}`,
    },
}));

describe("portalCache & portalApi performance helpers", () => {
    let mockStorage: ReturnType<typeof createMockLocalStorage>;
    let mockFetch: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        clearPortalCache();
        mockStorage = createMockLocalStorage();
        mockFetch = vi.fn();
        vi.stubGlobal("window", {
            localStorage: mockStorage,
            fetch: mockFetch,
        });
    });

    it("preserves cache on same-user re-login and clears it when another user signs in", () => {
        ensurePortalCacheScope("user-a");
        const key = buildPortalCacheKey("admin", "campus-1", "bootstrap");
        setCachedPortalData(key, { ok: true, count: 42 });

        // Fast logout -> same user re-login keeps SWR cache intact
        ensurePortalCacheScope("user-a");
        expect(getCachedPortalData<{ ok: boolean; count: number }>(key)).toEqual({
            ok: true,
            count: 42,
        });

        // Different user sign-in isolates & wipes prior user's cached portal snapshots
        ensurePortalCacheScope("user-b");
        expect(getCachedPortalData(key)).toBeNull();
    });

    it("deduplicates concurrent GET calls and runs POST mutations independently", async () => {
        mockFetch.mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ success: true, items: [1, 2, 3] }),
        });

        const [a, b, c] = await Promise.all([
            portalFetch("/admin/bootstrap", { campusId: "c1" }),
            portalFetch("/admin/bootstrap", { campusId: "c1" }),
            portalFetch("/admin/bootstrap", { campusId: "c1" }),
        ]);

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(a).toEqual({ success: true, items: [1, 2, 3] });
        expect(b).toEqual(a);
        expect(c).toEqual(a);

        // Once settled, subsequent GET issues a fresh fetch
        await portalFetch("/admin/bootstrap", { campusId: "c1" });
        expect(mockFetch).toHaveBeenCalledTimes(2);

        // Concurrent POST mutations must never be coalesced
        await Promise.all([
            portalFetch("/admin/exams", { method: "POST", body: { title: "A" } }),
            portalFetch("/admin/exams", { method: "POST", body: { title: "B" } }),
        ]);
        expect(mockFetch).toHaveBeenCalledTimes(4);
    });
});

