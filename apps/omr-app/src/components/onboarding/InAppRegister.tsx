import React, { useEffect, useState } from "react";
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    Building2,
    Check,
    CheckCircle2,
    Copy,
    Eye,
    EyeOff,
    Globe,
    Layers,
    Loader2,
    Monitor,
    Moon,
    ScrollText,
    ShieldCheck,
    Sun,
    X,
} from "lucide-react";
import {
    checkSubdomainAvailability,
    normalizeSubdomainInput,
    registerSchoolInApp,
    type RegisterSchoolResult,
} from "../../lib/auth";
import { openUrlInAppBrowser } from "../../lib/inAppBrowser";
import { getThemeMode, setThemeMode, type ThemeMode } from "../../lib/theme";

interface InAppRegisterProps {
    onBack: () => void;
    onContinueToLogin: (result: RegisterSchoolResult) => void;
}

export function InAppRegister({ onBack, onContinueToLogin }: InAppRegisterProps) {
    const [campusType, setCampusType] = useState<"SINGLE" | "MULTI">("SINGLE");
    const [schoolName, setSchoolName] = useState("");
    const [subdomain, setSubdomain] = useState("");
    const [schoolEmail, setSchoolEmail] = useState("");
    const [adminName, setAdminName] = useState("");
    const [adminRole, setAdminRole] = useState("Principal / Administrator");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [acceptedTerms, setAcceptedTerms] = useState(true);
    const [showTermsModal, setShowTermsModal] = useState(false);

    const [subStatus, setSubStatus] = useState<{
        checking: boolean;
        available?: boolean;
        reason?: string;
    }>({ checking: false });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successData, setSuccessData] = useState<RegisterSchoolResult | null>(null);
    const [copiedUrl, setCopiedUrl] = useState(false);
    const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getThemeMode());

    const cycleTheme = () => {
        const order: ThemeMode[] = ["system", "light", "dark"];
        const next = order[(order.indexOf(themeMode) + 1) % order.length]!;
        setThemeMode(next);
        setThemeModeState(next);
    };

    useEffect(() => {
        const clean = normalizeSubdomainInput(subdomain);
        if (!clean || clean.length < 3) {
            setSubStatus({ checking: false });
            return;
        }
        setSubStatus({ checking: true });
        const timer = setTimeout(async () => {
            const res = await checkSubdomainAvailability(clean);
            setSubStatus({
                checking: false,
                available: res.available,
                reason: res.reason,
            });
        }, 420);
        return () => clearTimeout(timer);
    }, [subdomain]);

    const handleCampusTypeChange = (type: "SINGLE" | "MULTI") => {
        setCampusType(type);
        setAdminRole(type === "MULTI" ? "School Director" : "Principal / Administrator");
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!acceptedTerms) {
            setError("Please review and accept the Terms & Conditions to continue.");
            return;
        }

        setIsSubmitting(true);
        const res = await registerSchoolInApp({
            campusType,
            schoolName: schoolName.trim(),
            subdomain: normalizeSubdomainInput(subdomain),
            schoolEmail: schoolEmail.trim(),
            adminName: adminName.trim(),
            adminRole: adminRole.trim() || (campusType === "MULTI" ? "School Director" : "Admin"),
            email: email.trim().toLowerCase(),
            password,
        });
        setIsSubmitting(false);

        if (!res.success) {
            setError(res.error || "Registration failed.");
            return;
        }
        setSuccessData(res);
    };

    const handleCopyPortalUrl = async () => {
        if (!successData?.portalUrl) return;
        try {
            await navigator.clipboard.writeText(successData.portalUrl);
            setCopiedUrl(true);
            setTimeout(() => setCopiedUrl(false), 2500);
        } catch {
            // Clipboard fallback ignored cleanly
        }
    };

    return (
        <div className="h-screen w-full bg-white overflow-hidden flex flex-col lg:flex-row font-sans">
            <div className="flex-1 lg:flex-none lg:w-[560px] xl:w-[600px] h-full overflow-y-auto bg-white z-20 shadow-2xl px-5 sm:px-10 py-6 safe-area-pt safe-area-pb flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 shrink-0">
                    {!successData ? (
                        <button
                            type="button"
                            onClick={onBack}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-primary"
                        >
                            <ArrowLeft className="h-4 w-4" /> Back
                        </button>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" /> Portal Provisioned
                        </span>
                    )}
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={cycleTheme}
                            title={`Theme: ${themeMode}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700"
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
                        <img src="/icon.png" alt="GenAlpha OMR" className="h-7 w-7 rounded-lg" />
                        <span className="text-sm font-black text-primary">GenAlpha OMR</span>
                    </div>
                </div>

                {successData ? (
                    /* Provisioned Dedicated Domain Guide */
                    <div className="my-auto py-8 max-w-md mx-auto w-full space-y-6 animate-in fade-in duration-300">
                        <div className="h-16 w-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                            <CheckCircle2 className="h-9 w-9" />
                        </div>

                        <div className="text-center space-y-2">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-100 text-emerald-800">
                                {successData.campusType === "MULTI"
                                    ? "Multi-Campus School Group Live"
                                    : "Dedicated School Portal Live"}
                            </span>
                            <h2 className="text-2xl font-black text-primary tracking-tight">
                                {successData.schoolName || schoolName} Is Ready!
                            </h2>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Your dedicated institutional domain has been created. You can sign in
                                through your browser anytime using the domain below — or click{" "}
                                <strong className="text-slate-900">Continue in App</strong> to sign in
                                and run everything directly inside GenAlpha OMR.
                            </p>
                        </div>

                        <div className="rounded-2xl border-2 border-indigo-100 bg-indigo-50/70 p-4 space-y-3">
                            <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-indigo-700">
                                <span className="flex items-center gap-1.5">
                                    <Globe className="h-3.5 w-3.5" />
                                    Your Dedicated Web Portal URL
                                </span>
                                <span className="text-emerald-700">Active</span>
                            </div>
                            <div className="flex items-center gap-2 rounded-xl bg-white border border-indigo-200 px-3 py-2.5">
                                <code className="text-xs sm:text-sm font-mono font-bold text-primary truncate flex-1">
                                    {successData.portalUrl}
                                </code>
                                <button
                                    type="button"
                                    onClick={handleCopyPortalUrl}
                                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 shrink-0"
                                >
                                    {copiedUrl ? (
                                        <>
                                            <Check className="h-3 w-3 text-emerald-600" /> Copied
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="h-3 w-3" /> Copy
                                        </>
                                    )}
                                </button>
                            </div>
                            <p className="text-[11px] text-slate-600 leading-relaxed">
                                <strong>Quick Guide:</strong> Share{" "}
                                <span className="font-mono text-primary font-bold">
                                    {successData.subdomain}.omrtech.app
                                </span>{" "}
                                with your Campus Admins and Examiners so they can connect inside this
                                app or sign in from any web browser.
                            </p>
                        </div>

                        <div className="space-y-2.5">
                            <button
                                type="button"
                                onClick={() => onContinueToLogin(successData)}
                                className="w-full h-12 rounded-xl bg-primary text-white font-black text-sm shadow-lg shadow-primary/20 hover:opacity-95 transition flex items-center justify-center gap-2"
                            >
                                Continue in App (Go to Login)
                                <ArrowRight className="h-4 w-4" />
                            </button>

                            {successData.portalUrl && (
                                <button
                                    type="button"
                                    onClick={() =>
                                        openUrlInAppBrowser(
                                            successData.portalUrl!,
                                            `${successData.schoolName || "School"} Web Portal`
                                        )
                                    }
                                    className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs transition flex items-center justify-center gap-2"
                                >
                                    <Globe className="h-3.5 w-3.5 text-primary" />
                                    Preview Web Portal in Built-In Browser
                                </button>
                            )}
                        </div>
                    </div>
                ) : (
                    /* Registration Form */
                    <form onSubmit={handleSubmit} className="py-5 max-w-lg mx-auto w-full space-y-4">
                        <div>
                            <h2 className="text-xl sm:text-2xl font-black text-primary tracking-tight">
                                Register Your School Portal
                            </h2>
                            <p className="text-xs text-slate-500 mt-1">
                                Launch a dedicated GenAlpha OMR portal in under a minute.
                            </p>
                        </div>

                        {error && (
                            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2 text-xs font-semibold text-rose-700">
                                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                                <span>{error}</span>
                            </div>
                        )}

                        {/* Campus Structure Selector */}
                        <div className="grid grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => handleCampusTypeChange("SINGLE")}
                                className={`rounded-xl border-2 p-3 text-left transition ${
                                    campusType === "SINGLE"
                                        ? "border-primary bg-indigo-50/50"
                                        : "border-slate-200 hover:border-slate-300"
                                }`}
                            >
                                <div className="flex items-center gap-2">
                                    <Building2 className="h-4 w-4 text-primary" />
                                    <span className="text-xs font-black text-slate-900">
                                        Single Campus
                                    </span>
                                </div>
                                <p className="text-[10px] text-slate-500 mt-1">
                                    One school branch managed by a Principal / Admin.
                                </p>
                            </button>

                            <button
                                type="button"
                                onClick={() => handleCampusTypeChange("MULTI")}
                                className={`rounded-xl border-2 p-3 text-left transition ${
                                    campusType === "MULTI"
                                        ? "border-primary bg-indigo-50/50"
                                        : "border-slate-200 hover:border-slate-300"
                                }`}
                            >
                                <div className="flex items-center gap-2">
                                    <Layers className="h-4 w-4 text-amber-600" />
                                    <span className="text-xs font-black text-slate-900">
                                        Multi-Campus Group
                                    </span>
                                </div>
                                <p className="text-[10px] text-slate-500 mt-1">
                                    Up to 3 campuses overseen by a School Director.
                                </p>
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="sm:col-span-2">
                                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1">
                                    {campusType === "MULTI"
                                        ? "School Group / Network Name"
                                        : "School Name"}
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={schoolName}
                                    onChange={(e) => setSchoolName(e.target.value)}
                                    placeholder="e.g. Kingsway International College"
                                    className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                />
                            </div>

                            <div className="sm:col-span-2">
                                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1">
                                    Choose Portal Subdomain
                                </label>
                                <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 overflow-hidden focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary">
                                    <input
                                        type="text"
                                        required
                                        value={subdomain}
                                        onChange={(e) =>
                                            setSubdomain(
                                                e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")
                                            )
                                        }
                                        placeholder="kingsway"
                                        className="flex-1 h-10 bg-transparent px-3 text-sm font-mono font-bold text-slate-900 focus:outline-none"
                                    />
                                    <span className="px-3 text-xs font-mono font-semibold text-slate-500 bg-slate-100 h-10 flex items-center border-l border-slate-200">
                                        .omrtech.app
                                    </span>
                                </div>
                                {subdomain.length >= 3 && (
                                    <p
                                        className={`mt-1 text-[11px] font-semibold flex items-center gap-1 ${
                                            subStatus.checking
                                                ? "text-slate-500"
                                                : subStatus.available
                                                  ? "text-emerald-700"
                                                  : "text-rose-600"
                                        }`}
                                    >
                                        {subStatus.checking ? (
                                            <>
                                                <Loader2 className="h-3 w-3 animate-spin" /> Checking
                                                availability...
                                            </>
                                        ) : subStatus.available ? (
                                            <>
                                                <CheckCircle2 className="h-3 w-3" />{" "}
                                                {normalizeSubdomainInput(subdomain)}.omrtech.app is
                                                available!
                                            </>
                                        ) : (
                                            subStatus.reason || "Subdomain unavailable"
                                        )}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1">
                                    Official School Email
                                </label>
                                <input
                                    type="email"
                                    required
                                    value={schoolEmail}
                                    onChange={(e) => setSchoolEmail(e.target.value)}
                                    placeholder="info@school.edu"
                                    className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                />
                            </div>

                            <div>
                                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1">
                                    {campusType === "MULTI" ? "Director Name" : "Your Full Name"}
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={adminName}
                                    onChange={(e) => setAdminName(e.target.value)}
                                    placeholder="Dr. Adebayo"
                                    className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                />
                            </div>

                            <div>
                                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1">
                                    Role Title
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={adminRole}
                                    onChange={(e) => setAdminRole(e.target.value)}
                                    className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                />
                            </div>

                            <div>
                                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1">
                                    Login Email Address
                                </label>
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="director@school.edu"
                                    className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                />
                            </div>

                            <div className="sm:col-span-2">
                                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-1">
                                    Account Password
                                </label>
                                <div className="relative">
                                    <input
                                        type={showPassword ? "text" : "password"}
                                        required
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="Min 8 chars, upper, lower, number & symbol"
                                        className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((v) => !v)}
                                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                                    >
                                        {showPassword ? (
                                            <EyeOff className="h-4 w-4" />
                                        ) : (
                                            <Eye className="h-4 w-4" />
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer pt-1">
                            <input
                                type="checkbox"
                                checked={acceptedTerms}
                                onChange={(e) => setAcceptedTerms(e.target.checked)}
                                className="mt-0.5 rounded border-slate-300 text-primary focus:ring-primary"
                            />
                            <span>
                                I accept the GenAlpha OMR{" "}
                                <button
                                    type="button"
                                    onClick={() => setShowTermsModal(true)}
                                    className="font-bold text-primary underline"
                                >
                                    Terms & Conditions
                                </button>
                                .
                            </span>
                        </label>

                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full h-12 rounded-xl bg-primary text-white font-black text-sm shadow-lg shadow-primary/20 hover:opacity-95 transition flex items-center justify-center gap-2 disabled:opacity-60"
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Provisioning School Portal...
                                </>
                            ) : (
                                <>
                                    Create Dedicated School Portal
                                    <ArrowRight className="h-4 w-4" />
                                </>
                            )}
                        </button>
                    </form>
                )}
            </div>

            {/* Right Side Image Panel */}
            <div className="relative hidden lg:flex flex-1 bg-slate-900 overflow-hidden">
                <img
                    className="absolute inset-0 h-full w-full object-cover"
                    src="/portalLogin_image.png"
                    alt="Exam & School Portal Environment"
                />
                <div className="absolute inset-0 bg-primary/60 mix-blend-multiply" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/40 to-transparent" />
                <div className="relative z-10 mt-auto p-12 xl:p-16 text-white max-w-2xl space-y-4">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold border border-white/20">
                        <ShieldCheck className="h-3.5 w-3.5 text-amber-300" /> Instant Provisioning
                    </span>
                    <h2 className="text-4xl font-black leading-tight">
                        Precision OMR <br /> Grading Ecosystem
                    </h2>
                    <p className="text-base text-slate-200 max-w-lg leading-relaxed">
                        Generate custom OMR bubble sheets, manage Single or Multi-Campus teams, and
                        run offline examinations across Desktop, Mobile, and Web.
                    </p>
                </div>
            </div>

            {showTermsModal && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
                        <div className="p-5 bg-primary text-white flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <ScrollText className="h-4 w-4" />
                                <h3 className="font-black text-sm">
                                    GenAlpha OMR — Terms & Conditions
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowTermsModal(false)}
                                className="p-1 rounded-lg bg-white/10 hover:bg-white/20"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="p-5 overflow-y-auto text-xs text-slate-600 space-y-3 leading-relaxed">
                            <p>
                                <strong>1. Acceptance of Terms:</strong> By registering a school or
                                network on GenAlpha OMR, you agree to manage student records and
                                examination assets responsibly.
                            </p>
                            <p>
                                <strong>2. Trial & Billing:</strong> New schools receive a 1-month
                                free institutional trial before termly billing applies.
                            </p>
                            <p>
                                <strong>3. Data Security:</strong> Institutions retain full ownership
                                of student data, answer keys, and OMR evaluation records.
                            </p>
                        </div>
                        <div className="p-4 border-t border-slate-100 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setShowTermsModal(false)}
                                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-black"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

