import { useState, useEffect } from "react";
import { Login } from "./components/Login";
import { Dashboard } from "./components/Dashboard";
import {
    Examiner,
    SchoolConfig,
    clearStoredAuth,
    getStoredAuth,
    getSchoolConfig,
    fetchSchoolMetadata,
    saveSchoolConfig,
    mergeSchoolConfig,
} from "./lib/auth";
import { syncOmrPackages, pushPendingOmrResults } from "./lib/omrSync";
import { UpdateChecker } from "./components/UpdateChecker";
import { initThemeListener } from "./lib/theme";

function App() {
    const [examiner, setExaminer] = useState<Examiner | null>(null);
    const [schoolConfig, setSchoolConfig] = useState<SchoolConfig | null>(null);
    const [appState, setAppState] = useState<"loading" | "auth" | "syncing" | "dashboard">(
        "loading"
    );
    const [syncedOnLogin, setSyncedOnLogin] = useState(false);
    const [syncMessage, setSyncMessage] = useState("Downloading your exams...");
    const [syncProgressPercent, setSyncProgressPercent] = useState<number>(0);

    useEffect(() => {
        return initThemeListener();
    }, []);

    useEffect(() => {
        let active = true;

        const restoreSession = async () => {
            const [config, auth] = await Promise.all([
                getSchoolConfig(),
                getStoredAuth(),
            ]);
            if (!active) return;

            if (config) setSchoolConfig(config);

            if (auth?.examiner) {
                setExaminer(auth.examiner);
                setAppState("dashboard");
            } else {
                setAppState("auth");
            }

            // Refresh school branding/campus metadata in the background so startup & login never block on network fallback
            if (config && navigator.onLine) {
                fetchSchoolMetadata(config.subdomain)
                    .then(async (fresh) => {
                        if (!active || !fresh.success || !fresh.config) return;
                        const merged = mergeSchoolConfig(config, fresh.config);
                        await saveSchoolConfig(merged).catch(() => {});
                        if (active) setSchoolConfig(merged);
                    })
                    .catch(() => {
                        // Ignore background metadata refresh errors
                    });
            }
        };

        restoreSession();
        return () => {
            active = false;
        };
    }, []);

    // Update brand colors dynamically
    useEffect(() => {
        if (schoolConfig?.themePrimary) {
            document.documentElement.style.setProperty("--primary-color", schoolConfig.themePrimary);
        } else {
            document.documentElement.style.removeProperty("--primary-color");
        }
        if (schoolConfig?.themeSecondary) {
            document.documentElement.style.setProperty("--secondary-color", schoolConfig.themeSecondary);
        } else {
            document.documentElement.style.removeProperty("--secondary-color");
        }
    }, [schoolConfig]);

    const handleLoginSuccess = async (loggedInExaminer: Examiner) => {
        setExaminer(loggedInExaminer);
        setSyncedOnLogin(false);
        getSchoolConfig().then(async (config: SchoolConfig | null) => {
            if (config && loggedInExaminer.schoolLogoUrl && config.logoUrl !== loggedInExaminer.schoolLogoUrl) {
                const updated = { ...config, logoUrl: loggedInExaminer.schoolLogoUrl };
                await saveSchoolConfig(updated).catch(() => { });
                setSchoolConfig(updated);
            } else {
                setSchoolConfig(config);
            }
        });

        if (navigator.onLine) {
            setAppState("syncing");
            setSyncProgressPercent(15);
            setSyncMessage("Connecting to your school...");

            const timeout = setTimeout(() => {
                setAppState("dashboard");
            }, 10000);

            try {
                await pushPendingOmrResults(loggedInExaminer.schoolId, loggedInExaminer.userId);
                await syncOmrPackages(loggedInExaminer.schoolId, (msg: string, pct: number) => {
                    setSyncMessage(msg);
                    setSyncProgressPercent(pct);
                });
                setSyncedOnLogin(true);
            } catch (e) {
                console.warn("[OMR-App] Auto-sync on login failed:", e);
            } finally {
                clearTimeout(timeout);
                setAppState("dashboard");
            }
        } else {
            setAppState("dashboard");
        }
    };

    const handleLogout = async () => {
        if (examiner && navigator.onLine) {
            try {
                await pushPendingOmrResults(examiner.schoolId, examiner.userId);
            } catch { }
        }
        try {
            await clearStoredAuth();
        } catch {
            // Ignore clear failures
        }
        setSyncedOnLogin(false);
        setExaminer(null);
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

            {appState === "auth" && <Login onLoginSuccess={handleLoginSuccess} />}

            {appState === "dashboard" && examiner && (
                <Dashboard
                    examiner={examiner}
                    schoolLogoUrl={examiner.schoolLogoUrl || schoolConfig?.logoUrl}
                    autoSyncOnMount={!syncedOnLogin}
                    onSignOut={handleLogout}
                />
            )}

            <UpdateChecker isOnline={typeof navigator !== "undefined" ? navigator.onLine : true} />
        </div>
    );
}

export default App;
