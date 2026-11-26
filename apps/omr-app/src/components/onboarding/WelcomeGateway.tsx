import { useState } from "react";
import {
    ArrowLeft,
    ArrowRight,
    Building2,
    CheckCircle2,
    Globe,
    Layers,
    Monitor,
    Moon,
    ScanLine,
    ShieldCheck,
    Sparkles,
    Sun,
    UserCheck,
    Users,
} from "lucide-react";
import { getThemeMode, setThemeMode, type ThemeMode } from "../../lib/theme";

interface WelcomeGatewayProps {
    onSelectExaminer: () => void;
    onSelectExistingOwner: () => void;
    onSelectNewOwner: () => void;
    onSkipToLogin: () => void;
}

export function WelcomeGateway({
    onSelectExaminer,
    onSelectExistingOwner,
    onSelectNewOwner,
    onSkipToLogin,
}: WelcomeGatewayProps) {
    const [step, setStep] = useState<"welcome" | "persona" | "owner-type">("welcome");
    const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getThemeMode());

    const cycleTheme = () => {
        const order: ThemeMode[] = ["system", "light", "dark"];
        const next = order[(order.indexOf(themeMode) + 1) % order.length]!;
        setThemeMode(next);
        setThemeModeState(next);
    };

    return (
        <div className="h-screen w-full bg-white overflow-hidden flex flex-col lg:flex-row font-sans">
            {/* Left / Main Interactive Gateway Panel */}
            <div className="flex-1 lg:flex-none lg:w-[540px] xl:w-[580px] h-full overflow-y-auto bg-white z-20 relative shadow-2xl px-5 sm:px-10 py-6 safe-area-pt safe-area-pb flex flex-col justify-between">
                {/* Top Header */}
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <img
                            src="/icon.png"
                            alt="GenAlpha OMR"
                            className="h-10 w-10 rounded-xl object-contain shadow-sm border border-slate-100 bg-white p-0.5 shrink-0"
                        />
                        <div className="min-w-0">
                            <img
                                src="/brand-logo.png"
                                alt="GenAlpha OMR"
                                onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                }}
                                className="h-6 w-auto object-contain"
                            />
                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                                Unified App Ecosystem v0.1.0
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={cycleTheme}
                            title={`Theme: ${themeMode}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition"
                        >
                            {themeMode === "light" ? (
                                <Sun className="h-3.5 w-3.5 text-amber-500" />
                            ) : themeMode === "dark" ? (
                                <Moon className="h-3.5 w-3.5 text-indigo-600" />
                            ) : (
                                <Monitor className="h-3.5 w-3.5 text-slate-500" />
                            )}
                            <span className="capitalize hidden sm:inline">{themeMode}</span>
                        </button>
                        <button
                            type="button"
                            onClick={onSkipToLogin}
                            className="text-xs font-bold text-slate-500 hover:text-primary px-2 py-1 rounded-lg hover:bg-slate-50 transition"
                        >
                            Sign In
                        </button>
                    </div>
                </div>

                {/* Main Wizard Content */}
                <div className="my-auto py-6 max-w-md mx-auto w-full space-y-6">
                    {step === "welcome" && (
                        <div className="space-y-6 animate-in fade-in duration-300">
                            <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-lg bg-slate-900">
                                <img
                                    src="/brand-hero.png"
                                    alt="GenAlpha OMR Optical Mark Recognition"
                                    onError={(e) => {
                                        e.currentTarget.src = "/portalLogin_image.png";
                                    }}
                                    className="w-full h-36 sm:h-44 object-cover"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/35 to-transparent flex items-end p-4">
                                    <div>
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950">
                                            <Sparkles className="h-3 w-3" />
                                            All-In-One School & Examiner Suite
                                        </span>
                                        <h1 className="text-xl sm:text-2xl font-black text-white mt-1.5 leading-tight">
                                            Welcome to GenAlpha OMR
                                        </h1>
                                    </div>
                                </div>
                            </div>

                            <p className="text-sm text-slate-600 leading-relaxed">
                                One unified desktop & mobile workspace for{" "}
                                <strong className="text-slate-900">Examiners</strong>,{" "}
                                <strong className="text-slate-900">Campus Admins</strong>, and{" "}
                                <strong className="text-slate-900">School Directors</strong> — with
                                built-in portal tools, sheet Downloads, and offline OMR vision scanning.
                            </p>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                                    <ScanLine className="h-4 w-4 text-primary" />
                                    <p className="text-xs font-extrabold text-slate-900">
                                        Offline Scanner
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                        Grade camera & gallery scripts anywhere.
                                    </p>
                                </div>
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                                    <Building2 className="h-4 w-4 text-amber-600" />
                                    <p className="text-xs font-extrabold text-slate-900">
                                        Full Portal In-App
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                        Manage exams, keys, students & sheets.
                                    </p>
                                </div>
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                                    <Globe className="h-4 w-4 text-emerald-600" />
                                    <p className="text-xs font-extrabold text-slate-900">
                                        Built-In Browser
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                        Print, export PDFs & browse in-suite.
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setStep("persona")}
                                className="w-full h-12 rounded-xl bg-primary text-white font-black text-sm shadow-lg shadow-primary/20 hover:opacity-95 transition flex items-center justify-center gap-2"
                            >
                                Get Started
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        </div>
                    )}

                    {step === "persona" && (
                        <div className="space-y-5 animate-in fade-in duration-200">
                            <button
                                type="button"
                                onClick={() => setStep("welcome")}
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-primary"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" /> Back
                            </button>

                            <div>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-indigo-50 text-indigo-700 border border-indigo-200 mb-2">
                                    Step 1 • Select Your Role
                                </span>
                                <h2 className="text-2xl font-black text-primary tracking-tight">
                                    Are you an Examiner or a School Owner?
                                </h2>
                                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                    We tailor your app workspace and setup path to match your role.
                                </p>
                            </div>

                            <div className="space-y-3">
                                <button
                                    type="button"
                                    onClick={onSelectExaminer}
                                    className="w-full text-left rounded-2xl border-2 border-slate-200 hover:border-primary hover:bg-indigo-50/40 p-4 transition-all group flex items-start gap-4 shadow-sm"
                                >
                                    <div className="h-12 w-12 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                                        <UserCheck className="h-6 w-6" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="text-sm font-black text-slate-900">
                                                I am an Examiner
                                            </h3>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary group-hover:translate-x-0.5 transition" />
                                        </div>
                                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                            Connect directly to your school domain to access exam
                                            packages, scan OMR scripts, and sync results.
                                        </p>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setStep("owner-type")}
                                    className="w-full text-left rounded-2xl border-2 border-slate-200 hover:border-amber-500 hover:bg-amber-50/40 p-4 transition-all group flex items-start gap-4 shadow-sm"
                                >
                                    <div className="h-12 w-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                                        <Building2 className="h-6 w-6" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="text-sm font-black text-slate-900">
                                                School Owner (Admin / Director)
                                            </h3>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-0.5 transition" />
                                        </div>
                                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                            Register a brand-new Single/Multi-Campus portal or connect
                                            to an existing school administration portal inside the app.
                                        </p>
                                    </div>
                                </button>
                            </div>
                        </div>
                    )}

                    {step === "owner-type" && (
                        <div className="space-y-5 animate-in fade-in duration-200">
                            <button
                                type="button"
                                onClick={() => setStep("persona")}
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-primary"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" /> Back to Role Selection
                            </button>

                            <div>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-50 text-amber-700 border border-amber-200 mb-2">
                                    Step 2 • School Owner Setup
                                </span>
                                <h2 className="text-2xl font-black text-primary tracking-tight">
                                    New or Existing School User?
                                </h2>
                                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                    Create your dedicated domain right now, or connect to your existing
                                    GenAlpha OMR portal.
                                </p>
                            </div>

                            <div className="space-y-3">
                                <button
                                    type="button"
                                    onClick={onSelectNewOwner}
                                    className="w-full text-left rounded-2xl border-2 border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/40 p-4 transition-all group flex items-start gap-4 shadow-sm"
                                >
                                    <div className="h-12 w-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                        <Layers className="h-6 w-6" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="text-sm font-black text-slate-900">
                                                New User — Register My School
                                            </h3>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 transition" />
                                        </div>
                                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                            Provision your dedicated{" "}
                                            <span className="font-mono text-emerald-700">
                                                school.omrtech.app
                                            </span>{" "}
                                            domain (Single or Multi-Campus) and manage both web & app.
                                        </p>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={onSelectExistingOwner}
                                    className="w-full text-left rounded-2xl border-2 border-slate-200 hover:border-primary hover:bg-indigo-50/40 p-4 transition-all group flex items-start gap-4 shadow-sm"
                                >
                                    <div className="h-12 w-12 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                                        <Users className="h-6 w-6" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="text-sm font-black text-slate-900">
                                                Existing User — Connect My Domain
                                            </h3>
                                            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary transition" />
                                        </div>
                                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                            Already registered? Enter your school domain to access the
                                            Admin or Director portal right inside this app.
                                        </p>
                                    </div>
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                    <span className="flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                        GenAlpha OMR Engine v0.1.0
                    </span>
                    <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                        Web + Desktop + Mobile
                    </span>
                </div>
            </div>

            {/* Right Showcase Side Banner — uses the Login Page Side Image */}
            <div className="relative hidden lg:flex flex-1 bg-slate-900 overflow-hidden">
                <img
                    className="absolute inset-0 h-full w-full object-cover"
                    src="/portalLogin_image.png"
                    alt="GenAlpha OMR Grading & Portal Environment"
                />
                <div className="absolute inset-0 bg-primary/60 mix-blend-multiply" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-900/45 to-slate-900/20" />

                <div className="relative z-10 mt-auto p-12 xl:p-16 text-white max-w-2xl space-y-5">
                    <div className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur-md border border-white/20 px-4 py-1.5 text-xs font-bold">
                        <Globe className="h-4 w-4 text-amber-300" />
                        Dedicated School Portals • Built-In In-Suite Browser
                    </div>
                    <h2 className="text-4xl xl:text-5xl font-black leading-tight tracking-tight">
                        One Unified Suite. <br />
                        Every OMR Role.
                    </h2>
                    <p className="text-base xl:text-lg text-slate-200 leading-relaxed max-w-xl">
                        Directors oversee multiple campuses, Admins design answer keys and print-ready
                        vector sheets, and Examiners grade scripts offline — all seamlessly connected.
                    </p>
                </div>
            </div>
        </div>
    );
}
