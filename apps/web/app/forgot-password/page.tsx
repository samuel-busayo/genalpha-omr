"use client";

import { useState } from "react";
import Link from "next/link";
import { requestPasswordReset } from "@/app/actions/auth";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        setError(null);

        const result = await requestPasswordReset(email);
        setIsLoading(false);

        if (result.error) {
            setError(result.error);
        } else {
            setSubmitted(true);
        }
    };

    return (
        <div className="min-h-screen w-full bg-gradient-to-br from-slate-50 via-purple-50 to-indigo-50 flex items-center justify-center p-4">
            <div className="w-full max-w-md">
                {/* Card */}
                <div className="bg-white rounded-3xl shadow-2xl shadow-purple-100 overflow-hidden">
                    {/* Top bar */}
                    <div className="h-2 bg-gradient-to-r from-purple-600 via-violet-600 to-indigo-600" />

                    <div className="p-10">
                        {/* Logo */}
                        <div className="flex flex-col items-center mb-8">
                            <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center mb-3 shadow-lg shadow-purple-200">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                                </svg>
                            </div>
                            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Forgot Password?</h1>
                            <p className="text-sm text-slate-500 mt-1 text-center leading-relaxed">
                                {submitted
                                    ? "Check your inbox."
                                    : "Enter your email and we'll send a reset link."}
                            </p>
                        </div>

                        {submitted ? (
                            <div className="text-center">
                                {/* Success state */}
                                <div className="w-20 h-20 rounded-full bg-emerald-50 border-4 border-emerald-100 flex items-center justify-center mx-auto mb-6">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-9 w-9 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                                    </svg>
                                </div>
                                <h2 className="text-lg font-bold text-slate-800 mb-2">Email sent!</h2>
                                <p className="text-sm text-slate-500 leading-relaxed mb-8">
                                    If an account with <strong>{email}</strong> exists, you'll receive a password reset link within a few minutes. Check your spam folder if you don't see it.
                                </p>
                                <Link
                                    href="/login"
                                    className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-purple-600 hover:text-indigo-600 transition-colors"
                                >
                                    ← Back to Sign In
                                </Link>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} className="space-y-5">
                                {error && (
                                    <div className="p-3 text-xs font-semibold bg-rose-50 text-rose-600 rounded-xl border border-rose-100 flex items-center gap-2">
                                        <span className="h-1.5 w-1.5 rounded-full bg-rose-600 animate-pulse flex-shrink-0" />
                                        {error}
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <label htmlFor="email" className="block text-xs font-bold uppercase tracking-widest text-purple-700">
                                        Email Address
                                    </label>
                                    <input
                                        id="email"
                                        type="email"
                                        required
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="admin@school.com"
                                        disabled={isLoading}
                                        className="w-full h-11 px-4 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all disabled:opacity-50"
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className="w-full h-11 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold uppercase tracking-widest rounded-xl shadow-lg shadow-purple-200 transition-all active:scale-[0.98] disabled:opacity-60 flex items-center justify-center gap-2"
                                >
                                    {isLoading ? (
                                        <>
                                            <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                            </svg>
                                            Sending...
                                        </>
                                    ) : (
                                        "Send Reset Link"
                                    )}
                                </button>

                                <p className="text-center text-xs font-medium text-slate-400">
                                    Remember your password?{" "}
                                    <Link href="/login" className="font-bold text-purple-600 hover:text-indigo-600 transition-colors">
                                        Sign In
                                    </Link>
                                </p>
                            </form>
                        )}
                    </div>
                </div>

                <p className="text-center text-xs text-slate-400 mt-6">
                    © {new Date().getFullYear()} GenAlpha OMR · All rights reserved
                </p>
            </div>
        </div>
    );
}
