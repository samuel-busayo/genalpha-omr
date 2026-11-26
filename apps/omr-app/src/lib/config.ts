/**
 * Centralized environment & runtime server configuration for GenAlpha OMR Mobile (Tauri v2).
 * Supports runtime server IP switching in development builds for Android phone/emulator testing
 * against a local Next.js portal without rebuilding the APK.
 */

const SERVER_OVERRIDE_STORAGE_KEY = "genalpha_omr_server_override_v1";

const DEFAULT_LAN_HOST_IP =
    (import.meta.env.VITE_DEV_LAN_IP as string) || "192.168.1.108";

const DEV_PORTAL = `http://${DEFAULT_LAN_HOST_IP}:3000`;
const DEV_API = `http://${DEFAULT_LAN_HOST_IP}:3000`;

const PROD_PORTAL = "https://www.omrtech.app";
const PROD_API = "https://www.omrtech.app";

export const IS_DEV_BUILD: boolean =
    Boolean(import.meta.env.DEV) ||
    String(import.meta.env.VITE_DEV_BUILD || "").toLowerCase() === "true";

export const RECOMMENDED_LAN_IP = DEFAULT_LAN_HOST_IP;

export interface ServerOverrideConfig {
    portalUrl?: string;
    apiUrl?: string;
}

export function normalizeServerOrigin(
    rawInput: string,
    defaultPort = 3000
): string {
    const trimmed = (rawInput || "").trim().replace(/\/+$/, "");
    if (!trimmed) return "";

    const hasProtocol = /^https?:\/\//i.test(trimmed);
    const withProtocol = hasProtocol ? trimmed : `http://${trimmed}`;

    try {
        const parsed = new URL(withProtocol);
        if (!hasProtocol && !parsed.port && parsed.protocol === "http:") {
            parsed.port = String(defaultPort);
        }
        return `${parsed.protocol}//${parsed.host}`;
    } catch {
        return withProtocol;
    }
}

export function getServerOverrides(): ServerOverrideConfig {
    if (typeof window === "undefined" || !window.localStorage) return {};
    try {
        const raw = window.localStorage.getItem(SERVER_OVERRIDE_STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as ServerOverrideConfig;
        return {
            portalUrl: parsed?.portalUrl
                ? normalizeServerOrigin(parsed.portalUrl)
                : undefined,
            apiUrl: parsed?.apiUrl ? normalizeServerOrigin(parsed.apiUrl) : undefined,
        };
    } catch {
        return {};
    }
}

export function saveServerOverrides(config: ServerOverrideConfig): void {
    if (typeof window === "undefined" || !window.localStorage) return;
    const portalUrl = config.portalUrl
        ? normalizeServerOrigin(config.portalUrl)
        : undefined;
    const apiUrl = config.apiUrl
        ? normalizeServerOrigin(config.apiUrl)
        : undefined;

    if (!portalUrl && !apiUrl) {
        window.localStorage.removeItem(SERVER_OVERRIDE_STORAGE_KEY);
        return;
    }

    window.localStorage.setItem(
        SERVER_OVERRIDE_STORAGE_KEY,
        JSON.stringify({ portalUrl, apiUrl })
    );
}

export function clearServerOverrides(): void {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.removeItem(SERVER_OVERRIDE_STORAGE_KEY);
}

export function getPortalBaseUrl(): string {
    const overrides = getServerOverrides();
    if (overrides.portalUrl) return overrides.portalUrl;

    const envPortal = (import.meta.env.VITE_PORTAL_BASE_URL as string)?.trim();
    if (envPortal) return normalizeServerOrigin(envPortal);

    return IS_DEV_BUILD ? DEV_PORTAL : PROD_PORTAL;
}

export function getApiBaseUrl(): string {
    const overrides = getServerOverrides();
    if (overrides.apiUrl) return overrides.apiUrl;
    if (overrides.portalUrl) return overrides.portalUrl;

    const envApi = (import.meta.env.VITE_API_BASE_URL as string)?.trim();
    if (envApi) return normalizeServerOrigin(envApi);

    return IS_DEV_BUILD ? DEV_API : PROD_API;
}

export function resolvePortalAssetUrl(url?: string | null): string | null {
    if (!url) return null;
    if (/^https?:\/\//i.test(url) || url.startsWith("data:") || url.startsWith("blob:")) {
        return url;
    }
    const base = getPortalBaseUrl().replace(/\/+$/, "");
    const cleanPath = url.startsWith("/") ? url : `/${url}`;
    return `${base}${cleanPath}`;
}

export function deduplicateEndpointUrls(urls: string[]): string[] {
    return Array.from(new Set(urls.filter((u) => typeof u === "string" && u.length > 0)));
}

/** Dynamic endpoint accessors respecting runtime dev localhost/IP overrides */
export const ENDPOINTS = {
    get auth() {
        return `${getApiBaseUrl()}/api/omr/auth`;
    },
    get authFallback() {
        return `${getPortalBaseUrl()}/api/omr/auth`;
    },
    provision(subdomain: string) {
        return `${getApiBaseUrl()}/api/omr/provision/${encodeURIComponent(subdomain)}`;
    },
    provisionFallback(subdomain: string) {
        return `${getPortalBaseUrl()}/api/omr/provision/${encodeURIComponent(subdomain)}`;
    },
    exams(schoolId: string) {
        return `${getApiBaseUrl()}/api/omr/exams?schoolId=${encodeURIComponent(schoolId)}`;
    },
    examsFallback(schoolId: string) {
        return `${getPortalBaseUrl()}/api/omr/exams?schoolId=${encodeURIComponent(schoolId)}`;
    },
    get resultsIngest() {
        return `${getApiBaseUrl()}/api/omr/results/ingest`;
    },
    get resultsIngestFallback() {
        return `${getPortalBaseUrl()}/api/omr/results/ingest`;
    },
    examinerHistory(examinerId: string, schoolId: string) {
        return `${getApiBaseUrl()}/api/omr/examiners/${encodeURIComponent(examinerId)}/history?schoolId=${encodeURIComponent(schoolId)}`;
    },
    examinerHistoryFallback(examinerId: string, schoolId: string) {
        return `${getPortalBaseUrl()}/api/omr/examiners/${encodeURIComponent(examinerId)}/history?schoolId=${encodeURIComponent(schoolId)}`;
    },
    examDetail(examId: string) {
        return `${getApiBaseUrl()}/api/omr/exams/${encodeURIComponent(examId)}`;
    },
    examComplete(examId: string) {
        return `${getApiBaseUrl()}/api/omr/exams/${encodeURIComponent(examId)}/complete`;
    },
    examCompleteFallback(examId: string) {
        return `${getPortalBaseUrl()}/api/omr/exams/${encodeURIComponent(examId)}/complete`;
    },
    get submissions() {
        return `${getApiBaseUrl()}/api/omr/results/ingest`;
    },
    studentHistory(id: string) {
        return `${getApiBaseUrl()}/api/omr/examiners/${encodeURIComponent(id)}/history`;
    },
    get logs() {
        return `${getApiBaseUrl()}/api/omr/logs`;
    },
    get version() {
        return `${getPortalBaseUrl()}/api/omr/version`;
    },
    get register() {
        return `${getPortalBaseUrl()}/api/auth/register`;
    },
    registerCheckSubdomain(subdomain: string) {
        return `${getPortalBaseUrl()}/api/auth/register?subdomain=${encodeURIComponent(subdomain)}`;
    },
    get portalHandoff() {
        return `${getPortalBaseUrl()}/api/omr/portal-handoff`;
    },
    portalPath(path: string) {
        const clean = path.startsWith("/") ? path : `/${path}`;
        return `${getPortalBaseUrl()}/api/omr/portal${clean}`;
    },
};

if (IS_DEV_BUILD) {
    console.info(
        `[OMR-App] DEV build → Portal: ${getPortalBaseUrl()} | API: ${getApiBaseUrl()}`
    );
}
