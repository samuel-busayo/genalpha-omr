import { useEffect, useState } from "react";
import { Login } from "./components/Login";
import { Dashboard } from "./components/Dashboard";
import { DirectorDashboard } from "./components/director/DirectorDashboard";
import { AdminDashboard } from "./components/admin/AdminDashboard";
import { WelcomeGateway } from "./components/onboarding/WelcomeGateway";
import { InAppRegister } from "./components/onboarding/InAppRegister";
import { InAppWebFallbackHost } from "./components/InAppDocumentViewer";
import {
    AppUserSession,
    SchoolConfig,
    clearStoredAuth,
    fetchSchoolMetadata,
    getOnboardingState,
    getSchoolConfig,
    getStoredAuth,
    mergeSchoolConfig,
    saveOnboardingState,
    saveSchoolConfig,
    syncLocalBrandSnapshot,
    type RegisterSchoolResult,
} from "./lib/auth";
import { dbSaveSession } from "./lib/db";
import {
    getCachedOmrExams,
    syncExaminerCloudBundle,
    pushPendingOmrResults,
} from "./lib/omrSync";
import { ensurePortalCacheScope } from "./lib/portalCache";
import { UpdateChecker } from "./components/UpdateChecker";
import {
    initThemeListener,
    isDarkThemeActive,
    subscribeResolvedTheme,
} from "./lib/theme";

type RootScreenState =
    | "loading"
    | "onboarding"
    | "register"
    | "auth"
    | "syncing"
    | "examiner"
    | "admin"
    | "director";

function App() {
    const [currentUser, setCurrentUser] = useState<AppUserSession | null>(null);
    const [authToken, setAuthToken] = useState<string>("");
    const [schoolConfig, setSchoolConfig] = useState<SchoolConfig | null>(null);
    const [appState, setAppState] = useState<RootScreenState>("loading");
    const [personaHint, setPersonaHint] = useState<"EXAMINER" | "OWNER" | null>(null);
    const [prefillSubdomain, setPrefillSubdomain] = useState<string | null>(null);
    const [syncedOnLogin, setSyncedOnLogin] = useState(false);
    const [syncMessage, setSyncMessage] = useState("Refreshing school portal...");
    const [syncProgressPercent, setSyncProgressPercent] = useState<number>(0);
    const [sessionRestored, setSessionRestored] = useState<boolean>(false);
    const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() => isDarkThemeActive());

    useEffect(() => {
        const stopThemeListener = initThemeListener();
        const stopDarkSub = subscribeResolvedTheme(setIsDarkTheme);
        return () => {
            stopThemeListener();
            stopDarkSub();
        };
    }, []);

    useEffect(() => {
        let active = true;

        const restoreSession = async () => {
            const startedAt = Date.now();
            const [config, auth, onboarding] = await Promise.all([
                getSchoolConfig(),
                getStoredAuth(),
                getOnboardingState(),
            ]);
            if (!active) return;

            if (config) setSchoolConfig(config);
            if (onboarding.persona) setPersonaHint(onboarding.persona);
            if (onboarding.lastSubdomain || config?.subdomain) {
                setPrefillSubdomain(onboarding.lastSubdomain || config?.subdomain || null);
            }

            if (auth?.examiner) {
                const restored = auth.examiner;
                ensurePortalCacheScope(restored.userId);
                const mergedRestored: AppUserSession = {
                    ...restored,
                    schoolLogoUrl: config?.logoUrl || restored.schoolLogoUrl || null,
                    themePrimary: config?.themePrimary || restored.themePrimary || null,
                    themeSecondary: config?.themeSecondary || restored.themeSecondary || null,
                };
                setCurrentUser(mergedRestored);
                setAuthToken(auth.token);
                syncLocalBrandSnapshot(mergedRestored.themePrimary, mergedRestored.themeSecondary);
                setSessionRestored(true);
                const roleUpper = String(mergedRestored.role || "EXAMINER").toUpperCase();
                if (roleUpper === "DIRECTOR") {
                    setAppState("director");
                } else if (roleUpper === "ADMIN" || roleUpper === "SUPERADMIN") {
                    setAppState("admin");
                } else {
                    setAppState("examiner");
                }
            } else {
                setSessionRestored(true);
                // First installation & unauthenticated launch: allow the gradual logo icon reveal to settle smoothly
                const elapsed = Date.now() - startedAt;
                const remaining = Math.max(0, 1450 - elapsed);
                if (remaining > 0) {
                    await new Promise((r) => setTimeout(r, remaining));
                }
                if (!active) return;

                if (!onboarding.completed && !config) {
                    setAppState("onboarding");
                } else {
                    setAppState("auth");
                }
            }

            // Refresh school branding/campus metadata in the background on every reopen
            if (config && (typeof navigator === "undefined" || navigator.onLine)) {
                fetchSchoolMetadata(config.subdomain)
                    .then(async (fresh) => {
                        if (!active || !fresh.success || !fresh.config) return;
                        const merged = mergeSchoolConfig(config, fresh.config);
                        await saveSchoolConfig(merged).catch(() => { });
                        if (!active) return;
                        setSchoolConfig(merged);
                        setCurrentUser((prev) => {
                            if (!prev) return prev;
                            const nextUser: AppUserSession = {
                                ...prev,
                                schoolLogoUrl: merged.logoUrl || prev.schoolLogoUrl || null,
                                themePrimary: merged.themePrimary || prev.themePrimary || null,
                                themeSecondary: merged.themeSecondary || prev.themeSecondary || null,
                            };
                            if (auth?.token) {
                                dbSaveSession(nextUser, auth.token, true).catch(() => {});
                            }
                            return nextUser;
                        });
                    })
                    .catch(() => { });
            }
        };

        restoreSession();
        return () => {
            active = false;
        };
    }, []);

    // Dynamic institution theme variables across all role workspaces (overridden uniformly in Dark Mode)
    useEffect(() => {
        if (isDarkTheme) {
            document.documentElement.style.setProperty("--primary-color", "#2563eb");
            document.documentElement.style.setProperty("--secondary-color", "#38bdf8");
            return;
        }
        // Preserve pre-painted localStorage brand colors while initial SQLite restore is running
        if (!sessionRestored && !schoolConfig && !currentUser) {
            return;
        }
        const primary = schoolConfig?.themePrimary || currentUser?.themePrimary;
        const secondary = schoolConfig?.themeSecondary || currentUser?.themeSecondary;
        syncLocalBrandSnapshot(primary, secondary);
        if (primary) {
            document.documentElement.style.setProperty("--primary-color", primary);
        } else {
            document.documentElement.style.removeProperty("--primary-color");
        }
        if (secondary) {
            document.documentElement.style.setProperty("--secondary-color", secondary);
        } else {
            document.documentElement.style.removeProperty("--secondary-color");
        }
    }, [schoolConfig, currentUser, isDarkTheme, sessionRestored]);

    const handleLoginSuccess = async (loggedInUser: AppUserSession) => {
        ensurePortalCacheScope(loggedInUser.userId);
        setCurrentUser(loggedInUser);
        const stored = await getStoredAuth().catch(() => null);
        if (stored?.token) setAuthToken(stored.token);
        setSyncedOnLogin(false);

        const existingCfg = await getSchoolConfig().catch(() => null);
        if (existingCfg) {
            const updated: SchoolConfig = {
                ...existingCfg,
                ...(loggedInUser.schoolLogoUrl ? { logoUrl: loggedInUser.schoolLogoUrl } : {}),
                ...(loggedInUser.themePrimary ? { themePrimary: loggedInUser.themePrimary } : {}),
                ...(loggedInUser.themeSecondary ? { themeSecondary: loggedInUser.themeSecondary } : {}),
            };
            if (
                updated.logoUrl !== existingCfg.logoUrl ||
                updated.themePrimary !== existingCfg.themePrimary ||
                updated.themeSecondary !== existingCfg.themeSecondary
            ) {
                await saveSchoolConfig(updated).catch(() => { });
            }
            setSchoolConfig(updated);
        }
        syncLocalBrandSnapshot(
            loggedInUser.themePrimary || existingCfg?.themePrimary,
            loggedInUser.themeSecondary || existingCfg?.themeSecondary
        );

        const roleUpper = String(loggedInUser.role || "EXAMINER").toUpperCase();
        if (roleUpper === "DIRECTOR") {
            setAppState("director");
            return;
        }
        if (roleUpper === "ADMIN" || roleUpper === "SUPERADMIN") {
            setAppState("admin");
            return;
        }

        // EXAMINER workflow: if cached exams already exist on this device (e.g. logout -> re-login),
        // enter Dashboard immediately (<50ms) and refresh delta packages & results cleanly in background.
        const cachedExams = await getCachedOmrExams(loggedInUser.schoolId).catch(() => []);
        if (cachedExams.length > 0 || (typeof navigator !== "undefined" && !navigator.onLine)) {
            setAppState("examiner");
            return;
        }

        // First-ever login for this school on device: stream initial download with fail-safe timeout
        setAppState("syncing");
        setSyncProgressPercent(20);
        setSyncMessage("Preparing your exams...");

        let didTransition = false;
        const transitionNow = () => {
            if (!didTransition) {
                didTransition = true;
                setAppState("examiner");
            }
        };

        const timeout = setTimeout(transitionNow, 6500);
        try {
            await Promise.all([
                pushPendingOmrResults(loggedInUser.schoolId, loggedInUser.userId).catch(() => null),
                syncExaminerCloudBundle(
                    loggedInUser.schoolId,
                    loggedInUser.userId,
                    (msg: string, pct: number) => {
                        setSyncMessage(msg);
                        setSyncProgressPercent(pct);
                    }
                ),
            ]);
            setSyncedOnLogin(true);
        } catch (e) {
            console.warn("[OMR-App] Initial login sync warning:", e);
        } finally {
            clearTimeout(timeout);
            transitionNow();
        }
    };

    const handleLogout = async () => {
        if (
            currentUser &&
            String(currentUser.role).toUpperCase() === "EXAMINER" &&
            (typeof navigator === "undefined" || navigator.onLine)
        ) {
            try {
                await pushPendingOmrResults(currentUser.schoolId, currentUser.userId);
            } catch {
                // Ignore upload error on sign out
            }
        }
        try {
            await clearStoredAuth();
        } catch {
            // Ignore clear failures
        }
        setSyncedOnLogin(false);
        setCurrentUser(null);
        setAuthToken("");
        setAppState("auth");
    };

    const handleSchoolConnectedOnboarding = async (
        school: SchoolConfig,
        persona: "EXAMINER" | "OWNER"
    ) => {
        setSchoolConfig(school);
        setPersonaHint(persona);
        setPrefillSubdomain(school.subdomain);
        await saveOnboardingState({
            completed: true,
            persona,
            ownerType: "EXISTING",
            lastSubdomain: school.subdomain,
        });
        setAppState("auth");
    };

    const handleSelectNewOwnerOnboarding = () => {
        setPersonaHint("OWNER");
        setAppState("register");
    };

    const handleSkipOnboarding = async () => {
        await saveOnboardingState({ completed: true });
        setAppState("auth");
    };

    const handleRegistrationContinueInApp = async (result: RegisterSchoolResult) => {
        setPersonaHint("OWNER");
        if (result.subdomain) setPrefillSubdomain(result.subdomain);
        const cfg = await getSchoolConfig().catch(() => null);
        if (cfg) setSchoolConfig(cfg);
        setAppState("auth");
    };

    const handleUserProfilePatch = (patch: Partial<AppUserSession>) => {
        setCurrentUser((prev) => {
            if (!prev) return prev;
            const nextUser = { ...prev, ...patch };
            if (authToken) {
                dbSaveSession(nextUser, authToken, true).catch(() => { });
            }
            return nextUser;
        });
        setSchoolConfig((prev) => {
            if (!prev) return prev;
            const nextCfg: SchoolConfig = {
                ...prev,
                ...(patch.schoolName ? { name: patch.schoolName } : {}),
                ...(patch.schoolLogoUrl !== undefined
                    ? { logoUrl: patch.schoolLogoUrl || undefined }
                    : {}),
                ...(patch.themePrimary !== undefined
                    ? { themePrimary: patch.themePrimary || undefined }
                    : {}),
                ...(patch.themeSecondary !== undefined
                    ? { themeSecondary: patch.themeSecondary || undefined }
                    : {}),
            };
            saveSchoolConfig(nextCfg).catch(() => { });
            return nextCfg;
        });
        if (patch.themePrimary !== undefined || patch.themeSecondary !== undefined) {
            syncLocalBrandSnapshot(
                patch.themePrimary ?? schoolConfig?.themePrimary ?? currentUser?.themePrimary,
                patch.themeSecondary ?? schoolConfig?.themeSecondary ?? currentUser?.themeSecondary
            );
        }
    };

    return (
        <div className="h-dvh w-screen overflow-hidden bg-slate-50">
            {appState === "loading" && (
                <div className="h-full w-full flex flex-col items-center justify-center bg-white px-6 select-none">
                    <div className="flex flex-col items-center gap-5 text-center">
                        <div className="h-20 w-20 rounded-3xl omr-brand-badge bg-white border border-slate-200 shadow-lg p-2.5 overflow-hidden flex items-center justify-center omr-logo-reveal">
                            <img
                                src="/icon.png"
                                alt="GenAlpha OMR"
                                className="h-full w-full object-contain"
                            />
                        </div>
                        <div className="space-y-2 omr-fade-up" style={{ animationDelay: "0.28s" }}>
                            <p className="text-base font-extrabold tracking-tight text-slate-900">
                                GenAlpha OMR
                            </p>
                            <div className="h-1 w-32 rounded-full bg-slate-100 overflow-hidden mx-auto">
                                <div className="h-full w-12 rounded-full bg-primary omr-progress-sweep" />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {appState === "onboarding" && (
                <WelcomeGateway
                    onSchoolConnected={handleSchoolConnectedOnboarding}
                    onSelectNewOwner={handleSelectNewOwnerOnboarding}
                    onSkipToLogin={handleSkipOnboarding}
                />
            )}

            {appState === "register" && (
                <InAppRegister
                    onBack={() => setAppState("onboarding")}
                    onContinueToLogin={handleRegistrationContinueInApp}
                />
            )}

            {appState === "syncing" && (
                <div className="h-full w-full flex flex-col items-center justify-center bg-white space-y-8 px-8">
                    <div className="flex flex-col items-center space-y-6 max-w-md w-full text-center">
                        <div className="relative h-20 w-20 flex items-center justify-center">
                            <div className="absolute h-20 w-20 animate-spin rounded-full border-4 border-slate-100 border-t-primary" />
                        </div>
                        <div className="space-y-3 w-full">
                            <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-slate-700 px-1">
                                <span>Loading Your Exams</span>
                                <span className="font-mono text-primary font-bold">
                                    {syncProgressPercent}%
                                </span>
                            </div>
                            <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden p-0.5 border border-slate-200">
                                <div
                                    className="h-full rounded-full bg-primary transition-all duration-300"
                                    style={{ width: `${Math.max(10, syncProgressPercent)}%` }}
                                />
                            </div>
                            <p className="text-xs font-semibold text-primary truncate">
                                {syncMessage}
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {appState === "auth" && (
                <Login
                    personaHint={personaHint}
                    prefillSubdomain={prefillSubdomain}
                    onLoginSuccess={handleLoginSuccess}
                    onSchoolConfigUpdated={(cfg) => setSchoolConfig(cfg)}
                    onOpenWelcomeGateway={() => setAppState("onboarding")}
                    onOpenRegister={() => setAppState("register")}
                />
            )}

            {appState === "director" && currentUser && (
                <DirectorDashboard
                    user={currentUser}
                    token={authToken}
                    onUserUpdated={handleUserProfilePatch}
                    onSignOut={handleLogout}
                />
            )}

            {appState === "admin" && currentUser && (
                <AdminDashboard
                    user={currentUser}
                    token={authToken}
                    onUserUpdated={handleUserProfilePatch}
                    onSignOut={handleLogout}
                />
            )}

            {appState === "examiner" && currentUser && (
                <Dashboard
                    examiner={currentUser}
                    schoolLogoUrl={currentUser.schoolLogoUrl || schoolConfig?.logoUrl}
                    autoSyncOnMount={!syncedOnLogin}
                    onSignOut={handleLogout}
                />
            )}

            <InAppWebFallbackHost />
            <UpdateChecker isOnline={typeof navigator !== "undefined" ? navigator.onLine : true} />
        </div>
    );
}

export default App;
