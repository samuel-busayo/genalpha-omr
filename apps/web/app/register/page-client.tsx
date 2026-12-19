"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { CheckCircle2, ArrowRight, Loader2, ExternalLink, ScrollText, Building2, Layers, Sparkles, ScanLine } from "lucide-react";
import { cn } from "@/lib/utils";
import { CURRENT_OMR_APP_VERSION } from "@/lib/app-version";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";

function TermsModal() {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <button type="button" className="text-primary font-bold hover:underline">Terms & Conditions</button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-hidden flex flex-col bg-white rounded-3xl p-0 border-none shadow-2xl">
                <DialogHeader className="p-8 bg-primary text-white shrink-0">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="h-8 w-8 bg-white/20 rounded-lg flex items-center justify-center">
                            <ScrollText className="h-4 w-4 text-white" />
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-widest opacity-70 text-white">Legal Agreement</span>
                    </div>
                    <DialogTitle className="text-2xl font-black capitalize tracking-tight text-white leading-none">GenAlpha OMR – Terms & Conditions</DialogTitle>
                    <DialogDescription className="text-primary-foreground/60 font-medium text-xs">
                        Effective Date: {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </DialogDescription>
                </DialogHeader>
                <div className="flex-1 overflow-y-auto p-8 space-y-6 text-slate-600 custom-scrollbar">
                    <section className="space-y-3">
                        <p className="text-sm leading-relaxed font-medium">
                            Welcome to <strong>GenAlpha OMR</strong>, a cloud and offline-first Optical Mark Recognition examination platform designed to help schools generate custom bubble sheets, scan offline via examiner devices, and grade exams with zero friction. By registering your institution, you agree to the following terms and conditions.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">1. Acceptance of Terms</h3>
                        <p className="text-[13px] leading-relaxed">By creating an account and using GenAlpha OMR, you confirm that you have read, understood, and agreed to these Terms & Conditions.</p>
                    </section>

                    <section className="space-y-3">
                        <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">2. Free Trial & Subscription</h3>
                        <ul className="list-disc pl-5 text-[13px] space-y-1 text-slate-500 font-medium">
                            <li>Schools are granted a <strong>free usage period of one (1) month</strong> from the date of registration.</li>
                            <li>Billing thereafter is recurring per academic term based on active student enrollment.</li>
                        </ul>
                    </section>

                    <section className="space-y-4">
                        <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">3. Data Ownership & Security</h3>
                        <p className="text-[13px] leading-relaxed">Schools retain full ownership of student records, OMR exam sheets, and graded results. All user passwords and offline exam packages are cryptographically secured.</p>
                    </section>

                    <div className="pt-6 border-t text-center">
                        <p className="text-[13px] leading-relaxed font-bold text-slate-800">
                            By registering your school, you confirm that you agree to these Terms & Conditions in full.
                        </p>
                    </div>
                </div>
                <div className="p-6 border-t bg-slate-50 flex justify-end shrink-0">
                    <DialogTrigger asChild>
                        <Button className="rounded-xl px-8 font-black uppercase tracking-widest text-[11px] h-11 shadow-lg shadow-primary/20">
                            Close & Continue
                        </Button>
                    </DialogTrigger>
                </div>
            </DialogContent>
        </Dialog>
    );
}

export default function RegisterPage() {
    const [campusType, setCampusType] = useState<"SINGLE" | "MULTI">("SINGLE");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successData, setSuccessData] = useState<{ portalUrl: string; adminEmail: string; campusType?: "SINGLE" | "MULTI" } | null>(null);

    const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "omrtech.app";

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsLoading(true);
        setError(null);

        const formData = new FormData(e.currentTarget);
        const data = {
            campusType,
            schoolName: formData.get("schoolName"),
            subdomain: formData.get("subdomain"),
            schoolEmail: formData.get("schoolEmail"),
            adminName: formData.get("adminName"),
            adminRole: formData.get("adminRole"),
            email: formData.get("email"),
            password: formData.get("password"),
        };

        try {
            const res = await fetch("/api/auth/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
            });

            const contentType = res.headers.get("content-type") || "";
            let result: any = null;
            if (contentType.includes("application/json")) {
                result = await res.json();
            } else {
                const rawText = await res.text();
                throw new Error(
                    res.status >= 500
                        ? `Server error (${res.status}) while provisioning portal. Please verify database connection and environment variables.`
                        : rawText.slice(0, 160) || `Registration failed (HTTP ${res.status})`
                );
            }

            if (!res.ok) {
                throw new Error(result?.error || "Registration failed");
            }

            setSuccessData({
                portalUrl: result.portalUrl,
                adminEmail: result.adminEmail,
                campusType: result.campusType || campusType,
            });
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="h-screen w-full bg-white overflow-hidden flex">
            {/* Left side: Form or Success */}
            <div className="flex w-full flex-col px-6 sm:px-12 lg:flex-none lg:w-[500px] xl:w-[600px] lg:px-12 xl:px-20 bg-white z-20 relative shadow-2xl lg:shadow-[20px_0_60px_-15px_rgba(0,0,0,0.05)] overflow-y-auto custom-scrollbar">
                <div className="mx-auto w-full max-w-sm sm:max-w-md animate-in fade-in slide-in-from-left-8 duration-700 delay-150 fill-mode-both flex flex-col items-center text-center py-12 min-h-full">
                    <div className="flex flex-col items-center group mt-4 sm:mt-6 transition-all duration-500 hover:scale-105">
                        <Link href="/" className="inline-flex items-center justify-center">
                            <img
                                src="/brand-logo.png"
                                alt="GenAlpha OMR"
                                className="h-14 sm:h-16 w-auto max-w-[240px] object-contain drop-shadow-sm"
                            />
                        </Link>
                    </div>

                    {successData ? (
                        <div className="mt-8 p-6 sm:p-8 border border-emerald-100 bg-emerald-50 rounded-2xl text-center space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <div className="mx-auto w-14 h-14 bg-emerald-100 rounded-full flex items-center justify-center">
                                <CheckCircle2 className="w-7 h-7 text-emerald-600" />
                            </div>
                            <div className="space-y-1">
                                <h3 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Portal Ready!</h3>
                                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
                                    Your school&apos;s dedicated OMR examination portal has been provisioned successfully.
                                </p>
                            </div>

                            <div className="bg-white p-4 rounded-xl border border-slate-200 text-left space-y-3 shadow-sm">
                                <div>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                        {successData.campusType === "MULTI" ? "Executive Portal Gateway" : "Your Portal URL"}
                                    </span>
                                    <p className="font-mono text-xs text-primary font-bold mt-1 truncate">
                                        <a href={successData.portalUrl} target="_blank" rel="noreferrer" className="hover:underline flex items-center gap-1">
                                            {successData.portalUrl} <ExternalLink className="w-3 h-3" />
                                        </a>
                                    </p>
                                </div>
                                <div>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                        {successData.campusType === "MULTI" ? "School Director Login" : "Admin Login"}
                                    </span>
                                    <p className="font-bold text-slate-800 text-xs mt-1">{successData.adminEmail}</p>
                                </div>
                            </div>

                            {successData.campusType === "MULTI" && (
                                <p className="text-[11px] text-slate-500 font-medium">
                                    Sign in as School Director to set up your primary and secondary campuses or branches and invite their administrators.
                                </p>
                            )}

                            <Button asChild className="w-full h-11 bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold uppercase tracking-widest rounded-xl shadow-lg shadow-primary/20 transition-all">
                                <a href={successData.portalUrl}>
                                    Go to your Portal Login <ArrowRight className="ml-2 w-4 h-4" />
                                </a>
                            </Button>
                        </div>
                    ) : (
                        <div className="w-full">
                            <div className="mt-6 sm:mt-8">
                                <h2 className="text-[19px] sm:text-[22px] font-bold text-primary tracking-tight leading-tight capitalize text-center">
                                    Register Your School
                                </h2>
                                <p className="mt-1 text-[11px] sm:text-[12px] font-medium text-slate-500 leading-relaxed text-center">
                                    Instantly provision your bespoke GenAlpha OMR examination platform.
                                </p>
                            </div>

                            <form onSubmit={handleSubmit} className="mt-6 space-y-4 text-left">
                                {error && (
                                    <div className="p-3 text-[11px] sm:text-[12px] font-semibold bg-rose-50 text-rose-600 rounded-xl border border-rose-100 flex items-center gap-2">
                                        <span className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse shrink-0" />
                                        {error}
                                    </div>
                                )}

                                {/* Campus Architecture Selection */}
                                <div className="space-y-2">
                                    <Label className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">
                                        Campus Architecture
                                    </Label>
                                    <div className="grid grid-cols-2 gap-2 sm:gap-3">
                                        <button
                                            type="button"
                                            onClick={() => setCampusType("SINGLE")}
                                            className={cn(
                                                "p-3 rounded-xl border text-left transition-all relative flex flex-col justify-between cursor-pointer",
                                                campusType === "SINGLE"
                                                    ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-sm"
                                                    : "border-slate-200 bg-slate-50/50 hover:bg-slate-100/60"
                                            )}
                                        >
                                            <div className="flex items-center gap-2 mb-1.5">
                                                <Building2 className={cn("h-4 w-4", campusType === "SINGLE" ? "text-primary" : "text-slate-400")} />
                                                <span className="text-xs font-bold text-slate-900">Single Campus</span>
                                            </div>
                                            <p className="text-[10px] sm:text-[11px] text-slate-500 leading-tight">
                                                Standalone school with 1 academic unit.
                                            </p>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setCampusType("MULTI")}
                                            className={cn(
                                                "p-3 rounded-xl border text-left transition-all relative flex flex-col justify-between cursor-pointer",
                                                campusType === "MULTI"
                                                    ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-sm"
                                                    : "border-slate-200 bg-slate-50/50 hover:bg-slate-100/60"
                                            )}
                                        >
                                            <div className="flex items-center gap-2 mb-1.5">
                                                <Layers className={cn("h-4 w-4", campusType === "MULTI" ? "text-primary" : "text-slate-400")} />
                                                <span className="text-xs font-bold text-slate-900">Multi-Campus</span>
                                            </div>
                                            <p className="text-[10px] sm:text-[11px] text-slate-500 leading-tight">
                                                Primary + Secondary or multiple branches.
                                            </p>
                                        </button>
                                    </div>

                                    {campusType === "MULTI" && (
                                        <div className="p-3 bg-blue-50/80 border border-blue-200/60 rounded-xl text-left space-y-1.5 animate-in fade-in slide-in-from-top-1 duration-300">
                                            <div className="flex items-center gap-1.5 text-blue-900 font-bold text-xs">
                                                <Sparkles className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                                                <span>For Schools with Primary & Secondary</span>
                                            </div>
                                            <p className="text-[11px] text-blue-800 leading-relaxed font-medium">
                                                Schools onboarding both <strong>Primary</strong> and <strong>Secondary</strong> sections should use Multi-Campus. One campus operates Primary (Pry 1-6) and the second operates Secondary (JSS 1 - SS 3), each with its own examiners, OMR exams, and grading, unified under the School Director.
                                            </p>
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 pt-1">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="schoolName" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">
                                            {campusType === "MULTI" ? "Institution Name" : "School Name"}
                                        </Label>
                                        <Input id="schoolName" name="schoolName" required placeholder={campusType === "MULTI" ? "Springfield Educational Group" : "Springfield High"} className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="subdomain" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">
                                            {campusType === "MULTI" ? "Shared Subdomain" : "Subdomain"}
                                        </Label>
                                        <div className="flex items-center">
                                            <Input
                                                id="subdomain"
                                                name="subdomain"
                                                required
                                                placeholder="springfield"
                                                className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-l-xl rounded-r-none border-r-0 focus:bg-white transition-all text-sm font-medium focus-visible:z-10"
                                                disabled={isLoading}
                                                onChange={(e) => {
                                                    e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
                                                }}
                                            />
                                            <span className="inline-flex h-10 sm:h-11 items-center rounded-r-xl border border-l-0 border-slate-200 bg-slate-100 px-3 text-[10px] font-bold text-slate-400 whitespace-nowrap">
                                                .{rootDomain}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-4">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="schoolEmail" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">
                                            {campusType === "MULTI" ? "Official Institution Email" : "School Physical Email"}
                                        </Label>
                                        <Input id="schoolEmail" name="schoolEmail" type="email" required placeholder="contact@school.com" className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="adminName" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">
                                            {campusType === "MULTI" ? "School Director Full Name" : "Admin Full Name"}
                                        </Label>
                                        <Input id="adminName" name="adminName" required placeholder={campusType === "MULTI" ? "Dr. Jane Doe" : "John Doe"} className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="adminRole" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">
                                            {campusType === "MULTI" ? "Director Title / Designation" : "Admin Role / Designation"}
                                        </Label>
                                        <Input id="adminRole" name="adminRole" required placeholder={campusType === "MULTI" ? "School Director / Proprietress" : "e.g. Principal, Chief Exam Officer"} className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="email" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">
                                            {campusType === "MULTI" ? "Director Login Email" : "Admin Login Email"}
                                        </Label>
                                        <Input id="email" name="email" type="email" required placeholder={campusType === "MULTI" ? "director@school.com" : "john@school.com"} className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="password" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">
                                            {campusType === "MULTI" ? "Director Password" : "Admin Password"}
                                        </Label>
                                        <PasswordInput id="password" name="password" required className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" minLength={8} disabled={isLoading} />
                                    </div>
                                </div>

                                <div className="flex items-start gap-3 py-2">
                                    <input
                                        type="checkbox"
                                        id="terms"
                                        required
                                        className="mt-1 h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary shrink-0 cursor-pointer"
                                    />
                                    <label htmlFor="terms" className="text-[11px] font-medium text-slate-500 leading-normal cursor-pointer">
                                        I have read and agree to the <TermsModal />
                                    </label>
                                </div>

                                <Button type="submit" disabled={isLoading} className="w-full h-10 sm:h-11 flex items-center justify-center text-[11px] sm:text-[12px] font-bold uppercase tracking-widest bg-primary hover:bg-primary/90 text-white rounded-xl shadow-lg shadow-primary/20 transition-all active:scale-[0.98] mt-1">
                                    {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (campusType === "MULTI" ? "Provision Multi-Campus Network" : "Create School Portal")}
                                </Button>
                            </form>
                        </div>
                    )}

                    <div className="mt-auto py-6 sm:py-8 border-t border-slate-100 w-full">
                        <p className="text-[9px] sm:text-[10px] font-bold text-slate-400 capitalize tracking-[0.2em] flex items-center justify-center gap-2">
                            <span className="h-px w-6 sm:w-8 bg-slate-200" />
                            GenAlpha OMR Engine v{CURRENT_OMR_APP_VERSION}
                        </p>
                    </div>
                </div>
            </div>

            {/* Right side: Image */}
            <div className="relative hidden w-0 flex-1 lg:block bg-slate-900">
                <img
                    className="absolute inset-0 h-full w-full object-cover"
                    src="/brand-hero.png"
                    alt="GenAlpha OMR Exam Environment"
                />
                <div className="absolute inset-0 bg-primary/60 mix-blend-multiply" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/40 to-transparent" />

                <div className="absolute bottom-16 left-16 right-16 text-white z-10 space-y-4">
                    <h2 className="text-5xl font-extrabold leading-tight">Precision OMR <br />Grading Engine</h2>
                    <p className="text-xl text-slate-200 max-w-lg leading-relaxed">
                        Generate custom OMR bubble sheets, scan offline with the Examiner App, and synchronize verified results across single or multi-campus institutions.
                    </p>
                </div>
            </div>
        </div>
    );
}
