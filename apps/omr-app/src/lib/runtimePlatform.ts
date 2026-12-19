import pkg from "../../package.json";

export type AppPlatform = "android" | "ios" | "windows" | "macos" | "linux" | "web";

export const APP_VERSION: string = String(pkg.version || "0.1.8").trim();

export interface AppRuntimeInfo {
    version: string;
    platform: AppPlatform;
    isDesktop: boolean;
}

function inferPlatformFromUserAgent(): { platform: AppPlatform; isDesktop: boolean } {
    if (typeof navigator === "undefined") {
        return { platform: "web", isDesktop: false };
    }
    const ua = navigator.userAgent || "";
    if (/iPad|iPhone|iPod/i.test(ua)) {
        return { platform: "ios", isDesktop: false };
    }
    if (/Android/i.test(ua)) {
        return { platform: "android", isDesktop: false };
    }
    if (/Windows/i.test(ua)) {
        return { platform: "windows", isDesktop: true };
    }
    if (/Macintosh|Mac OS X/i.test(ua)) {
        return { platform: "macos", isDesktop: true };
    }
    if (/Linux/i.test(ua)) {
        return { platform: "linux", isDesktop: true };
    }
    return { platform: "web", isDesktop: false };
}

export function getRuntimePlatformSync(): AppPlatform {
    return inferPlatformFromUserAgent().platform;
}

let cachedRuntimePromise: Promise<AppRuntimeInfo> | null = null;

/**
 * Resolves the active Tauri runtime platform (`windows`, `android`, `ios`, etc.)
 * with safe User-Agent fallback for browser/test environments.
 */
export async function getAppRuntimeInfo(): Promise<AppRuntimeInfo> {
    if (cachedRuntimePromise) return cachedRuntimePromise;

    cachedRuntimePromise = (async () => {
        const fallback = inferPlatformFromUserAgent();
        try {
            const { invoke } = await import("@tauri-apps/api/core");
            const raw = await invoke<{
                version?: string;
                platform?: string;
                isDesktop?: boolean;
            }>("get_app_runtime_info");

            const normalizedPlatform = normalizeRuntimePlatform(
                raw?.platform,
                fallback.platform
            );
            const isDesktop =
                typeof raw?.isDesktop === "boolean"
                    ? raw.isDesktop
                    : normalizedPlatform === "windows" ||
                    normalizedPlatform === "macos" ||
                    normalizedPlatform === "linux";

            return {
                version: raw?.version || APP_VERSION,
                platform: normalizedPlatform,
                isDesktop,
            };
        } catch {
            return {
                version: APP_VERSION,
                platform: fallback.platform,
                isDesktop: fallback.isDesktop,
            };
        }
    })();

    return cachedRuntimePromise;
}

function normalizeRuntimePlatform(
    raw: string | undefined,
    fallback: AppPlatform
): AppPlatform {
    const val = (raw || "").trim().toLowerCase();
    if (
        val === "android" ||
        val === "ios" ||
        val === "windows" ||
        val === "macos" ||
        val === "linux" ||
        val === "web"
    ) {
        return val;
    }
    if (val === "mobile-preview") {
        return fallback;
    }
    return fallback;
}

