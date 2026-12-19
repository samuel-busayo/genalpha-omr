import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { ENDPOINTS, deduplicateEndpointUrls } from "./config";
import {
    appendLocalAuditLog,
    dbClearSchoolConfig,
    dbClearSession,
    dbGetOnboardingState,
    dbGetSavedAccounts,
    dbGetSchoolConfig,
    dbGetSession,
    dbRemoveSavedAccount,
    dbSaveOnboardingState,
    dbSaveSchoolConfig,
    dbSaveSession,
    dbSetOfflinePin,
    dbUpsertSavedAccount,
    dbVerifyOfflinePin,
} from "./db";
import { isTauriEnvironment } from "./inAppBrowser";
import { ensurePortalCacheScope } from "./portalCache";

export type AppUserRole = "EXAMINER" | "ADMIN" | "DIRECTOR" | "SUPERADMIN";

export interface CampusOption {
    id: string;
    name: string;
    campusName: string;
}

export interface Examiner {
    id: string;
    userId: string;
    name: string;
    email: string;
    examinerCode: string;
    role: string;
    schoolName: string;
    schoolId: string;
    groupId?: string | null;
    subdomain?: string;
    campusName?: string | null;
    schoolLogoUrl?: string | null;
    themePrimary?: string | null;
    themeSecondary?: string | null;
    campuses?: CampusOption[];
    activeCampusId?: string | null;
}

export type AppUserSession = Examiner;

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

export interface OnboardingState {
    completed: boolean;
    persona?: "EXAMINER" | "OWNER";
    ownerType?: "NEW" | "EXISTING";
    lastSubdomain?: string;
}

export interface SavedAccountRecord {
    userId: string;
    email: string;
    name: string;
    role: string;
    examinerCode: string;
    schoolId: string;
    groupId?: string | null;
    schoolName: string;
    subdomain: string;
    campusName?: string | null;
    schoolLogoUrl?: string | null;
    themePrimary?: string | null;
    themeSecondary?: string | null;
    campuses?: CampusOption[];
    token: string;
    savedAt: string;
}

export interface RegisterSchoolInput {
    campusType: "SINGLE" | "MULTI";
    schoolName: string;
    subdomain: string;
    schoolEmail: string;
    adminName: string;
    adminRole: string;
    email: string;
    password: string;
}

export interface RegisterSchoolResult {
    success: boolean;
    portalUrl?: string;
    schoolName?: string;
    adminEmail?: string;
    subdomain?: string;
    campusType?: "SINGLE" | "MULTI";
    error?: string;
}

function getHttpClient() {
    return isTauriEnvironment() ? tauriFetch : window.fetch.bind(window);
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

export async function getOnboardingState(): Promise<OnboardingState> {
    return dbGetOnboardingState();
}

export async function saveOnboardingState(state: OnboardingState): Promise<void> {
    return dbSaveOnboardingState(state);
}

export async function getSavedAccounts(): Promise<SavedAccountRecord[]> {
    return dbGetSavedAccounts();
}

export async function removeSavedAccount(
    userId: string,
    schoolId?: string
): Promise<SavedAccountRecord[]> {
    return dbRemoveSavedAccount(userId, schoolId);
}

export const BRAND_CACHE_STORAGE_KEY = "genalpha_omr_brand_v1";

export function syncLocalBrandSnapshot(
    themePrimary?: string | null,
    themeSecondary?: string | null,
    clearIfEmpty = false
): void {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
        const primary = String(themePrimary || "").trim();
        const secondary = String(themeSecondary || "").trim();
        if (!primary && !secondary) {
            if (clearIfEmpty) {
                window.localStorage.removeItem(BRAND_CACHE_STORAGE_KEY);
            }
            return;
        }
        window.localStorage.setItem(
            BRAND_CACHE_STORAGE_KEY,
            JSON.stringify({
                themePrimary: primary || null,
                themeSecondary: secondary || null,
            })
        );
    } catch {
        // Ignore storage write failure in restricted webviews
    }
}

export async function getSchoolConfig(): Promise<SchoolConfig | null> {
    return dbGetSchoolConfig();
}

export async function saveSchoolConfig(config: SchoolConfig) {
    syncLocalBrandSnapshot(config.themePrimary, config.themeSecondary);
    return dbSaveSchoolConfig(config);
}

export async function clearSchoolConfig() {
    syncLocalBrandSnapshot(null, null, true);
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
    clean = clean.replace(/^https?:\/\//i, "").split(/[/?#]/)[0] || "";
    clean = clean.replace(/:\d+$/, "");
    clean = clean.replace(/^www\./, "");
    clean = clean.replace(
        /\.(?:omr\.)?(?:omrtech\.app|genalphaedtech\.com|genalphaomr\.com|omrportal\.(?:com|app|vercel\.app)|localhost)$/i,
        ""
    );
    if (clean.includes(".")) {
        clean = clean.split(".")[0] || clean;
    }
    clean = clean.replace(/-omr$/i, "").replace(/[^a-z0-9-]/g, "");
    return clean;
}

export function normalizeAuthenticatedUser(raw: any, fallbackSubdomain: string): AppUserSession {
    return {
        id: String(raw?.id || raw?.userId || ""),
        userId: String(raw?.userId || raw?.id || ""),
        name: String(raw?.name || "Portal User"),
        email: String(raw?.email || ""),
        examinerCode: String(raw?.examinerCode || raw?.role || "USER"),
        role: String(raw?.role || "EXAMINER").toUpperCase(),
        schoolName: String(raw?.schoolName || "GenAlpha OMR School"),
        schoolId: String(raw?.schoolId || ""),
        groupId: raw?.groupId ? String(raw.groupId) : null,
        subdomain: raw?.subdomain ? String(raw.subdomain) : fallbackSubdomain,
        campusName: raw?.campusName ? String(raw.campusName) : null,
        schoolLogoUrl: raw?.schoolLogoUrl ? String(raw.schoolLogoUrl) : null,
        themePrimary: raw?.themePrimary ? String(raw.themePrimary) : null,
        themeSecondary: raw?.themeSecondary ? String(raw.themeSecondary) : null,
        campuses: Array.isArray(raw?.campuses) ? raw.campuses : undefined,
        activeCampusId:
            Array.isArray(raw?.campuses) && raw.campuses.length > 0
                ? String(raw.campuses[0].id)
                : raw?.schoolId || null,
    };
}

export async function loginAppUser(options: {
    subdomain: string;
    identifier: string;
    password: string;
    campusId?: string;
    saveLoginDetails?: boolean;
    onStatus?: (status: string) => void;
}): Promise<{
    success: boolean;
    user?: AppUserSession;
    examiner?: Examiner;
    token?: string;
    error?: string;
    code?: string;
}> {
    const cleanSubdomain = normalizeSubdomainInput(options.subdomain);
    const cleanIdentifier = (options.identifier || "").trim();
    const cleanPassword = (options.password || "").trim();
    const cleanCampusId = (options.campusId || "").trim();
    const saveLoginDetails = options.saveLoginDetails !== false;

    if (!cleanSubdomain || !cleanIdentifier || !cleanPassword) {
        return {
            success: false,
            error: "Please enter your Email or ID and Password.",
        };
    }

    const httpFetch = getHttpClient();
    const urls = deduplicateEndpointUrls([ENDPOINTS.auth, ENDPOINTS.authFallback]);
    let lastErrorMsg = "Internet connection lost.";

    for (let attempt = 0; attempt < urls.length; attempt++) {
        const targetUrl = urls[attempt]!;
        try {
            options.onStatus?.(
                attempt === 0 ? "Signing you in..." : "Connecting to your school..."
            );

            const response = await httpFetch(targetUrl, {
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

            if (response.status === 401 || response.status === 400 || response.status === 403) {
                const data = await response.json().catch(() => ({}));
                return {
                    success: false,
                    error: data.error || "Invalid credentials or access denied.",
                    code: data.code,
                };
            }

            const data = await response.json();
            if (!response.ok) {
                return { success: false, error: data.error || "Could not sign in. Please try again." };
            }

            const rawProfile = data.user || data.examiner;
            const user = normalizeAuthenticatedUser(rawProfile, cleanSubdomain);
            ensurePortalCacheScope(user.userId);
            syncLocalBrandSnapshot(user.themePrimary, user.themeSecondary);

            await Promise.all([
                dbSaveSession(user, data.token, saveLoginDetails),
                saveLoginDetails && data.token
                    ? dbUpsertSavedAccount({
                          userId: user.userId,
                          email: user.email,
                          name: user.name,
                          role: user.role,
                          examinerCode: user.examinerCode,
                          schoolId: user.schoolId,
                          groupId: user.groupId || null,
                          schoolName: user.schoolName,
                          subdomain: user.subdomain || cleanSubdomain,
                          campusName: user.campusName || null,
                          schoolLogoUrl: user.schoolLogoUrl || null,
                          themePrimary: user.themePrimary || null,
                          themeSecondary: user.themeSecondary || null,
                          campuses: user.campuses,
                          token: data.token,
                          savedAt: new Date().toISOString(),
                      }).catch(() => {})
                    : Promise.resolve(),
                dbSaveOnboardingState({
                    completed: true,
                    persona: user.role === "EXAMINER" ? "EXAMINER" : "OWNER",
                    ownerType: "EXISTING",
                    lastSubdomain: user.subdomain || cleanSubdomain,
                }).catch(() => {}),
            ]);

            appendLocalAuditLog(user.schoolId || null, user.userId || null, "PORTAL_SIGN_IN", {
                role: user.role,
                examinerCode: user.examinerCode,
            }).catch(() => {});

            return { success: true, user, examiner: user, token: data.token };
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

/** Backwards-compatible alias preserved for existing tests and components. */
export async function loginExaminer(
    subdomain: string,
    identifier: string,
    password: string,
    onStatus?: (status: string) => void,
    campusId?: string
): Promise<{ success: boolean; examiner?: Examiner; error?: string; code?: string }> {
    const res = await loginAppUser({
        subdomain,
        identifier,
        password,
        campusId,
        onStatus,
        saveLoginDetails: true,
    });
    return {
        success: res.success,
        examiner: res.user,
        error: res.error,
        code: res.code,
    };
}

function isJwtTokenLocallyExpired(token: string): boolean {
    try {
        const parts = token.split(".");
        if (parts.length !== 3 || !parts[1]) return true;
        const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
        const parsed = JSON.parse(atob(padded)) as { exp?: number };
        if (!parsed?.exp || typeof parsed.exp !== "number") return false;
        return parsed.exp * 1000 <= Date.now() + 15_000;
    } catch {
        return false;
    }
}

export async function resumeSavedAccount(
    account: SavedAccountRecord
): Promise<{ success: boolean; user?: AppUserSession; error?: string }> {
    if (isJwtTokenLocallyExpired(account.token)) {
        return {
            success: false,
            error: "Saved login expired. Please type your password to continue.",
        };
    }

    const user: AppUserSession = {
        id: account.userId,
        userId: account.userId,
        name: account.name,
        email: account.email,
        examinerCode: account.examinerCode,
        role: account.role,
        schoolName: account.schoolName,
        schoolId: account.schoolId,
        groupId: account.groupId || null,
        subdomain: account.subdomain,
        campusName: account.campusName || null,
        schoolLogoUrl: account.schoolLogoUrl || null,
        themePrimary: account.themePrimary || null,
        themeSecondary: account.themeSecondary || null,
        campuses: account.campuses,
        activeCampusId: account.campuses?.[0]?.id || account.schoolId || null,
    };

    ensurePortalCacheScope(user.userId);

    const applyBrandFromMeta = async (metaConfig: SchoolConfig) => {
        const merged = mergeSchoolConfig(null, {
            ...metaConfig,
            campusId: undefined,
        });
        await dbSaveSchoolConfig(merged).catch(() => {});
        syncLocalBrandSnapshot(merged.themePrimary, merged.themeSecondary);
        let mutated = false;
        if (merged.logoUrl && merged.logoUrl !== user.schoolLogoUrl) {
            user.schoolLogoUrl = merged.logoUrl;
            mutated = true;
        }
        if (merged.themePrimary && merged.themePrimary !== user.themePrimary) {
            user.themePrimary = merged.themePrimary;
            mutated = true;
        }
        if (merged.themeSecondary && merged.themeSecondary !== user.themeSecondary) {
            user.themeSecondary = merged.themeSecondary;
            mutated = true;
        }
        if (merged.name && !user.schoolName) {
            user.schoolName = merged.name;
            mutated = true;
        }
        return mutated;
    };

    // If online, validate token with the lightweight /api/omr/auth endpoint (1 indexed PK query)
    if (typeof navigator === "undefined" || navigator.onLine) {
        const metaPromise = fetchSchoolMetadata(account.subdomain)
            .then(async (meta) => {
                if (meta?.success && meta.config) {
                    return await applyBrandFromMeta(meta.config);
                }
                return false;
            })
            .catch(() => false);

        try {
            const httpFetch = getHttpClient();
            const res = await httpFetch(ENDPOINTS.auth, {
                method: "GET",
                headers: { Authorization: `Bearer ${account.token}` },
                connectTimeout: 5000,
            } as any);
            if (res.status === 401 || res.status === 403) {
                const payload = await res.json().catch(() => ({}));
                return {
                    success: false,
                    error: payload.error || "Saved login expired. Please type your password to continue.",
                };
            }
            if (res.ok) {
                const authPayload = await res.json().catch(() => null);
                if (authPayload?.valid) {
                    if (authPayload.schoolLogoUrl !== undefined) {
                        user.schoolLogoUrl = authPayload.schoolLogoUrl || null;
                    }
                    if (authPayload.themePrimary) {
                        user.themePrimary = String(authPayload.themePrimary);
                    }
                    if (authPayload.themeSecondary) {
                        user.themeSecondary = String(authPayload.themeSecondary);
                    }
                    if (authPayload.schoolName && String(user.role || "").toUpperCase() === "DIRECTOR") {
                        user.schoolName = String(authPayload.schoolName);
                    }
                }
            }
        } catch {
            // Allow offline resume for Examiner or cached view
        }
        // Only await metadata if account still lacks branding details; otherwise update SQLite when done
        if (!account.schoolLogoUrl && !user.themePrimary) {
            await metaPromise;
        } else {
            metaPromise
                .then(async (didMutate) => {
                    if (didMutate) {
                        await dbSaveSession(user, account.token, true).catch(() => {});
                    }
                })
                .catch(() => {});
        }
    }

    syncLocalBrandSnapshot(user.themePrimary, user.themeSecondary);
    await dbSaveSession(user, account.token, true);
    await dbUpsertSavedAccount({
        ...account,
        schoolName: user.schoolName,
        campusName: user.campusName || null,
        schoolLogoUrl: user.schoolLogoUrl || null,
        themePrimary: user.themePrimary || null,
        themeSecondary: user.themeSecondary || null,
    }).catch(() => {});
    return { success: true, user };
}

export async function checkSubdomainAvailability(subdomain: string): Promise<{
    available: boolean;
    cleanSubdomain: string;
    reason?: string;
}> {
    const clean = normalizeSubdomainInput(subdomain);
    if (!clean || clean.length < 3) {
        return {
            available: false,
            cleanSubdomain: clean,
            reason: "Subdomain must be at least 3 characters.",
        };
    }

    try {
        const httpFetch = getHttpClient();
        const res = await httpFetch(ENDPOINTS.registerCheckSubdomain(clean), {
            method: "GET",
            connectTimeout: 8000,
        } as any);
        const data = await res.json().catch(() => ({}));
        return {
            available: Boolean(data.available),
            cleanSubdomain: data.subdomain || clean,
            reason: data.reason || undefined,
        };
    } catch {
        return { available: false, cleanSubdomain: clean, reason: "Could not verify availability." };
    }
}

export async function registerSchoolInApp(
    input: RegisterSchoolInput
): Promise<RegisterSchoolResult> {
    try {
        const httpFetch = getHttpClient();
        const res = await httpFetch(ENDPOINTS.register, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                ...input,
                subdomain: normalizeSubdomainInput(input.subdomain),
            }),
            connectTimeout: 15000,
        } as any);

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            return {
                success: false,
                error: data.error || "School registration failed. Please check your inputs.",
            };
        }

        const cleanSub = data.subdomain || normalizeSubdomainInput(input.subdomain);
        const provisionedConfig: SchoolConfig = {
            subdomain: cleanSub,
            name: data.schoolName || input.schoolName.trim(),
            isMultiCampus: (data.campusType || input.campusType) === "MULTI",
        };
        await dbSaveSchoolConfig(provisionedConfig).catch(() => {});
        await dbSaveOnboardingState({
            completed: true,
            persona: "OWNER",
            ownerType: "NEW",
            lastSubdomain: cleanSub,
        }).catch(() => {});

        return {
            success: true,
            portalUrl: data.portalUrl || `https://${cleanSub}.omrtech.app/login`,
            schoolName: data.schoolName || input.schoolName.trim(),
            adminEmail: data.adminEmail || input.email.trim().toLowerCase(),
            subdomain: cleanSub,
            campusType: data.campusType || input.campusType,
        };
    } catch (error: any) {
        return {
            success: false,
            error: error?.message || "Network error during school registration.",
        };
    }
}

export async function fetchSchoolMetadata(
    subdomain: string,
    onStatus?: (status: string) => void
): Promise<{ success: boolean; config?: SchoolConfig; error?: string }> {
    const cleanSubdomain = normalizeSubdomainInput(subdomain);
    if (!cleanSubdomain) {
        return { success: false, error: "Please enter your school code (subdomain)." };
    }

    const httpFetch = getHttpClient();
    const urls = deduplicateEndpointUrls([
        ENDPOINTS.provision(cleanSubdomain),
        ENDPOINTS.provisionFallback(cleanSubdomain),
    ]);
    let lastErrorMsg = "Unable to connect to the server.";

    for (let attempt = 0; attempt < urls.length; attempt++) {
        const targetUrl = urls[attempt]!;
        try {
            onStatus?.(attempt === 0 ? "Finding your school..." : "Connecting to your school...");

            const response = await httpFetch(targetUrl, {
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
        const httpFetch = getHttpClient();
        const stored = await getStoredAuth();
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (stored?.token) {
            headers.Authorization = `Bearer ${stored.token}`;
            headers["X-OMR-Token"] = stored.token;
        }
        await httpFetch(ENDPOINTS.logs, {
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
