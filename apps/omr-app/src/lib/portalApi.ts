import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { ENDPOINTS } from "./config";
import { getStoredAuth } from "./auth";
import { isTauriEnvironment } from "./inAppBrowser";

const inFlightGetRequests = new Map<string, Promise<unknown>>();

export async function portalFetch<T = any>(
    path: string,
    options?: {
        method?: "GET" | "POST" | "PATCH" | "DELETE";
        body?: unknown;
        campusId?: string | null;
        token?: string | null;
        timeoutMs?: number;
    }
): Promise<T> {
    const method = options?.method || "GET";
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

    const executeRequest = async (): Promise<T> => {
        const httpFetch = isTauriEnvironment() ? tauriFetch : window.fetch.bind(window);
        const res = await httpFetch(url.toString(), {
            method,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
                ...(options?.campusId ? { "X-Omr-Campus-Id": options.campusId } : {}),
            },
            ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
            connectTimeout: options?.timeoutMs ?? 15000,
        } as any);

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(json?.error || `Request failed (${res.status}).`);
        }
        return json as T;
    };

    if (method === "GET") {
        const dedupeKey = `${token.slice(-12)}:${url.toString()}`;
        const existing = inFlightGetRequests.get(dedupeKey);
        if (existing) return existing as Promise<T>;

        const pending = executeRequest().finally(() => {
            inFlightGetRequests.delete(dedupeKey);
        });
        inFlightGetRequests.set(dedupeKey, pending);
        return pending;
    }

    return executeRequest();
}
