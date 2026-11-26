import { fetch } from "@tauri-apps/plugin-http";
import { ENDPOINTS, deduplicateEndpointUrls } from "./config";
import {
    appendLocalAuditLog,
    dbClearSchoolConfig,
    dbClearSession,
    dbGetSchoolConfig,
    dbGetSession,
    dbSaveSchoolConfig,
    dbSaveSession,
    dbSetOfflinePin,
    dbVerifyOfflinePin,
} from "./db";

export interface Examiner {
    id: string;
    userId: string;
    name: string;
    email: string;
    examinerCode: string;
    role: string;
    schoolName: string;
    schoolId: string;
    campusName?: string | null;
    schoolLogoUrl?: string | null;
}

export interface CampusOption {
    id: string;
    name: string;
    campusName: string;
}

export interface SchoolConfig {
    subdomain: string;
    name: string;
    logoUrl?: string;
    themePrimary?: string;
    themeSecondary?: string;
    /** True when the subdomain belongs to a multi-campus School Group. */
    isMultiCampus?: boolean;
    /** Active campuses of the group (multi-campus only). */
    campuses?: CampusOption[];
    /** Campus last used to sign in on this device (multi-campus only). */
    campusId?: string;
}

export function mergeSchoolConfig(
    previous: SchoolConfig | null,
    fresh: SchoolConfig
): SchoolConfig {
    if (!fresh.isMultiCampus) {
        const { campusId: _drop, ...rest } = fresh;
        return rest;
    }
    const keep =
        previous?.campusId && fresh.campuses?.some((c) => c.id === previous.campusId);
    return keep ? { ...fresh, campusId: previous!.campusId } : { ...fresh, campusId: undefined };
}

export async function getSchoolConfig(): Promise<SchoolConfig | null> {
    return dbGetSchoolConfig();
}

export async function saveSchoolConfig(config: SchoolConfig) {
    return dbSaveSchoolConfig(config);
}

export async function clearSchoolConfig() {
    return dbClearSchoolConfig();
}

export async function getStoredAuth(): Promise<{
    examiner: Examiner;
    token: string;
    hasOfflinePin: boolean;
} | null> {
    return dbGetSession();
}

export async function clearStoredAuth() {
    return dbClearSession();
}

export async function configureOfflineUnlockPin(userId: string, pin: string) {
    return dbSetOfflinePin(userId, pin);
}

export async function verifyOfflineUnlockPin(userId: string, pin: string) {
    return dbVerifyOfflinePin(userId, pin);
}

export function normalizeSubdomainInput(raw: string): string {
    let clean = (raw || "").trim().toLowerCase();
    if (!clean) return "";
    // Strip protocol and any path/query/hash if the user pasted a full portal URL
    clean = clean.replace(/^https?:\/\//i, "").split(/[/?#]/)[0] || "";
    // Strip trailing port (e.g. :3000)
    clean = clean.replace(/:\d+$/, "");
    // Strip leading www. when followed by a subdomain + domain
    clean = clean.replace(/^www\./, "");
    // Strip known root domains (e.g. honeyland.omrtech.app or honeyland.genalphaedtech.com -> honeyland)
    clean = clean.replace(
        /\.(?:omr\.)?(?:omrtech\.app|genalphaedtech\.com|genalphaomr\.com|omrportal\.(?:com|app|vercel\.app)|localhost)$/i,
        ""
    );
    // If still dotted (e.g. custom domain), take the leftmost subdomain label
    if (clean.includes(".")) {
        clean = clean.split(".")[0] || clean;
    }
    // Strip legacy -omr suffix and surrounding spaces/punctuation
    clean = clean.replace(/-omr$/i, "").replace(/[^a-z0-9-]/g, "");
    return clean;
}

/**
 * Authenticates an Authorized OMR Examiner against their school/campus.
 */
export async function loginExaminer(
    subdomain: string,
    identifier: string,
    password: string,
    onStatus?: (status: string) => void,
    campusId?: string
): Promise<{ success: boolean; examiner?: Examiner; error?: string; code?: string }> {
    const cleanSubdomain = normalizeSubdomainInput(subdomain);
    const cleanIdentifier = (identifier || "").trim();
    const cleanPassword = (password || "").trim();
    const cleanCampusId = (campusId || "").trim();

    if (!cleanSubdomain || !cleanIdentifier || !cleanPassword) {
        return {
            success: false,
            error: "Please enter your Examiner Email or ID and Password.",
        };
    }

    const urls = deduplicateEndpointUrls([ENDPOINTS.auth, ENDPOINTS.authFallback]);
    let lastErrorMsg = "Internet connection lost.";

    for (let attempt = 0; attempt < urls.length; attempt++) {
        const targetUrl = urls[attempt]!;
        try {
            onStatus?.(
                attempt === 0
                    ? "Signing you in..."
                    : "Connecting to your school..."
            );

            const response = await fetch(targetUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    subdomain: cleanSubdomain,
                    identifier: cleanIdentifier,
                    email: cleanIdentifier,
                    password: cleanPassword,
                    ...(cleanCampusId ? { campusId: cleanCampusId } : {}),
                }),
                connectTimeout: attempt === 0 && urls.length > 1 ? 4000 : 12000,
            } as any);

            if (
                response.status === 401 ||
                response.status === 400 ||
                response.status === 403
            ) {
                const data = await response.json().catch(() => ({}));
                return {
                    success: false,
                    error: data.error || "Wrong Examiner Email/ID or password.",
                    code: data.code,
                };
            }

            const data = await response.json();
            if (!response.ok) {
                return { success: false, error: data.error || "Could not sign in. Please try again." };
            }

            if (data.examiner?.role && data.examiner.role !== "EXAMINER") {
                return {
                    success: false,
                    error: "Access denied: Only Authorized Examiners can sign in to the OMR Mobile App. School Administrators and Directors should sign in on the Web Portal.",
                    code: "EXAMINER_ONLY",
                };
            }

            await dbSaveSession(data.examiner, data.token);
            appendLocalAuditLog(data.examiner?.schoolId || null, data.examiner?.userId || null, "EXAMINER_SIGN_IN", {
                examinerCode: data.examiner?.examinerCode,
            }).catch(() => {});

            return { success: true, examiner: data.examiner };
        } catch (error: any) {
            console.warn(`[OMR-App] Auth attempt ${attempt + 1} error:`, error);
            lastErrorMsg = error?.message || "Connection timed out.";
        }
    }

    return {
        success: false,
        error: `Could not connect: ${lastErrorMsg}. Please check your internet connection.`,
    };
}

export async function fetchSchoolMetadata(
    subdomain: string,
    onStatus?: (status: string) => void
): Promise<{ success: boolean; config?: SchoolConfig; error?: string }> {
    const cleanSubdomain = normalizeSubdomainInput(subdomain);
    if (!cleanSubdomain) {
        return { success: false, error: "Please enter your school code (subdomain)." };
    }

    const urls = deduplicateEndpointUrls([
        ENDPOINTS.provision(cleanSubdomain),
        ENDPOINTS.provisionFallback(cleanSubdomain),
    ]);
    let lastErrorMsg = "Unable to connect to the server.";

    for (let attempt = 0; attempt < urls.length; attempt++) {
        const targetUrl = urls[attempt]!;
        try {
            onStatus?.(
                attempt === 0
                    ? "Finding your school..."
                    : "Connecting to your school..."
            );

            const response = await fetch(targetUrl, {
                method: "GET",
                connectTimeout: attempt === 0 && urls.length > 1 ? 4000 : 12000,
            } as any);

            const contentType = (response.headers?.get?.("content-type") || "").toLowerCase();
            const isJson = contentType.includes("application/json");

            if (response.status === 404) {
                if (isJson) {
                    const errJson = await response.json().catch(() => ({}));
                    return {
                        success: false,
                        error:
                            errJson?.error ||
                            `School "${cleanSubdomain}" was not found. Please check your school code and try again.`,
                    };
                }
                // Non-JSON 404 (e.g. unreachable backend host) — try next fallback endpoint
                lastErrorMsg = "Server endpoint unavailable (404).";
                continue;
            }

            if (!isJson) {
                lastErrorMsg = `Unexpected response from server (${response.status}).`;
                continue;
            }

            const data = await response.json();
            if (!response.ok) {
                return { success: false, error: data.error || "School not found." };
            }

            return {
                success: true,
                config: {
                    subdomain: data.subdomain,
                    name: data.name,
                    logoUrl: data.logoUrl,
                    themePrimary: data.themePrimary,
                    themeSecondary: data.themeSecondary,
                    isMultiCampus: !!data.isMultiCampus,
                    campuses:
                        data.isMultiCampus && Array.isArray(data.campuses)
                            ? data.campuses
                            : undefined,
                },
            };
        } catch (err: any) {
            console.warn(`[OMR-App] Provisioning attempt ${attempt + 1} failed:`, err);
            lastErrorMsg = err?.message || "Connection timed out";
        }
    }

    return {
        success: false,
        error: `Could not connect (${lastErrorMsg}). Please check your internet connection and try again.`,
    };
}

export async function logSecurityEvent(
    user: { id: string; name: string; schoolId?: string },
    action: string,
    details: Record<string, any> = {}
) {
    await appendLocalAuditLog(user.schoolId || null, user.id, action, details);
    try {
        const stored = await getStoredAuth();
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (stored?.token) {
            headers.Authorization = `Bearer ${stored.token}`;
            headers["X-OMR-Token"] = stored.token;
        }
        await fetch(ENDPOINTS.logs, {
            method: "POST",
            headers,
            body: JSON.stringify({
                examinerId: user.id,
                examinerName: user.name,
                action,
                details,
            }),
            connectTimeout: 5000,
        } as any);
    } catch {
        // Ignore logging errors offline
    }
}
