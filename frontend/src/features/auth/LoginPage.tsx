import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { AuthLayout } from "@/components/layout/AuthLayout";

interface TenantInfo {
    is_school: boolean;
    name?: string | null;
    slug?: string | null;
    logo_url?: string | null;
    theme_primary?: string | null;
    theme_secondary?: string | null;
}

export function LoginPage() {
    const navigate = useNavigate();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [tenantInfo, setTenantInfo] = useState<TenantInfo | null>(null);

    useEffect(() => {
        const fetchTenantInfo = async () => {
            try {
                const res = await fetch("/api/v1/auth/tenant-info");
                if (res.ok) {
                    const data = await res.json();
                    setTenantInfo(data);
                }
            } catch (err) {
                console.error("Failed to fetch tenant configuration", err);
            }
        };
        fetchTenantInfo();
    }, []);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setIsLoading(true);
        setError(null);

        const formData = new FormData(e.currentTarget);
        const data = {
            email: formData.get("email") as string,
            password: formData.get("password") as string,
        };

        try {
            const res = await fetch("/api/v1/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
            });

            const result = await res.json();

            if (!res.ok) {
                throw new Error(result.error?.message || "Sign in failed. Invalid credentials.");
            }
            
            localStorage.setItem("omr_token", result.tokens.access_token);
            localStorage.setItem("omr_access_token", result.tokens.access_token);
            localStorage.setItem("omr_refresh_token", result.tokens.refresh_token);
            localStorage.setItem("omr_user", JSON.stringify(result.user));
            navigate("/dashboard");
        } catch (err: any) {
            setError(err.message || "Sign in failed");
        } finally {
            setIsLoading(false);
        }
    };

    const title = tenantInfo?.is_school && tenantInfo.name
        ? `Welcome to ${tenantInfo.name}`
        : "Sign in to your workspace";

    const subtitle = tenantInfo?.is_school && tenantInfo.name
        ? "Print custom exam sheets, scan with mobile, and instantly sync graded results."
        : "Automated exam grading system: print custom sheets, scan via mobile, and sync results instantly.";

    return (
        <AuthLayout
            logoUrl={tenantInfo?.logo_url}
            schoolName={tenantInfo?.name}
            themePrimary={tenantInfo?.theme_primary}
            themeSecondary={tenantInfo?.theme_secondary}
        >
            <div className="w-full max-w-lg mx-auto text-left">
                <div className="mt-2 text-center">
                    <h2 className="text-[19px] sm:text-[22px] font-bold text-primary tracking-tight leading-tight capitalize">
                        {title}
                    </h2>
                    <p className="mt-1 text-[11px] sm:text-[12px] font-medium text-slate-500 leading-relaxed">
                        {subtitle}
                    </p>
                </div>

                <form onSubmit={handleSubmit} className="mt-8 space-y-4">
                    {error && (
                        <div className="p-3 text-[11px] sm:text-[12px] font-semibold bg-rose-50 text-rose-600 rounded-xl border border-rose-100 flex items-center gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse" />
                            {error}
                        </div>
                    )}
                    
                    <div className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="email" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-primary">Email Address</Label>
                            <Input id="email" name="email" type="email" required placeholder="admin@school.com" className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="password" className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-primary">Password</Label>
                            <PasswordInput id="password" name="password" required className="h-10 sm:h-11 bg-slate-50 border-slate-200 rounded-xl focus:bg-white transition-all text-sm font-medium" disabled={isLoading} />
                        </div>
                    </div>

                    <div className="flex items-center justify-between py-2">
                        <div className="flex items-center gap-2">
                            <input
                                id="remember-me"
                                name="remember-me"
                                type="checkbox"
                                className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                            />
                            <label htmlFor="remember-me" className="text-[11px] font-medium text-slate-500 cursor-pointer">
                                Remember me
                            </label>
                        </div>

                        <div className="text-[11px] font-bold">
                            <button type="button" className="text-primary hover:underline">
                                Forgot password?
                            </button>
                        </div>
                    </div>

                    <Button type="submit" disabled={isLoading} className="w-full h-10 sm:h-11 flex items-center justify-center text-[11px] sm:text-[12px] font-bold uppercase tracking-widest bg-primary hover:bg-primary/90 text-white rounded-xl shadow-lg transition-all active:scale-[0.98] mt-4">
                        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Sign In"}
                    </Button>
                </form>
            </div>
        </AuthLayout>
    );
}
