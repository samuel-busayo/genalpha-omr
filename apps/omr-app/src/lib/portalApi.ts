import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { ENDPOINTS } from "./config";
import { getStoredAuth } from "./auth";
import { isTauriEnvironment } from "./inAppBrowser";

export async function portalFetch<T = any>(
    path: string,
    options?: {
        method?: "GET" | "POST" | "PATCH" | "DELETE";
        body?: unknown;
        campusId?: string | null;
        token?: string | null;
    }
): Promise<T> {
    const stored = options?.token ? { token: options.token } : await getStoredAuth();
    const token = stored?.token;
    if (!token) {
        throw new Error("Your session has expired. Please sign in again.");
    }

    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    const url = new URL(ENDPOINTS.portalPath(cleanPath));
    if (options?.campusId) {
        url.searchParams.set("campusId", options.campusId);
    }

    const httpFetch = isTauriEnvironment() ? tauriFetch : window.fetch.bind(window);
    const res = await httpFetch(url.toString(), {
        method: options?.method || "GET",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            ...(options?.campusId ? { "X-Omr-Campus-Id": options.campusId } : {}),
        },
        ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
        connectTimeout: 15000,
    } as any);

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(json?.error || `Request failed (${res.status}).`);
    }
    return json as T;
}

