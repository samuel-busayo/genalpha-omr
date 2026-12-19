import React, { useEffect, useState } from "react";
import {
    ArrowRight,
    Building2,
    CheckCircle2,
    Eye,
    EyeOff,
    Globe,
    Loader2,
    Lock,
    Monitor,
    Moon,
    RefreshCw,
    RotateCcw,
    Server,
    ShieldCheck,
    Sun,
    Trash2,
    UserCheck,
} from "lucide-react";
import {
    AppUserSession,
    SavedAccountRecord,
    SchoolConfig,
    clearSchoolConfig,
    fetchSchoolMetadata,
    getSavedAccounts,
    getSchoolConfig,
    loginAppUser,
    mergeSchoolConfig,
    removeSavedAccount,
    resumeSavedAccount,
    saveSchoolConfig,
} from "../lib/auth";
import { IS_DEV_BUILD, getPortalBaseUrl, resolvePortalAssetUrl } from "../lib/config";
import { getThemeMode, setThemeMode, THEME_CHANGED_EVENT, type ThemeMode } from "../lib/theme";
import { useAppVersion } from "../lib/useAppVersion";
import { DevServerConfig } from "./DevServerConfig";
import { triggerAppUpdateCheck } from "./UpdateChecker";

interface LoginProps {
    personaHint?: "EXAMINER" | "OWNER" | null;
    prefillSubdomain?: string | null;
    onLoginSuccess: (user: AppUserSession) => void;
    onSchoolConfigUpdated?: (config: SchoolConfig | null) => void;
    onOpenWelcomeGateway?: () => void;
    onOpenRegister?: () => void;
}

export function Login({
    personaHint = null,
    prefillSubdomain = null,
    onLoginSuccess,
    onSchoolConfigUpdated,
    onOpenWelcomeGateway,
    onOpenRegister,
}: LoginProps) {
    const [isLoading, setIsLoading] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const [schoolConfig, setSchoolConfig] = useState<SchoolConfig | null>(null);
    const [savedAccounts, setSavedAccounts] = useState<SavedAccountRecord[]>([]);
    const [showManualForm, setShowManualForm] = useState(false);

    const [subdomainInput, setSubdomainInput] = useState(prefillSubdomain || "");
    const [identifier, setIdentifier] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [saveLoginDetails, setSaveLoginDetails] = useState(true);
    const [campusId, setCampusId] = useState("");
    const [showServerConfig, setShowServerConfig] = useState(IS_DEV_BUILD);
    const [activePortalUrl, setActivePortalUrl] = useState(() => getPortalBaseUrl());
    const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getThemeMode());
    const appVersion = useAppVersion();

    useEffect(() => {
        const onThemeChange = () => setThemeModeState(getThemeMode());
        window.addEventListener(THEME_CHANGED_EVENT, onThemeChange);
        return () => window.removeEventListener(THEME_CHANGED_EVENT, onThemeChange);
    }, []);

    const cycleTheme = () => {
        const order: ThemeMode[] = ["system", "light", "dark"];
        const next = order[(order.indexOf(themeMode) + 1) % order.length]!;
        setThemeMode(next);
        setThemeModeState(next);
    };

    useEffect(() => {
        let active = true;
        const init = async () => {
            const [config, saved] = await Promise.all([
                getSchoolConfig(),
                getSavedAccounts(),
            ]);
            if (!active) return;

            if (saved.length > 0) {
                setSavedAccounts(saved);
            } else {
                setShowManualForm(true);
            }

            if (config) {
                setSchoolConfig(config);
                onSchoolConfigUpdated?.(config);
                if (config.isMultiCampus && config.campusId) {
                    setCampusId(config.campusId);
                }
                if (typeof navigator === "undefined" || navigator.onLine) {
                    fetchSchoolMetadata(config.subdomain)
                        .then(async (fresh) => {
                            if (!active || !fresh.success || !fresh.config) return;
                            const merged = mergeSchoolConfig(config, fresh.config);
                            await saveSchoolConfig(merged).catch(() => { });
                            if (!active) return;
                            setSchoolConfig(merged);
                            onSchoolConfigUpdated?.(merged);
                        })
                        .catch(() => { });
                }
            } else if (prefillSubdomain) {
                setSubdomainInput(prefillSubdomain);
            }
        };
        init();
        return () => {
            active = false;
        };
    }, [prefillSubdomain]);

    const handleProvision = async (e: React.FormEvent) => {
        e.preventDefault();
        const cleanSub = subdomainInput.trim().toLowerCase();
        if (!cleanSub) return;

        setIsLoading(true);
        setError(null);
        setStatusMessage("Connecting to school portal...");

        const result = await fetchSchoolMetadata(cleanSub, (msg) => setStatusMessage(msg));
        if (result.success && result.config) {
            const cfg = mergeSchoolConfig(null, result.config);
            await saveSchoolConfig(cfg);
            setSchoolConfig(cfg);
            onSchoolConfigUpdated?.(cfg);
            setCampusId("");
            setStatusMessage(null);
        } else {
            setError(result.error || "Could not connect to that school domain.");
            setStatusMessage(null);
        }
        setIsLoading(false);
    };

    const handleSwitchSchool = async () => {
        await clearSchoolConfig();
        setSchoolConfig(null);
        onSchoolConfigUpdated?.(null);
        setCampusId("");
        setError(null);
    };

    const handleQuickSavedLogin = async (acct: SavedAccountRecord) => {
        setIsLoading(true);
        setError(null);
        setStatusMessage(`Signing back in as ${acct.name}...`);
        const res = await resumeSavedAccount(acct);
        if (res.success && res.user) {
            setStatusMessage(null);
            onLoginSuccess(res.user);
            return;
        }
        // Saved token expired or revoked -> remove token capability and ask for password
        setIsLoading(false);
        setStatusMessage(null);
        setError(res.error || "Please enter your password to sign in again.");
        setIdentifier(acct.email);
        setShowManualForm(true);
    };

    const handleForgetSavedAccount = async (acct: SavedAccountRecord) => {
        const updated = await removeSavedAccount(acct.userId, acct.schoolId);
        setSavedAccounts(updated);
        if (updated.length === 0) setShowManualForm(true);
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!schoolConfig) return;

        if (schoolConfig.isMultiCampus && personaHint === "EXAMINER" && !campusId) {
            setError("Please select your campus.");
            return;
        }

        setIsLoading(true);
        setError(null);
        setStatusMessage("Signing you in...");

        const result = await loginAppUser({
            subdomain: schoolConfig.subdomain,
            identifier,
            password,
            campusId: schoolConfig.isMultiCampus ? campusId || undefined : undefined,
            saveLoginDetails,
            onStatus: (msg) => setStatusMessage(msg),
        });

        if (result.success && result.user) {
            if (schoolConfig.isMultiCampus && campusId) {
                const remembered = { ...schoolConfig, campusId };
                await saveSchoolConfig(remembered).catch(() => { });
                setSchoolConfig(remembered);
            }
            setStatusMessage(null);
            onLoginSuccess(result.user);
        } else {
            if (result.code === "CAMPUS_REQUIRED" || result.code === "CAMPUS_INVALID") {
                const fresh = await fetchSchoolMetadata(schoolConfig.subdomain);
                if (fresh.success && fresh.config) {
                    const merged = mergeSchoolConfig(schoolConfig, fresh.config);
                    await saveSchoolConfig(merged).catch(() => { });
                    setSchoolConfig(merged);
                    setCampusId(merged.campusId || "");
                }
            }
            setError(result.error || "Sign in failed. Please check your credentials.");
            setStatusMessage(null);
            setIsLoading(false);
        }
    };

    const getFullLogoUrl = (url?: string) => resolvePortalAssetUrl(url);

    const roleHeadingBadge =
        personaHint === "OWNER"
            ? "School Owner / Admin / Director Sign In"
            : personaHint === "EXAMINER"
                ? "Examiner Sign In"
                : "Unified Portal & App Sign In";

    return (
        <div className="h-dvh w-full bg-white overflow-hidden flex font-sans">
            {/* Left side: Scrollable Form (start-aligned so top school logo is never clipped off-screen) */}
            <div className="flex w-full flex-col gap-4 px-4 sm:px-8 lg:flex-none lg:w-[480px] xl:w-[520px] lg:px-12 xl:px-16 bg-white z-20 relative shadow-2xl h-full overflow-y-auto overflow-x-hidden safe-area-pt safe-area-pb-ime">
                <div className="mx-auto my-auto w-full max-w-sm sm:max-w-md flex flex-col items-center text-center py-6 sm:py-8">
                    {/* Brand / School Logo */}
                    <div className="flex flex-col items-center mb-3 sm:mb-4 shrink-0">
                        {schoolConfig?.logoUrl ? (
                            <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl omr-brand-badge bg-white border border-slate-200 shadow-sm p-1.5 flex items-center justify-center overflow-hidden">
                                <img
                                    src={getFullLogoUrl(schoolConfig.logoUrl) || ""}
                                    alt={`${schoolConfig.name} Logo`}
                                    className="max-h-full max-w-full object-contain"
                                />
                            </div>
                        ) : (
                            <div className="inline-flex items-center justify-center rounded-2xl omr-brand-badge bg-white border border-slate-200 px-4 py-2 shadow-sm">
                                <img
                                    src="/brand-logo.png"
                                    alt="GenAlpha OMR"
                                    onError={(e) => {
                                        e.currentTarget.src = "/icon.png";
                                    }}
                                    className="h-14 w-auto max-w-[220px] object-contain"
                                />
                            </div>
                        )}
                    </div>

                    {/* Heading */}
                    <div className="mt-1 mb-4 sm:mb-5">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-indigo-50 text-indigo-700 border border-indigo-200 mb-2">
                            {personaHint === "OWNER" ? (
                                <ShieldCheck className="h-3 w-3" />
                            ) : (
                                <UserCheck className="h-3 w-3" />
                            )}
                            {roleHeadingBadge}
                        </span>
                        <h2 className="text-lg sm:text-xl lg:text-[22px] font-extrabold text-primary tracking-tight leading-tight capitalize">
                            {schoolConfig
                                ? `Sign in to ${schoolConfig.name}`
                                : "Connect to Your School"}
                        </h2>
                        <p className="mt-1 text-[11px] sm:text-[12px] font-medium text-slate-500 leading-relaxed">
                            {schoolConfig
                                ? "Enter your Email (or Examiner ID) and Password to access your workspace."
                                : "Enter your dedicated school code (subdomain) to continue."}
                        </p>
                    </div>

                    {/* Saved Quick Accounts (Facebook-style saved login switcher) */}
                    {savedAccounts.length > 0 && !showManualForm && (
                        <div className="w-full space-y-3 mb-4 text-left">
                            <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 text-center">
                                Saved Logins on This Device
                            </p>
                            <div className="space-y-2">
                                {savedAccounts.map((acct) => (
                                    <div
                                        key={`${acct.userId}:${acct.schoolId}`}
                                        className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:border-primary/40 p-2.5 transition"
                                    >
                                        <button
                                            type="button"
                                            disabled={isLoading}
                                            onClick={() => handleQuickSavedLogin(acct)}
                                            className="flex-1 flex items-center gap-3 text-left min-w-0"
                                        >
                                            <div className="h-10 w-10 rounded-xl bg-primary text-white font-black text-xs flex items-center justify-center shrink-0">
                                                {acct.name
                                                    .split(/\s+/)
                                                    .slice(0, 2)
                                                    .map((w) => w[0]?.toUpperCase())
                                                    .join("")}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5">
                                                    <p className="text-xs font-extrabold text-slate-900 truncate">
                                                        {acct.name}
                                                    </p>
                                                    <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[9px] font-black uppercase shrink-0">
                                                        {acct.role}
                                                    </span>
                                                </div>
                                                <p className="text-[11px] text-slate-500 truncate">
                                                    {acct.schoolName} ({acct.subdomain}.omrtech.app)
                                                </p>
                                            </div>
                                            <ArrowRight className="h-4 w-4 text-primary shrink-0" />
                                        </button>
                                        <button
                                            type="button"
                                            title="Remove saved login"
                                            onClick={() => handleForgetSavedAccount(acct)}
                                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowManualForm(true)}
                                className="w-full py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-extrabold text-primary transition"
                            >
                                Sign in with a different email or account
                            </button>
                        </div>
                    )}

                    {/* Error / Progress Feedback */}
                    {error && (
                        <div className="w-full mb-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-left text-xs font-semibold text-rose-700">
                            {error}
                        </div>
                    )}
                    {statusMessage && (
                        <div className="w-full mb-4 rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 flex items-center justify-center gap-2 text-xs font-bold text-indigo-800">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>{statusMessage}</span>
                        </div>
                    )}

                    {(showManualForm || savedAccounts.length === 0) && (
                        <>
                            {!schoolConfig ? (
                                /* Stage 1: Connect School Subdomain */
                                <form onSubmit={handleProvision} className="w-full space-y-4 text-left">
                                    <div>
                                        <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1.5">
                                            School Domain / Code
                                        </label>
                                        <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 overflow-hidden focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary">
                                            <Globe className="h-4 w-4 text-slate-400 ml-3 shrink-0" />
                                            <input
                                                type="text"
                                                required
                                                value={subdomainInput}
                                                onChange={(e) => setSubdomainInput(e.target.value)}
                                                placeholder="e.g. kingsway"
                                                className="flex-1 min-w-0 h-11 bg-transparent px-2.5 text-sm font-bold text-slate-900 focus:outline-none"
                                            />
                                            <span className="px-2.5 sm:px-3 text-[11px] font-mono font-bold text-slate-500 bg-slate-100 h-11 flex items-center border-l border-slate-200 shrink-0">
                                                .omrtech.app
                                            </span>
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={isLoading || !subdomainInput.trim()}
                                        className="w-full h-11 rounded-xl bg-primary text-white font-black text-sm shadow-lg shadow-primary/20 hover:opacity-95 transition flex items-center justify-center gap-2 disabled:opacity-50"
                                    >
                                        {isLoading ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            <ArrowRight className="h-4 w-4" />
                                        )}
                                        Connect to School Portal
                                    </button>
                                </form>
                            ) : (
                                /* Stage 2: User Credentials Form */
                                <form onSubmit={handleLogin} className="w-full space-y-3.5 text-left">
                                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Building2 className="h-4 w-4 text-primary shrink-0" />
                                            <div className="min-w-0">
                                                <p className="text-xs font-extrabold text-slate-900 truncate">
                                                    {schoolConfig.name}
                                                </p>
                                                <p className="text-[10px] font-mono text-slate-500 truncate">
                                                    {schoolConfig.subdomain}.omrtech.app
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleSwitchSchool}
                                            className="text-[11px] font-bold text-primary hover:underline shrink-0"
                                        >
                                            Change
                                        </button>
                                    </div>

                                    {schoolConfig.isMultiCampus &&
                                        schoolConfig.campuses &&
                                        schoolConfig.campuses.length > 0 && (
                                            <div>
                                                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1">
                                                    Select Campus / Role Scope
                                                </label>
                                                <select
                                                    value={campusId}
                                                    onChange={(e) => {
                                                        setCampusId(e.target.value);
                                                        if (error) setError(null);
                                                    }}
                                                    className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/20"
                                                >
                                                    {personaHint === "EXAMINER" ? (
                                                        <option value="">-- Choose Your Campus --</option>
                                                    ) : (
                                                        <option value="">
                                                            Auto-detect by Email (Director or My Campus)
                                                        </option>
                                                    )}
                                                    {schoolConfig.campuses.map((c) => (
                                                        <option key={c.id} value={c.id}>
                                                            {c.campusName || c.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        )}

                                    <div>
                                        <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1">
                                            Email Address or Examiner Code
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            autoComplete="username"
                                            value={identifier}
                                            onChange={(e) => setIdentifier(e.target.value)}
                                            placeholder="email@school.edu or EXM-2026-..."
                                            className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1">
                                            Password
                                        </label>
                                        <div className="relative">
                                            <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-3.5" />
                                            <input
                                                type={showPassword ? "text" : "password"}
                                                required
                                                autoComplete="current-password"
                                                value={password}
                                                onChange={(e) => setPassword(e.target.value)}
                                                placeholder="Enter your password"
                                                className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword((v) => !v)}
                                                className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-700"
                                            >
                                                {showPassword ? (
                                                    <EyeOff className="h-4 w-4" />
                                                ) : (
                                                    <Eye className="h-4 w-4" />
                                                )}
                                            </button>
                                        </div>
                                    </div>

                                    {/* Save Login Details & Keep Signed In Toggle */}
                                    <label className="flex items-start gap-2.5 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={saveLoginDetails}
                                            onChange={(e) => setSaveLoginDetails(e.target.checked)}
                                            className="mt-0.5 rounded border-slate-300 text-primary focus:ring-primary"
                                        />
                                        <span className="text-[11px] leading-snug text-slate-600">
                                            <strong className="text-slate-900">
                                                Save login details &amp; keep me signed in
                                            </strong>{" "}
                                            <span className="block text-[10px] text-slate-500">
                                                Stay signed in across restarts and auto-sync updates on
                                                launch.
                                            </span>
                                        </span>
                                    </label>

                                    <button
                                        type="submit"
                                        disabled={isLoading}
                                        className="w-full h-11 rounded-xl bg-primary text-white font-black text-sm shadow-lg shadow-primary/20 hover:opacity-95 transition flex items-center justify-center gap-2 disabled:opacity-60"
                                    >
                                        {isLoading ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            <CheckCircle2 className="h-4 w-4" />
                                        )}
                                        Sign In to Portal
                                    </button>
                                </form>
                            )}
                        </>
                    )}

                    {/* Onboarding & Utility Links */}
                    <div className="w-full mt-5 pt-4 border-t border-slate-100 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
                            {onOpenWelcomeGateway && (
                                <button
                                    type="button"
                                    onClick={onOpenWelcomeGateway}
                                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-slate-700 transition"
                                >
                                    <RotateCcw className="h-3 w-3" /> Switch Role
                                </button>
                            )}
                            {onOpenRegister && (
                                <button
                                    type="button"
                                    onClick={onOpenRegister}
                                    className="inline-flex items-center gap-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1.5 text-amber-800 transition"
                                >
                                    <Building2 className="h-3 w-3" /> Register New School
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => triggerAppUpdateCheck()}
                                title={`Check for App Updates (v${appVersion})`}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-slate-700 transition"
                            >
                                <RefreshCw className="h-3 w-3" /> Updates (v{appVersion})
                            </button>
                            <button
                                type="button"
                                onClick={cycleTheme}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-slate-700 transition"
                            >
                                {themeMode === "light" ? (
                                    <Sun className="h-3 w-3 text-amber-500" />
                                ) : themeMode === "dark" ? (
                                    <Moon className="h-3 w-3 text-indigo-600" />
                                ) : (
                                    <Monitor className="h-3 w-3 text-slate-500" />
                                )}
                                <span className="capitalize">{themeMode}</span>
                            </button>
                            {IS_DEV_BUILD && (
                                <button
                                    type="button"
                                    onClick={() => setShowServerConfig((v) => !v)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-slate-600 transition"
                                >
                                    <Server className="h-3 w-3" />
                                    {activePortalUrl.replace(/^https?:\/\//, "")}
                                </button>
                            )}
                        </div>

                        {IS_DEV_BUILD && showServerConfig && (
                            <div className="w-full pt-2">
                                <DevServerConfig
                                    compact
                                    onServerChanged={(url) => {
                                        setActivePortalUrl(url);
                                        setError(null);
                                    }}
                                />
                            </div>
                        )}
                        <p className="text-[10px] font-bold text-slate-400 text-center tracking-wider pt-1">
                            GenAlpha OMR Engine v{appVersion}
                        </p>
                    </div>
                </div>
            </div>

            {/* Right side: Branding Banner (begins on Login page using brand-hero.png) */}
            <div className="relative hidden w-0 flex-1 lg:block bg-primary">
                <img
                    className="absolute inset-0 h-full w-full object-cover"
                    src="/brand-hero.png"
                    alt="GenAlpha OMR Portal Workspace"
                />
                <div className="absolute inset-0 bg-primary/55 mix-blend-multiply" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/35 to-transparent" />

                <div className="absolute bottom-16 left-16 right-16 text-white z-10 space-y-4">
                    <h2 className="text-5xl font-extrabold leading-tight">
                        Fast. Accurate. <br />
                        All-In-One Portal.
                    </h2>
                    <p className="text-xl text-slate-200 max-w-lg leading-relaxed">
                        Sign in as Examiner, Campus Admin, or School Director to manage assessments,
                        generate A4 bubble sheets, verify results, and scan scripts inside one app.
                    </p>
                </div>
            </div>
        </div>
    );
}
