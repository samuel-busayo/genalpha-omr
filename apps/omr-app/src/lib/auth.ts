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

/**
 * Authenticates an OMR Examiner (or Campus Admin) against the school/campus.
 */
export async function loginExaminer(
    subdomain: string,
    identifier: string,
    password: string,
    onStatus?: (status: string) => void,
    campusId?: string
): Promise<{ success: boolean; examiner?: Examiner; error?: string; code?: string }> {
    const cleanSubdomain = (subdomain || "").trim().toLowerCase();
    const cleanIdentifier = (identifier || "").trim();
    const cleanPassword = (password || "").trim();
    const cleanCampusId = (campusId || "").trim();

    if (!cleanSubdomain || !cleanIdentifier || !cleanPassword) {
        return {
            success: false,
            error: "Please enter your Examiner Email / Code and Password.",
        };
    }

    const urls = deduplicateEndpointUrls([ENDPOINTS.auth, ENDPOINTS.authFallback]);
    let lastErrorMsg = "Network connection lost.";

    for (let attempt = 0; attempt < urls.length; attempt++) {
        const targetUrl = urls[attempt]!;
        try {
            onStatus?.(
                attempt === 0
                    ? "Authenticating examiner credentials..."
                    : "Connecting via portal gateway..."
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
                connectTimeout: attempt === 0 && urls.length > 1 ? 8000 : 15000,
            } as any);

            if (
                response.status === 401 ||
                response.status === 400 ||
                response.status === 403
            ) {
                const data = await response.json().catch(() => ({}));
                return {
                    success: false,
                    error: data.error || "Invalid Examiner ID/Email or password.",
                    code: data.code,
                };
            }

            const data = await response.json();
            if (!response.ok) {
                return { success: false, error: data.error || "Authentication failed." };
            }

            await dbSaveSession(data.examiner, data.token);
            await appendLocalAuditLog(data.examiner?.schoolId || null, data.examiner?.userId || null, "EXAMINER_SIGN_IN", {
                examinerCode: data.examiner?.examinerCode,
            });

            return { success: true, examiner: data.examiner };
        } catch (error: any) {
            console.warn(`[OMR-App] Auth attempt ${attempt + 1} error:`, error);
            lastErrorMsg = error?.message || "Connection timed out.";
        }
    }

    return {
        success: false,
        error: `Connection failed: ${lastErrorMsg}. Please check your internet connection.`,
    };
}

export async function fetchSchoolMetadata(
    subdomain: string,
    onStatus?: (status: string) => void
): Promise<{ success: boolean; config?: SchoolConfig; error?: string }> {
    const rawSub = (subdomain || "").trim().toLowerCase();
    const cleanSubdomain = rawSub.endsWith("-omr") ? rawSub.slice(0, -4) : rawSub;
    if (!cleanSubdomain) {
        return { success: false, error: "Please enter your School Subdomain / ID." };
    }

    const urls = deduplicateEndpointUrls([
        ENDPOINTS.provision(cleanSubdomain),
        ENDPOINTS.provisionFallback(cleanSubdomain),
    ]);
    let lastErrorMsg = "Unable to connect to server.";

    for (let attempt = 0; attempt < urls.length; attempt++) {
        const targetUrl = urls[attempt]!;
        try {
            onStatus?.(
                attempt === 0
                    ? "Connecting to GenAlpha OMR institution..."
                    : "Connecting via portal gateway..."
            );

            const response = await fetch(targetUrl, {
                method: "GET",
                connectTimeout: attempt === 0 && urls.length > 1 ? 8000 : 15000,
            } as any);

            if (response.status === 404) {
                return {
                    success: false,
                    error: `School "${cleanSubdomain}" was not found. Please verify your School Subdomain / ID.`,
                };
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
        error: `Cloud connection failed (${lastErrorMsg}). Please check your internet connection and try again.`,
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
