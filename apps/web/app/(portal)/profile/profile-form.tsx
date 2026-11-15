"use client";

import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { updateUserProfile } from "@/app/actions/user";
import { signOut } from "next-auth/react";
import { cn } from "@/lib/utils";

const ADMIN_ROLE_PRESETS = [
    "Principal",
    "Vice Principal",
    "Registrar",
    "Bursar",
    "Exam Officer",
    "Proprietor",
];

export function ProfileForm({
    initialData,
    isDemo = false,
    themePrimary = "#1d4ed8",
}: {
    initialData: { name: string; email: string; role: string; roleTitle?: string };
    isDemo?: boolean;
    themePrimary?: string;
}) {
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState<{ type: "success" | "error" | null; message: string }>({
        type: null,
        message: "",
    });

    const [formData, setFormData] = useState({
        name: initialData.name,
        email: initialData.email,
        roleTitle: initialData.roleTitle || "",
        password: "",
        confirmPassword: "",
    });

    const isStaff = ["ADMIN", "EXAMINER", "DIRECTOR", "SUPERADMIN"].includes(initialData.role);

    const passwordChecks = useMemo(() => {
        const pwd = formData.password;
        return [
            { label: "8+ characters", met: pwd.length >= 8 },
            { label: "Uppercase letter (A–Z)", met: /[A-Z]/.test(pwd) },
            { label: "Lowercase letter (a–z)", met: /[a-z]/.test(pwd) },
            { label: "Number (0–9)", met: /[0-9]/.test(pwd) },
            { label: "Special symbol (@$!%*?&)", met: /[@$!%*?&]/.test(pwd) },
        ];
    }, [formData.password]);

    const passwordStrength = useMemo(
        () => passwordChecks.filter((c) => c.met).length,
        [passwordChecks]
    );

    const strengthLabel = ["Weak", "Fair", "Moderate", "Good", "Strong", "Strong"][passwordStrength];
    const strengthBarColor =
        passwordStrength >= 5
            ? "bg-emerald-600"
            : passwordStrength >= 3
                ? "bg-amber-500"
                : "bg-rose-500";

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!formData.name.trim() || !formData.email.trim()) {
            setStatus({ type: "error", message: "Full Name and Email Address are required." });
            return;
        }

        if (formData.password) {
            if (isDemo) {
                setStatus({ type: "error", message: "Password changes are disabled in demo mode." });
                return;
            }
            if (isStaff && passwordStrength < 5) {
                setStatus({
                    type: "error",
                    message:
                        "Staff accounts require a strong password (8+ characters with uppercase, lowercase, number, and a symbol from @$!%*?&).",
                });
                return;
            }
            if (!isStaff && formData.password.length < 6) {
                setStatus({
                    type: "error",
                    message: "Password must be at least 6 characters long.",
                });
                return;
            }
            if (formData.password !== formData.confirmPassword) {
                setStatus({ type: "error", message: "New password and confirmation do not match." });
                return;
            }
        }

        setLoading(true);
        setStatus({ type: null, message: "" });

        const res = await updateUserProfile({
            name: formData.name,
            email: formData.email,
            roleTitle: formData.roleTitle,
            password: formData.password,
        });

        if (res.error) {
            setStatus({ type: "error", message: res.error });
        } else {
            setStatus({
                type: "success",
                message: "Profile changes saved successfully.",
            });
            setFormData((prev) => ({ ...prev, password: "", confirmPassword: "" }));
            setTimeout(() => window.location.reload(), 1200);
        }

        setLoading(false);
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {status.message && (
                <div
                    className={cn(
                        "p-4 rounded-2xl border text-sm font-bold",
                        status.type === "success"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : "bg-rose-50 text-rose-800 border-rose-200"
                    )}
                >
                    {status.message}
                </div>
            )}

            {/* Section 1: Account Identity */}
            <div className="bg-white border border-slate-200 border-t-4 border-t-primary rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-5 bg-primary/[0.04] border-b border-primary/15">
                    <h2 className="text-lg md:text-xl font-black tracking-tight text-slate-900">
                        Personal Details
                    </h2>
                    <p className="text-sm text-slate-700 font-medium mt-1">
                        Keep your display name and login email address accurate.
                    </p>
                </div>

                <div className="p-6 space-y-5">
                    <div className="grid gap-5 sm:grid-cols-2">
                        <div className="space-y-2">
                            <Label className="text-sm font-bold text-slate-800">
                                Full Name <span className="text-rose-600">*</span>
                            </Label>
                            <Input
                                name="name"
                                value={formData.name}
                                onChange={handleChange}
                                required
                                className="h-11 rounded-xl bg-white border-slate-300 text-sm font-bold text-slate-900 focus:border-primary"
                                placeholder="e.g. Samuel Adeyemi"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label className="text-sm font-bold text-slate-800">
                                Email Address <span className="text-rose-600">*</span>
                            </Label>
                            <Input
                                name="email"
                                type="email"
                                value={formData.email}
                                onChange={handleChange}
                                required
                                className="h-11 rounded-xl bg-white border-slate-300 text-sm font-bold text-slate-900 focus:border-primary"
                                placeholder="you@school.edu"
                            />
                        </div>
                    </div>

                    {initialData.role === "ADMIN" && (
                        <div className="space-y-2.5 pt-1">
                            <Label className="text-sm font-bold text-slate-800">
                                Administrative Designation
                            </Label>
                            <Input
                                name="roleTitle"
                                value={formData.roleTitle}
                                onChange={handleChange}
                                className="h-11 rounded-xl bg-white border-slate-300 text-sm font-bold text-slate-900 focus:border-primary"
                                placeholder="e.g. Principal, Vice Principal, Registrar"
                            />
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                <span className="text-xs font-bold text-slate-700 mr-1">
                                    Quick select:
                                </span>
                                {ADMIN_ROLE_PRESETS.map((preset) => (
                                    <button
                                        key={preset}
                                        type="button"
                                        onClick={() =>
                                            setFormData((prev) => ({ ...prev, roleTitle: preset }))
                                        }
                                        className={cn(
                                            "text-xs font-bold px-2.5 py-1 rounded-lg border transition-colors",
                                            formData.roleTitle === preset
                                                ? "bg-primary text-white border-primary shadow-sm"
                                                : "bg-primary/[0.05] text-primary border-primary/20 hover:bg-primary/10"
                                        )}
                                    >
                                        {preset}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Section 2: Security & Password */}
            <div className="bg-white border border-slate-200 border-t-4 border-t-emerald-600 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-5 bg-emerald-50/40 border-b border-emerald-200/70 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-lg md:text-xl font-black tracking-tight text-slate-900">
                            Password &amp; Security
                        </h2>
                        <p className="text-sm text-slate-700 font-medium mt-1">
                            Leave password fields blank if you do not wish to change your current password.
                        </p>
                    </div>
                    {isStaff && !isDemo && (
                        <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                            Strong Policy Active
                        </span>
                    )}
                </div>

                <div className="p-6">
                    {isDemo ? (
                        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                            <p className="text-xs sm:text-sm font-bold uppercase tracking-wider">
                                Demo Account — Password Locked
                            </p>
                            <p className="text-sm text-amber-800 font-medium mt-1">
                                Password changes are disabled on demonstration accounts so shared demo credentials remain accessible.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-5">
                            <div className="grid gap-5 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <Label className="text-sm font-bold text-slate-800">
                                        New Password
                                    </Label>
                                    <PasswordInput
                                        name="password"
                                        value={formData.password}
                                        onChange={handleChange}
                                        className="h-11 rounded-xl bg-white border-slate-300 text-sm font-bold text-slate-900"
                                        placeholder="Enter new password"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label className="text-sm font-bold text-slate-800">
                                        Confirm New Password
                                    </Label>
                                    <PasswordInput
                                        name="confirmPassword"
                                        value={formData.confirmPassword}
                                        onChange={handleChange}
                                        disabled={!formData.password}
                                        className={cn(
                                            "h-11 rounded-xl bg-white border-slate-300 text-sm font-bold text-slate-900",
                                            formData.confirmPassword &&
                                            formData.password !== formData.confirmPassword &&
                                            "border-rose-400"
                                        )}
                                        placeholder="Re-enter new password"
                                    />
                                    {formData.confirmPassword &&
                                        formData.password !== formData.confirmPassword && (
                                            <p className="text-xs text-rose-600 font-bold">
                                                Passwords do not match.
                                            </p>
                                        )}
                                </div>
                            </div>

                            {isStaff ? (
                                <div className="p-4 rounded-xl bg-primary/[0.04] border border-primary/15 space-y-3">
                                    <div className="flex items-center justify-between text-xs sm:text-sm">
                                        <span className="font-bold text-slate-800">
                                            Password Requirements
                                        </span>
                                        {formData.password.length > 0 && (
                                            <span className="font-bold text-primary">
                                                {strengthLabel} ({passwordStrength}/5)
                                            </span>
                                        )}
                                    </div>

                                    {formData.password.length > 0 && (
                                        <div className="flex gap-1.5 h-2">
                                            {[1, 2, 3, 4, 5].map((idx) => (
                                                <div
                                                    key={idx}
                                                    className={cn(
                                                        "flex-1 rounded-full transition-colors",
                                                        idx <= passwordStrength
                                                            ? strengthBarColor
                                                            : "bg-slate-200"
                                                    )}
                                                />
                                            ))}
                                        </div>
                                    )}

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                                        {passwordChecks.map((rule) => (
                                            <div
                                                key={rule.label}
                                                className={cn(
                                                    "text-xs sm:text-sm flex items-center gap-2",
                                                    formData.password.length === 0
                                                        ? "text-slate-700 font-medium"
                                                        : rule.met
                                                            ? "text-emerald-800 font-bold"
                                                            : "text-slate-700 font-medium"
                                                )}
                                            >
                                                <span
                                                    className={cn(
                                                        "h-2 w-2 rounded-full shrink-0",
                                                        formData.password.length === 0
                                                            ? "bg-primary/40"
                                                            : rule.met
                                                                ? "bg-emerald-600"
                                                                : "bg-amber-500"
                                                    )}
                                                />
                                                <span>{rule.label}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-sm font-medium text-slate-700">
                                    Minimum length: at least 6 characters.
                                </p>
                            )}
                        </div>
                    )}
                </div>

                {/* Action Footer */}
                <div className="px-6 py-4 bg-primary/[0.04] border-t border-primary/15 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={async () => {
                            await signOut({ redirect: false });
                            window.location.href = "/login";
                        }}
                        className="w-full sm:w-auto h-11 px-5 rounded-xl border border-rose-300 bg-white text-rose-700 hover:bg-rose-50 hover:text-rose-800 text-sm font-bold"
                    >
                        Sign Out
                    </Button>

                    <Button
                        type="submit"
                        disabled={
                            loading ||
                            !formData.name.trim() ||
                            !formData.email.trim() ||
                            (isStaff && formData.password.length > 0 && passwordStrength < 5)
                        }
                        className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-white font-bold text-sm px-6 h-11 rounded-xl shadow-sm disabled:opacity-50"
                    >
                        {loading ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving Changes...
                            </>
                        ) : (
                            "Save Profile Changes"
                        )}
                    </Button>
                </div>
            </div>
        </form>
    );
}
