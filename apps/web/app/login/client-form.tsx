"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSession, signIn } from "next-auth/react";
import { resolveDashboardPathForRole } from "@/lib/portal-paths";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Loader2, Building2, ShieldCheck, CheckCircle2 } from "lucide-react";

interface LoginClientFormProps {
    isControlRoom?: boolean;
    subdomain?: string;
    isMultiCampus?: boolean;
    campuses?: Array<{ id: string; name: string; campusName: string | null }>;
    fixedCampusId?: string;
    activeCampusLabel?: string;
}

export function LoginClientForm({
    isControlRoom = false,
    subdomain = "",
    isMultiCampus = false,
    campuses = [],
    fixedCampusId,
    activeCampusLabel,
}: LoginClientFormProps) {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const hasCampuses = campuses && campuses.length > 0;
    // Default to "CAMPUS" if at least one campus exists, or "DIRECTOR" if no campuses are provisioned yet
    const [loginMode, setLoginMode] = useState<"CAMPUS" | "DIRECTOR">(
        isMultiCampus && !hasCampuses ? "DIRECTOR" : "CAMPUS"
    );
    const [selectedCampusId, setSelectedCampusId] = useState<string>(
        fixedCampusId || (campuses.length === 1 && campuses[0] ? campuses[0].id : "")
    );
    const router = useRouter();

    const showMultiCampusSelector = !isControlRoom && isMultiCampus && !fixedCampusId;

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsLoading(true);
        setError(null);

        const formData = new FormData(e.currentTarget);
        const email = String(formData.get("email") || "").trim();
        const password = String(formData.get("password") || "");
        const effectiveMode = showMultiCampusSelector ? loginMode : "CAMPUS";
        const effectiveCampusId =
            isControlRoom || effectiveMode === "DIRECTOR"
                ? ""
                : selectedCampusId || fixedCampusId || "";

        if (showMultiCampusSelector && effectiveMode === "CAMPUS") {
            if (!hasCampuses) {
                setError("No active campuses have been created yet. Switch to School Director to create your first campus.");
                setIsLoading(false);
                return;
            }
            if (!effectiveCampusId) {
                setError("Please select your campus before signing in.");
                setIsLoading(false);
                return;
            }
        }

        try {
            const res = await signIn("credentials", {
                redirect: false,
                email,
                password,
                subdomain: isControlRoom ? "" : subdomain,
                campusId: effectiveCampusId,
                loginMode: isControlRoom ? "CONTROL_ROOM" : showMultiCampusSelector ? effectiveMode : "",
                isControlRoom: isControlRoom ? "true" : "false",
            });

            if (res?.error) {
                const knownMessages = [
                    "pending approval",
                    "select your campus",
                    "provisioned an active campus",
                    "deactivated",
                    "Control Room is restricted",
                    "school subdomain",
                    "School Director",
                    "Campus Portal",
                    "belongs to",
                    "No active campuses",
                ];
                if (knownMessages.some((m) => res.error!.toLowerCase().includes(m.toLowerCase()))) {
                    setError(res.error);
                } else {
                    setError(
                        isControlRoom
                            ? "Invalid SuperAdmin credentials or unauthorized Control Room access"
                            : showMultiCampusSelector && effectiveMode === "DIRECTOR"
                                ? "Invalid School Director credentials for this institution"
                                : "Invalid credentials or unauthorized campus access"
                    );
                }
                setIsLoading(false);
            } else {
                // Skip unnecessary /login/callback round-trip and avoid redundant router.refresh() on /login
                let targetPath = isControlRoom
                    ? "/control-room/dashboard"
                    : showMultiCampusSelector && effectiveMode === "DIRECTOR"
                      ? "/director"
                      : "";

                if (!targetPath) {
                    const session = await getSession().catch(() => null);
                    const role = (session?.user as { role?: string } | undefined)?.role;
                    targetPath = role ? resolveDashboardPathForRole(role) : "/login/callback";
                }

                router.replace(targetPath);
            }
        } catch (err: any) {
            setError(err.message || "An unexpected error occurred");
            setIsLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="mt-3 sm:mt-4 space-y-3 sm:space-y-4">
            {error && (
                <div className="p-2.5 sm:p-3 text-[11px] sm:text-[12px] font-semibold bg-rose-50 text-rose-600 rounded-xl border border-rose-200 flex items-start gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse shrink-0 mt-1.5" />
                    <span>{error}</span>
                </div>
            )}

            <div className="space-y-3">
                {fixedCampusId && activeCampusLabel && !isControlRoom && (
                    <div className="px-3 py-2 rounded-xl bg-primary/5 border border-primary/15 flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-primary flex items-center gap-1.5 truncate">
                            <Building2 className="h-3.5 w-3.5 shrink-0" />
                            Campus: {activeCampusLabel}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500 shrink-0">Direct Portal</span>
                    </div>
                )}

                {showMultiCampusSelector && (
                    <div className="space-y-2.5 animate-in fade-in duration-300">
                        <div className="space-y-1.5">
                            <Label className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-primary">
                                Sign In As
                            </Label>
                            <div className="grid grid-cols-2 gap-1.5 sm:gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200">
                                <button
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() => {
                                        setLoginMode("CAMPUS");
                                        setError(null);
                                        if (!selectedCampusId && campuses.length === 1 && campuses[0]) {
                                            setSelectedCampusId(campuses[0].id);
                                        }
                                    }}
                                    className={`h-9 px-2 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 min-w-0 truncate transition-all ${loginMode === "CAMPUS"
                                        ? "bg-white text-primary shadow-sm border border-slate-200/80"
                                        : "text-slate-500 hover:text-slate-800"
                                        }`}
                                >
                                    <Building2 className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">Campus Portal</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() => {
                                        setLoginMode("DIRECTOR");
                                        setError(null);
                                    }}
                                    className={`h-9 px-2 rounded-lg text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 min-w-0 truncate transition-all ${loginMode === "DIRECTOR"
                                        ? "bg-white text-primary shadow-sm border border-slate-200/80"
                                        : "text-slate-500 hover:text-slate-800"
                                        }`}
                                >
                                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">School Director</span>
                                </button>
                            </div>
                        </div>

                        {loginMode === "CAMPUS" ? (
                            <div className="space-y-1 animate-in fade-in duration-200">
                                <div className="flex items-center justify-between gap-2">
                                    <Label htmlFor="campusId" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-primary flex items-center gap-1.5">
                                        <Building2 className="h-3.5 w-3.5 shrink-0" />
                                        Select Campus
                                    </Label>
                                    <span className="text-[10px] text-slate-400 font-medium shrink-0">
                                        {campuses.length} {campuses.length === 1 ? "campus" : "campuses"}
                                    </span>
                                </div>
                                {hasCampuses ? (
                                    <select
                                        id="campusId"
                                        name="campusId"
                                        value={selectedCampusId}
                                        onChange={(e) => {
                                            setSelectedCampusId(e.target.value);
                                            setError(null);
                                        }}
                                        disabled={isLoading}
                                        required
                                        className="w-full min-w-0 max-w-full h-10 sm:h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all text-sm font-medium text-slate-900 outline-none cursor-pointer truncate"
                                    >
                                        {campuses.length > 1 && (
                                            <option value="">-- Choose your campus --</option>
                                        )}
                                        {campuses.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.campusName?.trim() || c.name}
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                                        No campuses created yet. Switch to <strong>School Director</strong> above to sign in and create your first campus.
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="px-3 py-2 rounded-xl bg-indigo-50/70 border border-indigo-200/70 flex items-center gap-2 text-[11px] font-medium text-indigo-800 animate-in fade-in duration-200">
                                <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                                <span>Signing in to Executive Multi-Campus Director Oversight Portal.</span>
                            </div>
                        )}
                    </div>
                )}

                <div className="space-y-1 sm:space-y-1.5">
                    <Label htmlFor="email" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-primary">
                        {isControlRoom
                            ? "SuperAdmin Email"
                            : showMultiCampusSelector && loginMode === "DIRECTOR"
                                ? "Director Email Address"
                                : "Email or Examiner ID"}
                    </Label>
                    <Input
                        id="email"
                        name="email"
                        type="text"
                        required
                        placeholder={
                            isControlRoom
                                ? "admin@omrtech.app"
                                : showMultiCampusSelector && loginMode === "DIRECTOR"
                                    ? "director@school.com"
                                    : "admin@school.com or EXM-2026-001"
                        }
                        className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium"
                        disabled={isLoading}
                    />
                </div>
                <div className="space-y-1 sm:space-y-1.5">
                    <div className="flex items-center justify-between">
                        <Label htmlFor="password" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-primary">Password</Label>
                    </div>
                    <PasswordInput id="password" name="password" required className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                    <div className="flex justify-end pt-0.5">
                        <Link href="/forgot-password" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-primary hover:text-secondary transition-colors">Forgot Password?</Link>
                    </div>
                </div>
            </div>
            <Button type="submit" disabled={isLoading} className="w-full h-10 sm:h-11 flex items-center justify-center text-[11px] sm:text-[12px] font-bold uppercase tracking-widest bg-primary hover:bg-primary/90 text-white rounded-xl shadow-lg shadow-primary/20 transition-all active:scale-[0.98]">
                {isLoading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : showMultiCampusSelector && loginMode === "DIRECTOR" ? (
                    "Sign In as Director"
                ) : (
                    "Sign In"
                )}
            </Button>
        </form>
    );
}
