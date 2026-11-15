"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function NotFound() {
    const [mounted, setMounted] = useState(false);
    const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

    useEffect(() => {
        setMounted(true);
        const handleMouseMove = (e: MouseEvent) => {
            setMousePos({
                x: (e.clientX / window.innerWidth - 0.5) * 20,
                y: (e.clientY / window.innerHeight - 0.5) * 20,
            });
        };
        window.addEventListener("mousemove", handleMouseMove);
        return () => window.removeEventListener("mousemove", handleMouseMove);
    }, []);

    return (
        <div className="relative h-screen w-full overflow-hidden bg-[#0d1540] flex flex-col items-center justify-center select-none">

            {/* Animated background orbs */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div
                    className="absolute w-[600px] h-[600px] rounded-full opacity-10"
                    style={{
                        background: "radial-gradient(circle, #FFD000 0%, transparent 70%)",
                        top: "-150px",
                        right: "-100px",
                        transform: mounted ? `translate(${mousePos.x * 0.3}px, ${mousePos.y * 0.3}px)` : undefined,
                        transition: "transform 0.4s ease-out",
                    }}
                />
                <div
                    className="absolute w-[500px] h-[500px] rounded-full opacity-[0.07]"
                    style={{
                        background: "radial-gradient(circle, #4f6bff 0%, transparent 70%)",
                        bottom: "-100px",
                        left: "-80px",
                        transform: mounted ? `translate(${-mousePos.x * 0.2}px, ${-mousePos.y * 0.2}px)` : undefined,
                        transition: "transform 0.4s ease-out",
                    }}
                />
                <div
                    className="absolute w-[300px] h-[300px] rounded-full opacity-[0.06]"
                    style={{
                        background: "radial-gradient(circle, #FFD000 0%, transparent 70%)",
                        top: "40%",
                        left: "20%",
                        transform: mounted ? `translate(${mousePos.x * 0.15}px, ${mousePos.y * 0.15}px)` : undefined,
                        transition: "transform 0.5s ease-out",
                    }}
                />

                {/* Floating grid pattern */}
                <div
                    className="absolute inset-0 opacity-[0.03]"
                    style={{
                        backgroundImage: `
                            linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(255,255,255,0.5) 1px, transparent 1px)
                        `,
                        backgroundSize: "60px 60px",
                    }}
                />
            </div>

            {/* Floating particles */}
            {mounted && (
                <div className="absolute inset-0 pointer-events-none overflow-hidden">
                    {[...Array(8)].map((_, i) => (
                        <div
                            key={i}
                            className="absolute rounded-full"
                            style={{
                                width: `${4 + (i % 3) * 3}px`,
                                height: `${4 + (i % 3) * 3}px`,
                                background: i % 2 === 0 ? "rgba(255,208,0,0.4)" : "rgba(79,107,255,0.4)",
                                left: `${10 + i * 11}%`,
                                top: `${15 + (i * 13) % 70}%`,
                                animation: `float-particle ${4 + i * 0.7}s ease-in-out infinite alternate`,
                                animationDelay: `${i * 0.4}s`,
                            }}
                        />
                    ))}
                </div>
            )}

            {/* Main content */}
            <div
                className="relative z-10 flex flex-col items-center text-center px-6 max-w-2xl mx-auto"
                style={{
                    transform: mounted ? `translate(${mousePos.x * 0.05}px, ${mousePos.y * 0.05}px)` : undefined,
                    transition: "transform 0.6s ease-out",
                }}
            >
                {/* Logo */}
                <Link href="/" className="flex items-center gap-3 mb-12 group">
                    <img
                        src="/schmgt_logo.png"
                        alt="SchMgtPortal Logo"
                        className="h-9 w-auto object-contain drop-shadow-lg transition-transform duration-500 group-hover:scale-110"
                    />
                    <span className="text-white font-bold text-xl tracking-tight">SchMgtPortal</span>
                </Link>

                {/* 404 big number */}
                <div className="relative mb-4">
                    <span
                        className="text-[160px] sm:text-[200px] font-black leading-none tracking-tighter"
                        style={{
                            background: "linear-gradient(135deg, #FFD000 0%, #fff 40%, #FFD000 80%)",
                            WebkitBackgroundClip: "text",
                            WebkitTextFillColor: "transparent",
                            backgroundClip: "text",
                            filter: "drop-shadow(0 0 40px rgba(255,208,0,0.25))",
                        }}
                    >
                        404
                    </span>

                    {/* Subtle glow under number */}
                    <div
                        className="absolute inset-x-0 bottom-0 h-12 blur-3xl opacity-30"
                        style={{ background: "linear-gradient(90deg, transparent, #FFD000, transparent)" }}
                    />
                </div>

                {/* Divider line */}
                <div className="flex items-center gap-4 w-full max-w-xs mb-8">
                    <div className="flex-1 h-px bg-white/10" />
                    <div className="w-2 h-2 rounded-full bg-yellow-400/60" />
                    <div className="flex-1 h-px bg-white/10" />
                </div>

                {/* Message */}
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white mb-3 tracking-tight">
                    Page Not Found
                </h1>
                <p className="text-slate-400 text-base sm:text-lg leading-relaxed max-w-md mb-10">
                    The page you're looking for doesn't exist or may have been moved.
                    Let's get you back on track.
                </p>

                {/* Action buttons */}
                <div className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
                    <Link
                        href="/"
                        className="flex-1 flex items-center justify-center gap-2 h-12 rounded-xl font-bold text-sm text-[#0d1540] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_8px_30px_rgba(255,208,0,0.4)] active:scale-[0.98]"
                        style={{ background: "linear-gradient(135deg, #FFD000, #ffbe00)" }}
                    >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                        </svg>
                        Go to Homepage
                    </Link>
                    <Link
                        href="/register"
                        className="flex-1 flex items-center justify-center gap-2 h-12 rounded-xl font-bold text-sm text-white border border-white/15 bg-white/5 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/10 hover:border-white/25 active:scale-[0.98]"
                    >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                        </svg>
                        Register School
                    </Link>
                </div>

                {/* Extra links row */}
                <div className="flex items-center gap-6 mt-8 text-xs text-slate-500">
                    <a
                        href="https://demo.schmgtportal.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 hover:text-yellow-400 transition-colors duration-200"
                    >
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        View Live Demo
                    </a>
                    <span className="h-3 w-px bg-white/10" />
                    <a
                        href="mailto:genalphaedtechltd@gmail.com"
                        className="hover:text-yellow-400 transition-colors duration-200"
                    >
                        Contact Support
                    </a>
                    <span className="h-3 w-px bg-white/10" />
                    <Link href="/register" className="hover:text-yellow-400 transition-colors duration-200">
                        Get Started Free
                    </Link>
                </div>
            </div>

            {/* Bottom brand bar */}
            <div className="absolute bottom-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
            <p className="absolute bottom-6 text-[11px] font-medium text-slate-600 tracking-widest uppercase">
                © {new Date().getFullYear()} SchMgtPortal · GenAlpha EdTech Solution
            </p>

            {/* Keyframe animation */}
            <style>{`
                @keyframes float-particle {
                    from { transform: translateY(0px) scale(1); opacity: 0.4; }
                    to   { transform: translateY(-24px) scale(1.2); opacity: 0.15; }
                }
            `}</style>
        </div>
    );
}
