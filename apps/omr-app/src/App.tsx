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
    type RegisterSchoolResult,
} from "./lib/auth";
import { syncOmrPackages, pushPendingOmrResults } from "./lib/omrSync";
import { UpdateChecker } from "./components/UpdateChecker";
import { initThemeListener } from "./lib/theme";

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

    useEffect(() => {
        return initThemeListener();
    }, []);

    useEffect(() => {
        let active = true;

        const restoreSession = async () => {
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
                setCurrentUser(restored);
                setAuthToken(auth.token);
                const roleUpper = String(restored.role || "EXAMINER").toUpperCase();
                if (roleUpper === "DIRECTOR") {
                    setAppState("director");
                } else if (roleUpper === "ADMIN" || roleUpper === "SUPERADMIN") {
                    setAppState("admin");
                } else {
                    setAppState("examiner");
                }
            } else if (!onboarding.completed && !config) {
                setAppState("onboarding");
            } else {
                setAppState("auth");
            }

            // Refresh school branding/campus metadata in the background on every reopen
            if (config && (typeof navigator === "undefined" || navigator.onLine)) {
                fetchSchoolMetadata(config.subdomain)
                    .then(async (fresh) => {
                        if (!active || !fresh.success || !fresh.config) return;
                        const merged = mergeSchoolConfig(config, fresh.config);
                        await saveSchoolConfig(merged).catch(() => { });
                        if (active) setSchoolConfig(merged);
                    })
                    .catch(() => { });
            }
        };

        restoreSession();
        return () => {
            active = false;
        };
    }, []);

    // Dynamic institution theme variables across all role workspaces
    useEffect(() => {
        const primary = currentUser?.themePrimary || schoolConfig?.themePrimary;
        const secondary = currentUser?.themeSecondary || schoolConfig?.themeSecondary;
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
    }, [schoolConfig, currentUser]);

    const handleLoginSuccess = async (loggedInUser: AppUserSession) => {
        setCurrentUser(loggedInUser);
        const stored = await getStoredAuth().catch(() => null);
        if (stored?.token) setAuthToken(stored.token);
        setSyncedOnLogin(false);

        const existingCfg = await getSchoolConfig().catch(() => null);
        if (existingCfg && loggedInUser.schoolLogoUrl && existingCfg.logoUrl !== loggedInUser.schoolLogoUrl) {
            const updated = { ...existingCfg, logoUrl: loggedInUser.schoolLogoUrl };
            await saveSchoolConfig(updated).catch(() => { });
            setSchoolConfig(updated);
        } else if (existingCfg) {
            setSchoolConfig(existingCfg);
        }

        const roleUpper = String(loggedInUser.role || "EXAMINER").toUpperCase();
        if (roleUpper === "DIRECTOR") {
            setAppState("director");
            return;
        }
        if (roleUpper === "ADMIN" || roleUpper === "SUPERADMIN") {
            setAppState("admin");
            return;
        }

        // EXAMINER workflow: sync pending uploads & download signed exam packages cleanly
        if (typeof navigator === "undefined" || navigator.onLine) {
            setAppState("syncing");
            setSyncProgressPercent(15);
            setSyncMessage("Connecting to your school...");

            const timeout = setTimeout(() => {
                setAppState("examiner");
            }, 10000);

            try {
                await pushPendingOmrResults(loggedInUser.schoolId, loggedInUser.userId);
                await syncOmrPackages(loggedInUser.schoolId, (msg: string, pct: number) => {
                    setSyncMessage(msg);
                    setSyncProgressPercent(pct);
                });
                setSyncedOnLogin(true);
            } catch (e) {
                console.warn("[OMR-App] Auto-sync on login failed:", e);
            } finally {
                clearTimeout(timeout);
                setAppState("examiner");
            }
        } else {
            setAppState("examiner");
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

    const handleSelectExaminerOnboarding = async () => {
        setPersonaHint("EXAMINER");
        await saveOnboardingState({ completed: true, persona: "EXAMINER", ownerType: "EXISTING" });
        setAppState("auth");
    };

    const handleSelectExistingOwnerOnboarding = async () => {
        setPersonaHint("OWNER");
        await saveOnboardingState({ completed: true, persona: "OWNER", ownerType: "EXISTING" });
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

    return (
        <div className="h-screen w-screen overflow-hidden bg-slate-50">
            {appState === "loading" && (
                <div className="h-full w-full flex flex-col items-center justify-center space-y-4">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-primary" />
                    <p className="text-sm font-bold text-slate-500 uppercase tracking-widest">
                        Starting GenAlpha OMR...
                    </p>
                </div>
            )}

            {appState === "onboarding" && (
                <WelcomeGateway
                    onSelectExaminer={handleSelectExaminerOnboarding}
                    onSelectExistingOwner={handleSelectExistingOwnerOnboarding}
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
                    onOpenWelcomeGateway={() => setAppState("onboarding")}
                    onOpenRegister={() => setAppState("register")}
                />
            )}

            {appState === "director" && currentUser && (
                <DirectorDashboard
                    user={currentUser}
                    token={authToken}
                    onUserUpdated={(patch) =>
                        setCurrentUser((prev) => (prev ? { ...prev, ...patch } : prev))
                    }
                    onSignOut={handleLogout}
                />
            )}

            {appState === "admin" && currentUser && (
                <AdminDashboard
                    user={currentUser}
                    token={authToken}
                    onUserUpdated={(patch) =>
                        setCurrentUser((prev) => (prev ? { ...prev, ...patch } : prev))
                    }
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
