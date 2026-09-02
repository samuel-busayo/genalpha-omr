import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { CheckCircle2, ArrowRight, Loader2, ExternalLink, ScrollText } from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { toSlug } from "@/lib/utils";

function TermsModal() {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <button type="button" className="text-[#002147] font-bold hover:underline">Terms & Conditions</button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-hidden flex flex-col bg-white rounded-3xl p-0 border-none shadow-2xl">
                <DialogHeader className="p-8 bg-[#002147] text-white shrink-0">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="h-8 w-8 bg-white/20 rounded-lg flex items-center justify-center">
                            <ScrollText className="h-4 w-4 text-white" />
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-widest opacity-70 text-white">Legal Agreement</span>
                    </div>
                    <DialogTitle className="text-2xl font-black capitalize tracking-tight text-white leading-none">GenAlpha OMR – Terms & Conditions</DialogTitle>
                    <DialogDescription className="text-white/60 font-medium text-xs">
                        Effective Date: {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </DialogDescription>
                </DialogHeader>
                <div className="flex-1 overflow-y-auto p-8 space-y-6 text-slate-600">
                    <section className="space-y-3">
                        <p className="text-sm leading-relaxed font-medium">
                            Welcome to <strong>GenAlpha OMR Engine</strong>, a platform designed to help schools digitize and automate grading activities efficiently. By registering your school on this platform, you agree to the following terms and conditions.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">1. Acceptance of Terms</h3>
                        <p className="text-[13px] leading-relaxed">By creating an account and using the OMR Engine, you confirm that you have read, understood, and agreed to these Terms & Conditions.</p>
                    </section>

                    <section className="space-y-3">
                        <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">2. Data Ownership & Responsibility</h3>
                        <div className="text-[13px] space-y-2">
                            <p>Schools retain ownership of all data entered into the platform, including:</p>
                            <ul className="list-disc pl-5 text-slate-500 font-medium space-y-1">
                                <li>Student records</li>
                                <li>Exam sheets and results</li>
                                <li>Staff information</li>
                            </ul>
                            <p>Schools are responsible for ensuring the accuracy and legality of the data uploaded.</p>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">3. Data Protection & Privacy</h3>
                        <ul className="list-disc pl-5 text-[13px] space-y-1 text-slate-500 font-medium">
                            <li>GenAlpha implements reasonable security measures to protect user data.</li>
                            <li>Data will not be shared with third parties without consent, except where required by law.</li>
                        </ul>
                    </section>

                    <div className="pt-6 border-t text-center">
                        <p className="text-[13px] leading-relaxed font-bold text-slate-800">
                            By registering your school, you confirm that you agree to these Terms & Conditions in full.
                        </p>
                    </div>
                </div>
                <div className="p-6 border-t bg-slate-50 flex justify-end shrink-0">
                    <DialogTrigger asChild>
                        <Button className="rounded-xl px-8 font-black uppercase tracking-widest text-[11px] h-11 bg-[#002147] hover:bg-[#002147]/90 text-white shadow-lg">
                            Close & Continue
                        </Button>
                    </DialogTrigger>
                </div>
            </DialogContent>
        </Dialog>
    );
}

export function RegisterPage() {
    const navigate = useNavigate();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successData, setSuccessData] = useState<{ portalUrl: string, adminEmail: string } | null>(null);

    const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    const hostSuffix = isLocalhost ? "-omr.localhost:5173" : "-omr.genalphaedtech.com";

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsLoading(true);
        setError(null);

        const formData = new FormData(e.currentTarget);
        const data = {
            schoolName: formData.get("schoolName") as string,
            subdomain: formData.get("subdomain") as string,
            schoolEmail: formData.get("schoolEmail") as string,
            adminName: formData.get("adminName") as string,
            email: formData.get("email") as string,
            password: formData.get("password") as string,
        };

        const payload = {
            school_name: data.schoolName,
            slug: data.subdomain,
            contact_email: data.schoolEmail,
            full_name: data.adminName,
            email: data.email,
            password: data.password,
        };

        try {
            const res = await fetch("/api/v1/auth/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            const result = await res.json();

            if (!res.ok) {
                throw new Error(result.error?.message || "Registration failed. Please check your inputs.");
            }
            
            const portalUrl = `${window.location.protocol}//${data.subdomain}${hostSuffix}/login`;
            
            setSuccessData({
                portalUrl: portalUrl,
                adminEmail: data.email
            });

            localStorage.setItem("omr_token", result.tokens.access_token);
            localStorage.setItem("omr_access_token", result.tokens.access_token);
            localStorage.setItem("omr_refresh_token", result.tokens.refresh_token);
            localStorage.setItem("tenant_slug", data.subdomain);
            
        } catch (err: any) {
            setError(err.message || "Registration failed");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthLayout>
            {successData ? (
                <div className="mt-8 p-6 sm:p-8 border border-emerald-100 bg-emerald-50 rounded-2xl text-center space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 w-full max-w-lg mx-auto">
                    <div className="mx-auto w-14 h-14 bg-emerald-100 rounded-full flex items-center justify-center">
                        <CheckCircle2 className="w-7 h-7 text-emerald-600" />
                    </div>
                    <div className="space-y-1">
                        <h3 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Workspace Ready!</h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
                            Your school's dedicated OMR engine has been provisioned successfully. 
                        </p>
                    </div>
                    
                    <div className="bg-white p-4 rounded-xl border border-slate-200 text-left space-y-3 shadow-sm">
                        <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Your Workspace URL</span>
                            <p className="font-mono text-xs text-[#002147] font-bold mt-1 truncate">
                                <button onClick={() => navigate("/dashboard")} className="hover:underline flex items-center gap-1">
                                    {successData.portalUrl} <ExternalLink className="w-3 h-3" />
                                </button>
                            </p>
                        </div>
                        <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Admin Login</span>
                            <p className="font-bold text-slate-800 text-xs mt-1">{successData.adminEmail}</p>
                        </div>
                    </div>

                    <Button onClick={() => navigate("/dashboard")} className="w-full h-11 bg-[#002147] text-white hover:bg-[#002147]/90 text-xs font-bold uppercase tracking-widest rounded-xl shadow-lg transition-all">
                        Go to Dashboard <ArrowRight className="ml-2 w-4 h-4" />
                    </Button>
                </div>
            ) : (
                <div className="w-full max-w-lg mx-auto text-left">
                    <div className="mt-2 text-center">
                        <h2 className="text-[19px] sm:text-[22px] font-bold text-[#002147] tracking-tight leading-tight capitalize">
                            Register Your School
                        </h2>
                        <p className="mt-1 text-[11px] sm:text-[12px] font-medium text-slate-500 leading-relaxed">
                            Instantly provision your bespoke OMR platform.
                        </p>
                    </div>

                    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                        {error && (
                            <div className="p-3 text-[11px] sm:text-[12px] font-semibold bg-rose-50 text-rose-600 rounded-xl border border-rose-100 flex items-center gap-2">
                                <span className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse" />
                                {error}
                            </div>
                        )}
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="schoolName" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">School Name</Label>
                                <Input id="schoolName" name="schoolName" required placeholder="Springfield High" className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="subdomain" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">Subdomain</Label>
                                <div className="flex items-center">
                                    <Input id="subdomain" name="subdomain" required placeholder="springfield" className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-l-xl rounded-r-none border-r-0 focus:bg-white transition-all text-sm font-medium focus-visible:z-10" disabled={isLoading} onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                        // Auto-slugify on input
                                        e.target.value = toSlug(e.target.value);
                                    }} />
                                    <span className="inline-flex h-10 sm:h-11 items-center rounded-r-xl border border-l-0 border-slate-200 bg-slate-100 px-3 text-[10px] font-bold text-slate-400 whitespace-nowrap">
                                        {hostSuffix}
                                    </span>
                                </div>
                            </div>
                        </div>
                        <div className="space-y-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="schoolEmail" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">School Physical Email</Label>
                                <Input id="schoolEmail" name="schoolEmail" type="email" required placeholder="contact@school.com" className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="adminName" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">Admin Full Name</Label>
                                <Input id="adminName" name="adminName" required placeholder="John Doe" className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="email" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">Admin Login Email</Label>
                                <Input id="email" name="email" type="email" required placeholder="john@school.com" className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="password" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-500">Admin Password</Label>
                                <PasswordInput id="password" name="password" required className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" minLength={8} disabled={isLoading} />
                            </div>
                        </div>

                        <div className="flex items-start gap-3 py-2">
                            <input 
                                type="checkbox" 
                                id="terms" 
                                required 
                                className="mt-1 h-4 w-4 rounded border-slate-300 text-[#002147] focus:ring-[#002147] shrink-0 cursor-pointer"
                            />
                            <label htmlFor="terms" className="text-[11px] font-medium text-slate-500 leading-normal cursor-pointer">
                                I have read and agree to the <TermsModal />
                            </label>
                        </div>

                        <Button type="submit" disabled={isLoading} className="w-full h-10 sm:h-11 flex items-center justify-center text-[11px] sm:text-[12px] font-bold uppercase tracking-widest bg-[#002147] hover:bg-[#002147]/90 text-white rounded-xl shadow-lg transition-all active:scale-[0.98] mt-1">
                            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Create Workspace"}
                        </Button>

                        <div className="mt-4 text-center">
                            <p className="text-[11px] sm:text-[12px] font-medium text-slate-500">
                                Already have a workspace? <button type="button" onClick={() => navigate("/login")} className="text-[#002147] font-bold hover:underline">Sign in here</button>
                            </p>
                        </div>
                    </form>
                </div>
            )}
        </AuthLayout>
    );
}
