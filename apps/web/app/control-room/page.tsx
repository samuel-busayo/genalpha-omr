import Link from "next/link";
import { LoginClientForm } from "@/app/login/client-form"; // Reuse the standard login form!
import { ShieldCheck, ShieldAlert } from "lucide-react";

export default function ControlLoginPage() {
    return (
        <div className="min-h-screen min-h-[100dvh] w-full bg-white overflow-x-clip flex flex-col px-4 py-6 sm:py-8">
            {/* Login Container */}
            <div className="relative z-20 w-full max-w-[440px] mx-auto my-auto p-4 sm:p-10">
                <div className="flex flex-col items-center group mb-8">
                    <img src="/brand-logo.png" alt="GenAlpha OMR Logo" className="h-16 w-auto max-w-[240px] object-contain mb-4 transform group-hover:scale-105 transition-transform duration-300" />
                    <h1 className="text-2xl font-black text-slate-900 tracking-tight leading-tight">
                        Control Room
                    </h1>
                    <p className="mt-2 text-xs font-bold text-primary uppercase tracking-widest text-center">
                        SaaS Administration Gateway
                    </p>
                </div>

                <div className="w-full">
                    {/* The same auth bridge logic guarantees role-based routing */}
                    <LoginClientForm isControlRoom={true} />
                </div>

                <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-emerald-600" />
                    <p className="text-[10px] font-bold text-primary uppercase tracking-[0.2em]">
                        Restricted Access Area
                    </p>
                </div>
            </div>
        </div>
    );
}
