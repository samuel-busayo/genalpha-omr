import React, { useState, useEffect } from "react";
import {
    Lock,
    UserCheck,
    Globe,
    Loader2,
    ArrowRight,
    Building2,
    RefreshCw,
    RotateCcw,
    Server,
    Eye,
    EyeOff,
    Sun,
    Moon,
    Monitor,
} from "lucide-react";
import {
    loginExaminer,
    Examiner,
    SchoolConfig,
    getSchoolConfig,
    saveSchoolConfig,
    clearSchoolConfig,
    fetchSchoolMetadata,
    mergeSchoolConfig,
} from "../lib/auth";
import { IS_DEV_BUILD, getPortalBaseUrl, resolvePortalAssetUrl } from "../lib/config";
import { getThemeMode, setThemeMode, THEME_CHANGED_EVENT, type ThemeMode } from "../lib/theme";
import { DevServerConfig } from "./DevServerConfig";
import { triggerAppUpdateCheck } from "./UpdateChecker";

interface LoginProps {
    onLoginSuccess: (examiner: Examiner) => void;
}

export function Login({ onLoginSuccess }: LoginProps) {
    const [isLoading, setIsLoading] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    // App State: Stage 1 (School Provisioning) vs Stage 2 (Examiner Login)
    const [schoolConfig, setSchoolConfig] = useState<SchoolConfig | null>(null);
    const [subdomainInput, setSubdomainInput] = useState("");
    const [identifier, setIdentifier] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [campusId, setCampusId] = useState("");
    const [showServerConfig, setShowServerConfig] = useState(IS_DEV_BUILD);
    const [activePortalUrl, setActivePortalUrl] = useState(() => getPortalBaseUrl());
    const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getThemeMode());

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
        const checkConfig = async () => {
            const config = await getSchoolConfig();
            if (config) {
                setSchoolConfig(config);
                if (config.isMultiCampus && config.campusId) {
                    setCampusId(config.campusId);
                }
            }
        };
        checkConfig();
    }, []);

    const handleProvision = async (e: React.FormEvent) => {
        e.preventDefault();
        const cleanSub = subdomainInput.trim().toLowerCase();
        if (!cleanSub) return;

        setIsLoading(true);
        setError(null);
        setStatusMessage("Finding your school...");

        const result = await fetchSchoolMetadata(cleanSub, (msg) => setStatusMessage(msg));
        if (result.success && result.config) {
            const cfg = mergeSchoolConfig(null, result.config);
            await saveSchoolConfig(cfg);
            setSchoolConfig(cfg);
            setCampusId("");
            setStatusMessage(null);
        } else {
            setError(result.error || "Could not connect to that school.");
            setStatusMessage(null);
        }
        setIsLoading(false);
    };

    const handleSwitchSchool = async () => {
        await clearSchoolConfig();
        setSchoolConfig(null);
        setCampusId("");
        setError(null);
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!schoolConfig) return;

        if (schoolConfig.isMultiCampus && !campusId) {
            setError("Please select your campus.");
            return;
        }

        setIsLoading(true);
        setError(null);
        setStatusMessage("Signing you in...");

        const result = await loginExaminer(
            schoolConfig.subdomain,
            identifier,
            password,
            (msg) => setStatusMessage(msg),
            schoolConfig.isMultiCampus ? campusId : undefined
        );

        if (result.success && result.examiner) {
            if (schoolConfig.isMultiCampus && campusId) {
                const remembered = { ...schoolConfig, campusId };
                await saveSchoolConfig(remembered).catch(() => { });
                setSchoolConfig(remembered);
            }
            setStatusMessage(null);
            onLoginSuccess(result.examiner);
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
            setError(result.error || "Examiner login failed");
            setStatusMessage(null);
            setIsLoading(false);
        }
    };

    const getFullLogoUrl = (url?: string) => resolvePortalAssetUrl(url);

    return (
        <div className="h-screen w-full bg-white overflow-hidden flex font-sans">
            {/* Left side: Form */}
            <div className="flex w-full flex-col justify-center px-4 sm:px-8 lg:flex-none lg:w-[460px] xl:w-[500px] lg:px-12 xl:px-20 bg-white z-20 relative shadow-2xl h-full overflow-y-auto">
                <div className="mx-auto w-full max-w-sm sm:max-w-md flex flex-col items-center text-center py-4 sm:py-6 lg:py-8 my-auto">
                    {/* Logo Section */}
                    <div className="flex flex-col items-center mb-3 sm:mb-4">
                        {schoolConfig?.logoUrl ? (
                            <img
                                src={getFullLogoUrl(schoolConfig.logoUrl) || ""}
                                alt="Institution Logo"
                                className="h-14 sm:h-16 lg:h-20 w-auto object-contain drop-shadow-sm"
                            />
                        ) : (
                            <div className="flex items-center gap-2.5">
                                <img
                                    src="/icon.png"
                                    alt="GenAlpha OMR"
                                    className="h-11 w-11 rounded-xl object-contain shadow-md"
                                />
                                <span className="text-lg sm:text-xl font-black tracking-tight text-primary">
                                    GenAlpha OMR
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Heading */}
                    <div className="mt-1 mb-4 sm:mb-6">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-indigo-50 text-indigo-700 border border-indigo-200 mb-2">
                            <UserCheck className="h-3 w-3" />
                            Examiner Sign In
                        </span>
                        <h2 className="text-lg sm:text-xl lg:text-[22px] font-extrabold text-primary tracking-tight leading-tight capitalize">
                            {schoolConfig
                                ? `Sign in to ${schoolConfig.name}`
                                : "Connect to Your School"}
                        </h2>
                        <p className="mt-1 text-[11px] sm:text-[12px] font-medium text-slate-500 leading-relaxed">
                            {schoolConfig
                                ? "Enter your Examiner Email or ID and Password to download exams and scan answer sheets."
                                : "Enter your school code (subdomain) to get started."}
                        </p>
                    </div>

                    {/* Error Message */}
                    {error && (
                        <div className="w-full p-3 bg-red-50 border border-red-100 text-red-600 text-[11px] font-bold rounded-xl mb-4">
                            {error}
                        </div>
                    )}

                    {/* Connection / Progress Status */}
                    {isLoading && statusMessage && (
                        <div className="w-full p-2.5 sm:p-3 bg-blue-50/90 border border-blue-200 text-blue-700 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 mb-4 animate-pulse">
                            <Loader2 className="h-4 w-4 animate-spin text-blue-600 shrink-0" />
                            <span>{statusMessage}</span>
                        </div>
                    )}

                    {/* Form */}
                    <div className="w-full text-left">
                        {!schoolConfig ? (
                            <form onSubmit={handleProvision} className="space-y-3">
                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400 pl-1">
                                        School Code (Subdomain)
                                    </label>
                                    <div className="relative group">
                                        <Globe className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-primary transition-colors" />
                                        <input
                                            type="text"
                                            value={subdomainInput}
                                            onChange={(e) =>
                                                setSubdomainInput(e.target.value.toLowerCase())
                                            }
                                            placeholder="e.g. honeyland or honeyland.genalphaedtech.com"
                                            className="input-field w-full pl-11 h-10 sm:h-11"
                                            required
                                            disabled={isLoading}
                                        />
                                    </div>
                                </div>
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className="btn-primary w-full flex items-center justify-center gap-2 sm:gap-3 mt-3 sm:mt-4 h-10 sm:h-11"
                                >
                                    {isLoading ? (
                                        <Loader2 className="h-4 w-4 animate-spin text-white" />
                                    ) : (
                                        <>
                                            Connect School <ArrowRight className="h-4 w-4" />
                                        </>
                                    )}
                                </button>
                            </form>
                        ) : (
                            <form onSubmit={handleLogin} className="space-y-2.5 sm:space-y-3">
                                {schoolConfig.isMultiCampus && (
                                    <div className="space-y-1">
                                        <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400 pl-1">
                                            Select Campus
                                        </label>
                                        <div className="relative group">
                                            <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-primary transition-colors pointer-events-none" />
                                            <select
                                                value={campusId}
                                                onChange={(e) => {
                                                    setCampusId(e.target.value);
                                                    setError(null);
                                                }}
                                                className="input-field w-full pl-11 h-10 sm:h-11 text-xs sm:text-sm appearance-none cursor-pointer"
                                                required
                                                disabled={isLoading}
                                            >
                                                <option value="" disabled>
                                                    Choose your assigned campus
                                                </option>
                                                {(schoolConfig.campuses || []).map((c) => (
                                                    <option key={c.id} value={c.id}>
                                                        {c.campusName?.trim() || c.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400 pl-1">
                                        Examiner Email or ID
                                    </label>
                                    <div className="relative group">
                                        <UserCheck className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-primary transition-colors" />
                                        <input
                                            type="text"
                                            value={identifier}
                                            onChange={(e) => setIdentifier(e.target.value)}
                                            placeholder="examiner@school.edu or EXM-2026-XXXX"
                                            className="input-field w-full pl-11 h-10 sm:h-11 text-xs sm:text-sm"
                                            required
                                            disabled={isLoading}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400 pl-1">
                                        Password
                                    </label>
                                    <div className="relative group">
                                        <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-primary transition-colors pointer-events-none" />
                                        <input
                                            type={showPassword ? "text" : "password"}
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="Enter your password"
                                            className="input-field w-full pl-11 pr-11 h-10 sm:h-11 text-xs sm:text-sm"
                                            required
                                            disabled={isLoading}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword((prev) => !prev)}
                                            disabled={isLoading}
                                            aria-label={showPassword ? "Hide password" : "Show password"}
                                            title={showPassword ? "Hide password" : "Show password"}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                                        >
                                            {showPassword ? (
                                                <EyeOff className="h-4 w-4" />
                                            ) : (
                                                <Eye className="h-4 w-4" />
                                            )}
                                        </button>
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className="btn-primary w-full flex items-center justify-center gap-2 sm:gap-3 mt-3 h-10 sm:h-11"
                                >
                                    {isLoading ? (
                                        <Loader2 className="h-4 w-4 animate-spin text-white" />
                                    ) : (
                                        <>
                                            Sign In <ArrowRight className="h-4 w-4" />
                                        </>
                                    )}
                                </button>
                            </form>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="mt-4 sm:mt-6 pt-3 sm:pt-4 border-t border-slate-100 w-full flex flex-col items-center gap-2 sm:gap-3">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] flex items-center justify-center gap-2">
                            <span className="h-px w-6 sm:w-8 bg-slate-200" />
                            GenAlpha OMR v0.0.6
                        </p>

                        <div className="flex items-center justify-center gap-2.5 flex-wrap">
                            {schoolConfig && (
                                <button
                                    type="button"
                                    onClick={handleSwitchSchool}
                                    className="text-[10px] font-bold text-slate-500 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg transition-all uppercase tracking-widest flex items-center gap-1.5"
                                >
                                    <RotateCcw className="w-3 h-3" />
                                    Switch School
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={triggerAppUpdateCheck}
                                className="text-[10px] font-bold text-primary bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 py-1 rounded-lg transition-all uppercase tracking-widest flex items-center gap-1.5"
                            >
                                <RefreshCw className="w-3 h-3" />
                                Check Updates
                            </button>

                            <button
                                type="button"
                                onClick={cycleTheme}
                                className="text-[10px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 py-1 rounded-lg transition-all uppercase tracking-widest flex items-center gap-1.5"
                                title="Switch app theme (Light, Dark, or System)"
                            >
                                {themeMode === "dark" ? (
                                    <Moon className="w-3 h-3" />
                                ) : themeMode === "light" ? (
                                    <Sun className="w-3 h-3" />
                                ) : (
                                    <Monitor className="w-3 h-3" />
                                )}
                                {themeMode === "system"
                                    ? "System"
                                    : themeMode === "dark"
                                        ? "Dark"
                                        : "Light"}
                            </button>

                            {IS_DEV_BUILD && (
                                <button
                                    type="button"
                                    onClick={() => setShowServerConfig((v) => !v)}
                                    className="text-[10px] font-mono font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5"
                                >
                                    <Server className="w-3 h-3 text-primary" />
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
                    </div>
                </div>
            </div>

            {/* Right side: Branding Banner */}
            <div className="relative hidden w-0 flex-1 lg:block bg-primary">
                <img
                    className="absolute inset-0 h-full w-full object-cover opacity-25"
                    src="/portalLogin_image.png"
                    alt="OMR Grading Environment"
                />
                <div className="absolute inset-0 bg-primary/80" />

                <div className="absolute bottom-16 left-16 right-16 text-white z-10 space-y-4">
                    <h2 className="text-5xl font-extrabold leading-tight">
                        Fast. Accurate. <br />
                        Works Offline.
                    </h2>
                    <p className="text-xl text-slate-200 max-w-lg leading-relaxed">
                        Built for School Examiners. Download your exams, scan student answer sheets with your camera even without internet, and upload results when you reconnect.
                    </p>
                </div>
            </div>
        </div>
    );
}
