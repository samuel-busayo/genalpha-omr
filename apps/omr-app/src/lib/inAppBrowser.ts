import { invoke } from "@tauri-apps/api/core";
import { getPortalBaseUrl } from "./config";
import { getRuntimePlatformSync } from "./runtimePlatform";

export interface AndroidNativeBridge {
    openInAppBrowser: (url: string, title: string) => void;
    openExternalBrowser?: (url: string) => void;
    downloadAndInstallUpdate?: (url: string, filename: string) => void;
    pauseUpdateDownload?: () => void;
    cancelUpdateDownload?: (url: string, filename: string) => void;
    getUpdateDownloadState?: (url: string, filename: string) => string;
    installDownloadedUpdate?: (filename: string) => boolean;
    cleanupStaleUpdates?: (currentVersion: string) => void;
    syncWindowInsets?: () => void;
    setSystemBarsTheme?: (isDark: Boolean) => void;
    saveBase64ToDownloads: (filename: string, mimeType: string, base64Data: string) => string;
}

declare global {
    interface Window {
        GenAlphaNative?: AndroidNativeBridge;
    }
}

export interface InAppDownloadResult {
    saved: boolean;
    path: string;
    filename: string;
    mode: "android-mediastore" | "desktop-downloads" | "web-anchor";
}

export interface WebFallbackModalRequest {
    url: string;
    title: string;
}

export const IN_APP_WEB_FALLBACK_EVENT = "genalpha-omr-inapp-web-fallback";

export function sanitizeDownloadFilename(rawName: string, fallback = "genalpha-omr-file.pdf"): string {
    const cleaned = String(rawName || "")
        .split(/[\\/]/)
        .pop()!
        .replace(/[^a-zA-Z0-9._ -]+/g, "_")
        .trim();
    return cleaned || fallback;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
        binary += String.fromCharCode(...sub);
    }
    return btoa(binary);
}

export async function blobToBase64(blob: Blob): Promise<string> {
    const buf = await blob.arrayBuffer();
    return arrayBufferToBase64(buf);
}

export function utf8ToBase64(text: string): string {
    const encoder = new TextEncoder();
    const bytes = encoder.encode(text);
    return arrayBufferToBase64(bytes.buffer as ArrayBuffer);
}

export function isTauriEnvironment(): boolean {
    return typeof window !== "undefined" && Boolean((window as any).__TAURI_INTERNALS__);
}

export async function openUrlInExternalBrowser(url: string): Promise<boolean> {
    const cleanUrl = String(url || "").trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
        throw new Error("Only http:// and https:// URLs can be opened.");
    }

    if (typeof window !== "undefined" && window.GenAlphaNative?.openExternalBrowser) {
        window.GenAlphaNative.openExternalBrowser(cleanUrl);
        return true;
    }

    if (isTauriEnvironment()) {
        try {
            await invoke("open_external_url", { url: cleanUrl });
            return true;
        } catch {
            try {
                const { openUrl } = await import("@tauri-apps/plugin-opener");
                await openUrl(cleanUrl);
                return true;
            } catch (err) {
                console.warn("[ExternalBrowser] Tauri open failed:", err);
            }
        }
    }

    if (typeof window !== "undefined") {
        window.open(cleanUrl, "_blank", "noopener,noreferrer");
        return true;
    }

    return false;
}

export async function openUrlInAppBrowser(url: string, title?: string): Promise<boolean> {
    const cleanUrl = String(url || "").trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
        throw new Error("Only http:// and https:// URLs are supported inside the built-in browser.");
    }
    const resolvedTitle = (title || "GenAlpha OMR Portal").trim();

    if (typeof window !== "undefined" && window.GenAlphaNative?.openInAppBrowser) {
        window.GenAlphaNative.openInAppBrowser(cleanUrl, resolvedTitle);
        return true;
    }

    if (isTauriEnvironment()) {
        try {
            await invoke("open_in_app_browser", {
                url: cleanUrl,
                title: resolvedTitle,
            });
            return true;
        } catch (err: any) {
            const msg = String(err || "");
            if (msg.includes("USE_MOBILE_NATIVE_BRIDGE") && window.GenAlphaNative?.openInAppBrowser) {
                window.GenAlphaNative.openInAppBrowser(cleanUrl, resolvedTitle);
                return true;
            }
            console.warn("[InAppBrowser] Desktop command error:", err);
        }
    }

    if (typeof window !== "undefined") {
        window.dispatchEvent(
            new CustomEvent<WebFallbackModalRequest>(IN_APP_WEB_FALLBACK_EVENT, {
                detail: { url: cleanUrl, title: resolvedTitle },
            })
        );
        return true;
    }

    return false;
}

export async function openPortalInAppBrowser(options: {
    token?: string | null;
    nextPath?: string;
    campusId?: string | null;
    subdomain?: string | null;
    title?: string;
    portalBaseUrl?: string;
}): Promise<boolean> {
    const baseUrl = (options.portalBaseUrl || getPortalBaseUrl()).replace(/\/+$/, "");
    const cleanNext =
        options.nextPath && options.nextPath.startsWith("/") ? options.nextPath : "/login";

    if (options.token) {
        try {
            const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http").catch(() => ({
                fetch: window.fetch.bind(window),
            }));
            const httpFetch = isTauriEnvironment() ? tauriFetch : window.fetch.bind(window);
            const res = await httpFetch(`${baseUrl}/api/omr/portal-handoff`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${options.token}`,
                    ...(options.campusId ? { "X-Omr-Campus-Id": options.campusId } : {}),
                },
                body: JSON.stringify({
                    nextPath: cleanNext,
                    campusId: options.campusId || undefined,
                }),
            });
            if (res.ok) {
                const payload = (await res.json()) as { handoffUrl?: string };
                if (payload?.handoffUrl) {
                    return openUrlInAppBrowser(payload.handoffUrl, options.title);
                }
            }
        } catch (err) {
            console.warn("[InAppBrowser] Portal handoff fallback to direct URL:", err);
        }
    }

    const fallbackUrl = options.subdomain
        ? buildDirectTenantPortalUrl(baseUrl, options.subdomain, cleanNext)
        : `${baseUrl}${cleanNext}`;
    return openUrlInAppBrowser(fallbackUrl, options.title);
}

export function buildDirectTenantPortalUrl(
    baseUrl: string,
    subdomain: string,
    nextPath = "/login"
): string {
    const cleanSub = String(subdomain || "").trim().toLowerCase();
    const cleanPath = nextPath.startsWith("/") ? nextPath : `/${nextPath}`;
    try {
        const parsed = new URL(baseUrl);
        if (parsed.hostname === "localhost" || parsed.hostname.endsWith(".localhost")) {
            return `${parsed.protocol}//${cleanSub}.localhost${parsed.port ? `:${parsed.port}` : ""}${cleanPath}`;
        }
        const bareHost = parsed.hostname.replace(/^www\./i, "");
        if (/omrtech\.app|genalphaedtech\.com|genalphaomr\.com/i.test(bareHost)) {
            return `https://${cleanSub}.${bareHost}${cleanPath}`;
        }
        return `${parsed.origin}${cleanPath}`;
    } catch {
        return `https://${cleanSub}.omrtech.app${cleanPath}`;
    }
}

export async function saveDocumentInSuite(options: {
    filename: string;
    mimeType?: string;
    dataBase64?: string;
    blob?: Blob;
    text?: string;
}): Promise<InAppDownloadResult> {
    const safeFilename = sanitizeDownloadFilename(options.filename);
    const mimeType = options.mimeType || "application/pdf";

    let base64 = options.dataBase64 || "";
    if (!base64 && options.blob) {
        base64 = await blobToBase64(options.blob);
    } else if (!base64 && options.text !== undefined) {
        base64 = utf8ToBase64(options.text);
    }
    if (!base64) {
        throw new Error("No document data supplied for saving.");
    }

    const platform = getRuntimePlatformSync();
    if (
        platform === "android" &&
        typeof window !== "undefined" &&
        window.GenAlphaNative?.saveBase64ToDownloads
    ) {
        const savedPath = window.GenAlphaNative.saveBase64ToDownloads(
            safeFilename,
            mimeType,
            base64
        );
        if (savedPath) {
            return {
                saved: true,
                path: savedPath,
                filename: safeFilename,
                mode: "android-mediastore",
            };
        }
    }

    if (isTauriEnvironment()) {
        const savedPath = await invoke<string>("save_download_file", {
            filename: safeFilename,
            dataBase64: base64,
        });
        return {
            saved: true,
            path: savedPath,
            filename: safeFilename,
            mode: "desktop-downloads",
        };
    }

    // Browser dev preview fallback
    const byteChars = atob(base64.includes(",") ? base64.split(",")[1]! : base64);
    const byteNums = new Uint8Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
        byteNums[i] = byteChars.charCodeAt(i);
    }
    const outBlob = options.blob || new Blob([byteNums], { type: mimeType });
    const objUrl = URL.createObjectURL(outBlob);
    const anchor = document.createElement("a");
    anchor.href = objUrl;
    anchor.download = safeFilename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 5000);

    return {
        saved: true,
        path: safeFilename,
        filename: safeFilename,
        mode: "web-anchor",
    };
}

