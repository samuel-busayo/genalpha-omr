import React, { useState } from "react";
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    Building2,
    Check,
    CheckCircle2,
    Globe,
    Layers,
    Loader2,
    Monitor,
    Moon,
    ScanLine,
    Sun,
    UserCheck,
    Users,
} from "lucide-react";
import {
    fetchSchoolMetadata,
    mergeSchoolConfig,
    normalizeSubdomainInput,
    saveSchoolConfig,
    type SchoolConfig,
} from "../../lib/auth";
import { getThemeMode, setThemeMode, type ThemeMode } from "../../lib/theme";
import { useAppVersion } from "../../lib/useAppVersion";

interface WelcomeGatewayProps {
    onSchoolConnected: (
        school: SchoolConfig,
        persona: "EXAMINER" | "OWNER"
    ) => void;
    onSelectNewOwner: () => void;
    onSkipToLogin: () => void;
}

type OnboardingStage =
    | "guide"
    | "question-role"
    | "question-owner"
    | "question-connect";

const GUIDE_SLIDES = [
    {
        icon: ScanLine,
        title: "Welcome to GenAlpha OMR",
        body: "One calm desktop and mobile workspace built for schools, directors, and examiners.",
    },
    {
        icon: Building2,
        title: "Tailored for Every Role",
        body: "School owners manage campuses, exams, and results while examiners scan answer sheets even offline.",
    },
    {
        icon: Globe,
        title: "Portal & Sheets in One Place",
        body: "Design print-ready A4 bubble sheets, sync scripts, and save documents directly inside the app.",
    },
] as const;

export function WelcomeGateway({
    onSchoolConnected,
    onSelectNewOwner,
    onSkipToLogin,
}: WelcomeGatewayProps) {
    const [stage, setStage] = useState<OnboardingStage>("guide");
    const [guideIndex, setGuideIndex] = useState(0);
    const [selectedPersona, setSelectedPersona] = useState<"EXAMINER" | "OWNER" | null>(
        null
    );
    const [subdomainInput, setSubdomainInput] = useState("");
    const appVersion = useAppVersion();
    const [isConnecting, setIsConnecting] = useState(false);
    const [connectError, setConnectError] = useState<string | null>(null);
    const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getThemeMode());

    const cycleTheme = () => {
        const order: ThemeMode[] = ["system", "light", "dark"];
        const next = order[(order.indexOf(themeMode) + 1) % order.length]!;
        setThemeMode(next);
        setThemeModeState(next);
    };

    const activeSlide = GUIDE_SLIDES[guideIndex]!;
    const SlideIcon = activeSlide.icon;

    const handleNextGuide = () => {
        if (guideIndex < GUIDE_SLIDES.length - 1) {
            setGuideIndex((idx) => idx + 1);
        } else {
            setStage("question-role");
        }
    };

    const handleSkipGuide = () => {
        setStage("question-role");
    };

    const handlePickPersona = (persona: "EXAMINER" | "OWNER") => {
        setSelectedPersona(persona);
        setConnectError(null);
        if (persona === "EXAMINER") {
            setStage("question-connect");
        } else {
            setStage("question-owner");
        }
    };

    const handleConnectSchool = async (e: React.FormEvent) => {
        e.preventDefault();
        const clean = normalizeSubdomainInput(subdomainInput);
        if (!clean) {
            setConnectError("Please enter your school portal code to continue.");
            return;
        }
        setIsConnecting(true);
        setConnectError(null);
        const result = await fetchSchoolMetadata(clean);
        setIsConnecting(false);
        if (!result.success || !result.config) {
            setConnectError(
                result.error || "Could not find a school portal matching that address."
            );
            return;
        }
        const cfg = mergeSchoolConfig(null, result.config);
        await saveSchoolConfig(cfg).catch(() => { });
        onSchoolConnected(cfg, selectedPersona || "EXAMINER");
    };

    const stepLabel =
        stage === "guide"
            ? `Guide ${guideIndex + 1} of ${GUIDE_SLIDES.length}`
            : stage === "question-role"
                ? "Question 1 of 2"
                : stage === "question-owner"
                    ? "Question 2 of 2"
                    : "Connect School";

    return (
        <div className="h-dvh w-full bg-white overflow-y-auto overflow-x-hidden flex flex-col justify-between gap-6 px-4 sm:px-10 safe-area-pt safe-area-pb-ime font-sans transition-colors">
            {/* Minimal Top Bar — NO portal branding banner yet */}
            <header className="max-w-3xl w-full mx-auto flex items-center justify-between gap-2.5 min-w-0 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                    <img
                        src="/icon.png"
                        alt="GenAlpha OMR"
                        className="h-8 w-8 rounded-xl object-contain omr-brand-badge border border-slate-200 bg-white p-1 shrink-0"
                    />
                    <span className="text-xs font-semibold text-slate-500 tracking-wide">
                        {stepLabel}
                    </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={cycleTheme}
                        title={`Theme: ${themeMode}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 transition"
                    >
                        {themeMode === "light" ? (
                            <Sun className="h-3.5 w-3.5 text-amber-500" />
                        ) : themeMode === "dark" ? (
                            <Moon className="h-3.5 w-3.5 text-indigo-500" />
                        ) : (
                            <Monitor className="h-3.5 w-3.5 text-slate-500" />
                        )}
                        <span className="capitalize hidden sm:inline">{themeMode}</span>
                    </button>
                </div>
            </header>

            {/* Centered Interactive Stage */}
            <main className="my-auto py-8 max-w-lg w-full mx-auto">
                {stage === "guide" && (
                    <div
                        key={`slide-${guideIndex}`}
                        className="text-center space-y-7 omr-fade-up"
                    >
                        <div className="mx-auto h-16 w-16 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-primary shadow-sm">
                            <SlideIcon className="h-7 w-7" />
                        </div>

                        <div className="space-y-3 max-w-md mx-auto">
                            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-snug">
                                {activeSlide.title}
                            </h1>
                            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                                {activeSlide.body}
                            </p>
                        </div>

                        {/* Interactive Step Dots */}
                        <div className="flex items-center justify-center gap-2 pt-1">
                            {GUIDE_SLIDES.map((s, idx) => (
                                <button
                                    key={s.title}
                                    type="button"
                                    onClick={() => setGuideIndex(idx)}
                                    aria-label={`Welcome step ${idx + 1}`}
                                    className={`h-2 rounded-full transition-all duration-300 ${idx === guideIndex
                                        ? "w-7 bg-primary"
                                        : "w-2 bg-slate-300 hover:bg-slate-400"
                                        }`}
                                />
                            ))}
                        </div>

                        {/* Centered Next + Skip Controls */}
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                            {guideIndex > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setGuideIndex((idx) => Math.max(0, idx - 1))}
                                    className="w-full sm:w-auto px-5 h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition inline-flex items-center justify-center gap-1.5"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                    Back
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={handleNextGuide}
                                className="w-full sm:w-44 h-11 rounded-xl bg-primary text-white text-sm font-bold hover:opacity-95 active:scale-[0.98] transition inline-flex items-center justify-center gap-2 shadow-md shadow-primary/15"
                            >
                                Next
                                <ArrowRight className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                onClick={handleSkipGuide}
                                className="w-full sm:w-auto px-6 h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-sm font-semibold transition"
                            >
                                Skip
                            </button>
                        </div>
                    </div>
                )}

                {stage === "question-role" && (
                    <div key="q-role" className="space-y-6 omr-fade-up">
                        <div className="text-center space-y-2">
                            <p className="text-xs font-bold uppercase tracking-widest text-primary">
                                Question 1
                            </p>
                            <h2 className="text-2xl sm:text-[26px] font-extrabold text-slate-900 tracking-tight">
                                Are you an Examiner or a School Owner?
                            </h2>
                            <p className="text-sm text-slate-500">
                                Choose your role so we can prepare the right setup step.
                            </p>
                        </div>

                        <div className="space-y-3">
                            <button
                                type="button"
                                onClick={() => handlePickPersona("EXAMINER")}
                                className={`w-full text-left rounded-2xl border-2 p-4 sm:p-5 transition-all group flex items-start gap-4 ${selectedPersona === "EXAMINER"
                                    ? "border-primary bg-indigo-50/40"
                                    : "border-slate-200 hover:border-primary/60 hover:bg-slate-50"
                                    }`}
                            >
                                <div className="h-11 w-11 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
                                    <UserCheck className="h-5 w-5" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-base font-bold text-slate-900">
                                            Examiner
                                        </span>
                                        <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary group-hover:translate-x-0.5 transition" />
                                    </div>
                                    <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                                        Connect to your school, scan OMR scripts, and sync results.
                                    </p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => handlePickPersona("OWNER")}
                                className={`w-full text-left rounded-2xl border-2 p-4 sm:p-5 transition-all group flex items-start gap-4 ${selectedPersona === "OWNER"
                                    ? "border-primary bg-amber-50/30"
                                    : "border-slate-200 hover:border-primary/60 hover:bg-slate-50"
                                    }`}
                            >
                                <div className="h-11 w-11 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                                    <Building2 className="h-5 w-5" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-base font-bold text-slate-900">
                                            School Owner (Admin / Director)
                                        </span>
                                        <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary group-hover:translate-x-0.5 transition" />
                                    </div>
                                    <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                                        Create a new school portal or open an existing administration workspace.
                                    </p>
                                </div>
                            </button>
                        </div>

                        <div className="flex justify-center pt-1">
                            <button
                                type="button"
                                onClick={() => {
                                    setGuideIndex(GUIDE_SLIDES.length - 1);
                                    setStage("guide");
                                }}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-primary transition"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" /> Back to Welcome Guide
                            </button>
                        </div>
                    </div>
                )}

                {stage === "question-owner" && (
                    <div key="q-owner" className="space-y-6 omr-fade-up">
                        <div className="text-center space-y-2">
                            <p className="text-xs font-bold uppercase tracking-widest text-primary">
                                Question 2
                            </p>
                            <h2 className="text-2xl sm:text-[26px] font-extrabold text-slate-900 tracking-tight">
                                Are you a new user or an existing school?
                            </h2>
                            <p className="text-sm text-slate-500">
                                You can launch a brand-new school domain or connect one you already have.
                            </p>
                        </div>

                        <div className="space-y-3">
                            <button
                                type="button"
                                onClick={onSelectNewOwner}
                                className="w-full text-left rounded-2xl border-2 border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/30 p-4 sm:p-5 transition-all group flex items-start gap-4"
                            >
                                <div className="h-11 w-11 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                                    <Layers className="h-5 w-5" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-base font-bold text-slate-900">
                                            New User — Register School
                                        </span>
                                        <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition" />
                                    </div>
                                    <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                                        Create your dedicated school domain (Single or Multi-Campus).
                                    </p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => setStage("question-connect")}
                                className="w-full text-left rounded-2xl border-2 border-slate-200 hover:border-primary hover:bg-slate-50 p-4 sm:p-5 transition-all group flex items-start gap-4"
                            >
                                <div className="h-11 w-11 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
                                    <Users className="h-5 w-5" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-base font-bold text-slate-900">
                                            Existing User — Connect School
                                        </span>
                                        <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary group-hover:translate-x-0.5 transition" />
                                    </div>
                                    <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                                        Link this app to your existing school portal domain.
                                    </p>
                                </div>
                            </button>
                        </div>

                        <div className="flex justify-center pt-1">
                            <button
                                type="button"
                                onClick={() => setStage("question-role")}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-primary transition"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" /> Back
                            </button>
                        </div>
                    </div>
                )}

                {stage === "question-connect" && (
                    <form
                        key="q-connect"
                        onSubmit={handleConnectSchool}
                        className="space-y-6 omr-fade-up"
                    >
                        <div className="text-center space-y-2">
                            <p className="text-xs font-bold uppercase tracking-widest text-primary">
                                Connect Workspace
                            </p>
                            <h2 className="text-2xl sm:text-[26px] font-extrabold text-slate-900 tracking-tight">
                                Enter your school portal domain
                            </h2>
                            <p className="text-sm text-slate-500">
                                Type the school subdomain you received at registration (e.g.{" "}
                                <span className="font-mono font-semibold text-slate-700">
                                    kingsway
                                </span>
                                ).
                            </p>
                        </div>

                        {connectError && (
                            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold text-rose-700">
                                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                                <span>{connectError}</span>
                            </div>
                        )}

                        <div className="space-y-3">
                            <div className="flex items-center rounded-xl border-2 border-slate-200 bg-slate-50 overflow-hidden focus-within:border-primary focus-within:bg-white transition">
                                <Globe className="h-4 w-4 text-slate-400 ml-3.5 shrink-0" />
                                <input
                                    type="text"
                                    autoFocus
                                    required
                                    value={subdomainInput}
                                    onChange={(e) => {
                                        setSubdomainInput(e.target.value);
                                        if (connectError) setConnectError(null);
                                    }}
                                    placeholder="yourschool"
                                    className="flex-1 min-w-0 h-12 bg-transparent px-2.5 sm:px-3 text-sm sm:text-base font-semibold text-slate-900 focus:outline-none"
                                />
                                <span className="px-2.5 sm:px-3.5 h-12 flex items-center text-[11px] sm:text-xs font-mono font-semibold text-slate-500 bg-slate-100 border-l border-slate-200 shrink-0">
                                    .omrtech.app
                                </span>
                            </div>

                            <button
                                type="submit"
                                disabled={isConnecting || !subdomainInput.trim()}
                                className="w-full h-12 rounded-xl bg-primary text-white text-sm font-bold hover:opacity-95 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-50 shadow-md shadow-primary/15"
                            >
                                {isConnecting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Verifying School Portal...
                                    </>
                                ) : (
                                    <>
                                        <Check className="h-4 w-4" />
                                        Connect &amp; Continue to Sign In
                                    </>
                                )}
                            </button>
                        </div>

                        <div className="flex justify-center pt-1">
                            <button
                                type="button"
                                onClick={() =>
                                    setStage(
                                        selectedPersona === "OWNER"
                                            ? "question-owner"
                                            : "question-role"
                                    )
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-primary transition"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" /> Back
                            </button>
                        </div>
                    </form>
                )}
            </main>

            {/* Quiet Bottom Utility Strip */}
            <footer className="max-w-3xl w-full mx-auto pt-4 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-400 shrink-0">
                <span className="flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    GenAlpha OMR v{appVersion}
                </span>
                <button
                    type="button"
                    onClick={onSkipToLogin}
                    className="font-semibold text-slate-500 hover:text-primary transition"
                >
                    Already connected? Sign in
                </button>
            </footer>
        </div>
    );
}
