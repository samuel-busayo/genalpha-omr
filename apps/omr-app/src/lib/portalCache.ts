interface CacheEntry<T = any> {
    data: T;
    updatedAt: number;
}

const memoryCache = new Map<string, CacheEntry>();
const STORAGE_PREFIX = "genalpha_portal_swr_v1:";

let activeScopeUserId: string | null = null;

/**
 * Ensures stale-while-revalidate caches remain isolated per signed-in userId
 * while surviving fast logout -> same-user login cycles cleanly.
 */
export function ensurePortalCacheScope(userId: string | null | undefined): void {
    const clean = userId ? String(userId).trim() : null;
    if (clean && activeScopeUserId && activeScopeUserId !== clean) {
        clearPortalCache();
    }
    if (clean) activeScopeUserId = clean;
}

export function buildPortalCacheKey(
    roleScope: string,
    campusId: string | null | undefined,
    path: string
): string {
    return `${roleScope}:${campusId || "root"}:${path}`;
}

export function getCachedPortalData<T = any>(key: string): T | null {
    const mem = memoryCache.get(key);
    if (mem) return mem.data as T;

    if (typeof window !== "undefined" && window.localStorage) {
        try {
            const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
            if (raw) {
                const parsed = JSON.parse(raw) as CacheEntry<T>;
                if (parsed && parsed.data !== undefined) {
                    memoryCache.set(key, parsed);
                    return parsed.data;
                }
            }
        } catch {
            // Ignore malformed storage entry
        }
    }
    return null;
}

export function setCachedPortalData<T = any>(key: string, data: T): void {
    const entry: CacheEntry<T> = { data, updatedAt: Date.now() };
    memoryCache.set(key, entry);

    if (typeof window !== "undefined" && window.localStorage) {
        try {
            const serialized = JSON.stringify(entry);
            // Skip persisting huge blobs (>600KB) to localStorage so quota never blocks UI; memory cache still keeps them
            if (serialized.length <= 600_000) {
                window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, serialized);
            }
        } catch {
            // Ignore localStorage quota overflow
        }
    }
}

export function clearPortalCache(prefix?: string): void {
    if (!prefix) {
        memoryCache.clear();
        if (typeof window !== "undefined" && window.localStorage) {
            try {
                const keysToRemove: string[] = [];
                for (let i = 0; i < window.localStorage.length; i++) {
                    const k = window.localStorage.key(i);
                    if (k?.startsWith(STORAGE_PREFIX)) keysToRemove.push(k);
                }
                for (const k of keysToRemove) window.localStorage.removeItem(k);
            } catch {
                // Ignore storage cleanup error
            }
        }
        return;
    }

    for (const k of Array.from(memoryCache.keys())) {
        if (k.startsWith(prefix)) memoryCache.delete(k);
    }
    if (typeof window !== "undefined" && window.localStorage) {
        try {
            const keysToRemove: string[] = [];
            for (let i = 0; i < window.localStorage.length; i++) {
                const k = window.localStorage.key(i);
                if (k?.startsWith(`${STORAGE_PREFIX}${prefix}`)) keysToRemove.push(k);
            }
            for (const k of keysToRemove) window.localStorage.removeItem(k);
        } catch {
            // Ignore
        }
    }
}

