"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ShieldCheck,
  Zap,
  ArrowRight,
  Download,
  Package,
  Menu,
  Lock,
  Monitor,
  ScanLine,
  QrCode,
  Layers,
  Smartphone,
  FileCheck2,
  BarChart3,
  CheckCircle2,
  Building2,
  Sparkles,
  WifiOff,
  Check,
  AlertTriangle,
  ChevronRight,
  Globe,
  Cpu,
  FileSpreadsheet,
  Sliders,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { CURRENT_OMR_APP_VERSION } from "@/lib/app-version";

const ADMIN_PREVIEW_SLIDES = [
  {
    badge: "Step 1 • Answer Key & Sheet Studio",
    title: "Visual OMR Answer Key & Template Designer",
    subtitle: "Configure 10–100 questions, 4 or 5 options (A–E), and weighted scoring in seconds.",
    metrics: [
      { label: "Template Layout", value: "A4 Vector PDF (300 DPI)" },
      { label: "Corner Fiducials", value: "4-Point Homography Lock" },
      { label: "Student Binding", value: "QR + Admission Barcode" },
    ],
    rows: [
      { q: "Q01", key: "B", weight: "1.0 pt", topic: "Algebraic Expressions", dist: "94% Correct" },
      { q: "Q02", key: "D", weight: "1.0 pt", topic: "Quadratic Equations", dist: "88% Correct" },
      { q: "Q03", key: "A", weight: "2.0 pts", topic: "Trigonometric Identities", dist: "79% Correct" },
      { q: "Q04", key: "C", weight: "1.0 pt", topic: "Coordinate Geometry", dist: "91% Correct" },
    ],
  },
  {
    badge: "Step 2 • Cryptographic Package Distribution",
    title: "Ed25519 Signed Offline Exam Packages",
    subtitle: "Publish tamper-proof exam bundles to authorized Desktop & Android Examiner devices.",
    metrics: [
      { label: "Package Signature", value: "Ed25519 Verified" },
      { label: "Payload Checksum", value: "SHA-256 Locked" },
      { label: "Offline Capability", value: "100% Zero-Internet Grading" },
    ],
    rows: [
      { q: "PKG-2026-MTH", key: "v2", weight: "60 Qs", topic: "SS3 Mock Mathematics", dist: "Signed & Active" },
      { q: "PKG-2026-ENG", key: "v1", weight: "100 Qs", topic: "SS3 Use of English", dist: "Signed & Active" },
      { q: "PKG-2026-PHY", key: "v1", weight: "50 Qs", topic: "SS2 Physics Paper 1", dist: "Signed & Active" },
      { q: "PKG-2026-CHM", key: "v3", weight: "50 Qs", topic: "SS2 Chemistry Paper 1", dist: "Signed & Active" },
    ],
  },
  {
    badge: "Step 3 • Multi-Campus & Conflict Resolution",
    title: "Flagged Bubble Inspector & Executive Analytics",
    subtitle: "Inspect low-confidence marks, resolve multi-device scan duplicates, and export broadsheets.",
    metrics: [
      { label: "Auto-Graded Sheets", value: "1,420 / 1,425 (99.6%)" },
      { label: "Flagged for Review", value: "5 Sheets (Double Mark)" },
      { label: "Campus Sync Status", value: "3 / 3 Campuses Live" },
    ],
    rows: [
      { q: "ADM-2026-014", key: "58/60", weight: "96.7%", topic: "Adebayo Oluwaseun (Main Campus)", dist: "Verified" },
      { q: "ADM-2026-089", key: "54/60", weight: "90.0%", topic: "Chukwuemeka Chisom (Annex Campus)", dist: "Verified" },
      { q: "ADM-2026-102", key: "Flagged", weight: "Q19 Multiple", topic: "Ibrahim Musa (Main Campus)", dist: "Needs Review" },
      { q: "ADM-2026-118", key: "59/60", weight: "98.3%", topic: "Okafor Kamsiyochukwu (Lekki Campus)", dist: "Verified" },
    ],
  },
];

export default function MarketingPageClient() {
  const [mounted, setMounted] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroTab, setHeroTab] = useState<"scanner" | "key" | "analytics">("scanner");
  const [activeSlide, setActiveSlide] = useState(0);
  const [sliderPaused, setSliderPaused] = useState(false);
  const [sheetQuestionCount, setSheetQuestionCount] = useState<25 | 50 | 100>(50);
  const [sheetOptionsCount, setSheetOptionsCount] = useState<4 | 5>(4);
  const [portalSubdomain, setPortalSubdomain] = useState("");
  const [appRelease, setAppRelease] = useState<{
    version: string;
    artifacts: Array<{
      target: string;
      downloadUrl?: string;
      sizeLabel?: string;
      available?: boolean;
    }>;
  }>({
    version: CURRENT_OMR_APP_VERSION,
    artifacts: [
      { target: "windows-exe", downloadUrl: "/api/omr/download/windows-exe", sizeLabel: "Setup .EXE", available: true },
      { target: "windows-msi", downloadUrl: "/api/omr/download/windows-msi", sizeLabel: "Installer .MSI", available: true },
      { target: "android", downloadUrl: "/api/omr/download/android", sizeLabel: "Universal .APK", available: true },
      { target: "ios", downloadUrl: "/api/omr/download/ios", sizeLabel: "iOS Build", available: false },
    ],
  });

  useEffect(() => {
    setMounted(true);
    fetch("/api/omr/version", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.version && Array.isArray(data?.artifacts)) {
          setAppRelease({ version: data.version, artifacts: data.artifacts });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (sliderPaused) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % ADMIN_PREVIEW_SLIDES.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [sliderPaused]);

  const handlePortalJump = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = portalSubdomain
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "");
    if (!cleaned) return;

    const host = window.location.host;
    const protocol = window.location.protocol;
    if (host.includes("localhost")) {
      const port = window.location.port ? `:${window.location.port}` : "";
      window.location.href = `${protocol}//${cleaned}.localhost${port}/login`;
    } else {
      const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "omrtech.app";
      window.location.href = `https://${cleaned}.${rootDomain}/login`;
    }
  };

  const optionLetters = sheetOptionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
  const currentSlide = ADMIN_PREVIEW_SLIDES[activeSlide]!;

  return (
    <div className="flex flex-col min-h-screen w-full overflow-x-clip bg-white text-slate-900 selection:bg-primary selection:text-white">
      {/* Sticky Glassmorphic Header */}
      <header className="w-full h-16 sm:h-[72px] border-b border-slate-200/80 bg-white/85 backdrop-blur-md sticky top-0 z-50 transition-all">
        <div className="w-full max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 font-extrabold text-lg sm:text-xl tracking-tight text-primary group min-w-0">
            <div className="relative h-9 w-9 shrink-0 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-1 overflow-hidden shadow-sm group-hover:scale-105 transition-transform">
              <Image
                src="/icon.png"
                alt="GenAlpha OMR Logo"
                width={28}
                height={28}
                className="object-contain"
              />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="leading-none truncate">GenAlpha OMR</span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mt-0.5 hidden lg:inline">
                Optical Mark Recognition Engine
              </span>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav className="ml-auto hidden lg:flex lg:gap-6 xl:gap-7 items-center shrink-0">
            <Link href="#features" className="text-sm font-semibold text-slate-600 hover:text-primary transition-colors whitespace-nowrap">
              Features
            </Link>
            <Link href="#how-it-works" className="text-sm font-semibold text-slate-600 hover:text-primary transition-colors whitespace-nowrap">
              How It Works
            </Link>
            <Link href="#in-action" className="text-sm font-semibold text-slate-600 hover:text-primary transition-colors whitespace-nowrap">
              Live Previews
            </Link>
            <Link href="#multi-campus" className="text-sm font-semibold text-slate-600 hover:text-primary transition-colors whitespace-nowrap">
              Multi-Campus
            </Link>
            <Link href="#download" className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:opacity-80 transition-opacity whitespace-nowrap">
              <Download className="h-3.5 w-3.5 shrink-0" />
              Download App
            </Link>

            <div className="h-5 w-px bg-slate-200" />

            <Button
              size="sm"
              className="bg-primary text-primary-foreground hover:bg-primary/90 shadow-md shadow-primary/15 rounded-lg px-4 xl:px-5 font-bold whitespace-nowrap"
              asChild
            >
              <Link href="/register">
                Create School Portal <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </nav>

          {/* Mobile & Tablet Nav Actions + Drawer */}
          <div className="ml-auto flex items-center gap-2 lg:hidden shrink-0">
            <Button
              size="sm"
              className="hidden sm:inline-flex bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm rounded-lg px-3.5 font-bold whitespace-nowrap"
              asChild
            >
              <Link href="/register">Create School Portal</Link>
            </Button>
            {mounted && (
              <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Toggle navigation menu">
                    <Menu className="h-6 w-6 text-slate-700" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="flex flex-col gap-5 pt-8 pb-6 w-[88vw] max-w-xs sm:max-w-sm overflow-y-auto">
                  <div className="flex items-center gap-2.5 pb-4 border-b">
                    <Image src="/icon.png" alt="GenAlpha OMR" width={28} height={28} className="object-contain" />
                    <span className="font-extrabold text-lg text-primary">GenAlpha OMR</span>
                  </div>
                  <Link
                    href="#features"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-base font-semibold text-slate-700 hover:text-primary"
                  >
                    Features
                  </Link>
                  <Link
                    href="#how-it-works"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-base font-semibold text-slate-700 hover:text-primary"
                  >
                    How It Works
                  </Link>
                  <Link
                    href="#in-action"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-base font-semibold text-slate-700 hover:text-primary"
                  >
                    Live Previews
                  </Link>
                  <Link
                    href="#multi-campus"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-base font-semibold text-slate-700 hover:text-primary"
                  >
                    Single & Multi-Campus
                  </Link>
                  <Link
                    href="#download"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-base font-bold text-primary flex items-center gap-2"
                  >
                    <Download className="h-4 w-4" />
                    Download Unified App
                  </Link>
                  <div className="border-t my-2" />
                  <Button
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90 shadow rounded-xl h-11 font-bold"
                    asChild
                  >
                    <Link href="/register" onClick={() => setMobileMenuOpen(false)}>
                      Create Your Free Portal <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                </SheetContent>
              </Sheet>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* JSON-LD Structured Data for SEO / AEO */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "SoftwareApplication",
                  name: "GenAlpha OMR Engine",
                  applicationCategory: "EducationalApplication",
                  operatingSystem: "Web, Windows, Android",
                  offers: {
                    "@type": "Offer",
                    price: "0",
                    priceCurrency: "USD",
                    description: "Instant school OMR portal provisioning for single and multi-campus institutions.",
                  },
                  creator: {
                    "@id": "#organization",
                  },
                  featureList: [
                    "Instant School & Multi-Campus Domain Provisioning",
                    "A4 Vector OMR Bubble Sheet Generator with QR & Fiducial Markers",
                    "Offline Desktop & Android OMR Examiner App",
                    "Ed25519 Signed Exam Packages & Conflict Resolution",
                  ],
                },
                {
                  "@type": "Organization",
                  "@id": "#organization",
                  name: "GenAlpha EdTech Solution LTD",
                  url: "https://omrtech.app",
                  logo: "https://omrtech.app/icon.png",
                },
              ],
            }),
          }}
        />

        {/* ─── HERO SECTION ──────────────────────────────────────────────────────── */}
        <section className="w-full py-10 sm:py-14 lg:py-16 xl:py-20 bg-primary relative overflow-hidden text-white">
          <div className="absolute top-0 inset-x-0 h-px bg-white/10 pointer-events-none" />

          <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-8 xl:gap-12 items-center relative z-10">
            {/* Left Column: Copy, CTAs & Quick Subdomain Launcher */}
            <div className="lg:col-span-6 min-w-0 space-y-5 sm:space-y-6 text-center lg:text-left pt-1 lg:pt-0">
              <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-secondary text-[11px] sm:text-xs font-bold tracking-wide backdrop-blur-sm">
                <ScanLine className="h-3.5 w-3.5 shrink-0" />
                <span>Web Portal + Offline Desktop & Android OMR Scanner</span>
              </div>

              <h1 className="text-[1.75rem] leading-[1.15] font-extrabold tracking-tight sm:text-4xl md:text-5xl xl:text-[3.35rem] lg:leading-[1.1]">
                Create Your School OMR Portal in Minutes{" "}
                <span className="text-secondary block sm:inline mt-1 sm:mt-0">Zero Setup Needed</span>
              </h1>

              <p className="max-w-[600px] text-slate-200/90 text-sm sm:text-lg md:text-xl leading-relaxed mx-auto lg:mx-0">
                Design printable A4 bubble sheets with QR codes, distribute cryptographically signed exam packages, and
                grade thousands of scripts offline with deterministic computer vision.
              </p>

              {/* Primary CTAs */}
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-3.5 justify-center lg:justify-start pt-1">
                <Button
                  size="lg"
                  className="w-full sm:w-auto h-12 sm:h-[52px] px-6 sm:px-7 rounded-xl text-sm sm:text-base font-extrabold shadow-xl hover:shadow-2xl hover:-translate-y-0.5 transition-all bg-secondary text-secondary-foreground hover:bg-secondary/90 border border-secondary"
                  asChild
                >
                  <Link href="/register">
                    Create Your Free School Portal <ArrowRight className="ml-2 h-4 w-4 shrink-0" />
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full sm:w-auto h-12 sm:h-[52px] px-6 rounded-xl text-sm sm:text-base font-semibold bg-white/5 border-white/20 text-white hover:bg-white/10 hover:text-white backdrop-blur-sm transition-all hover:-translate-y-0.5"
                  asChild
                >
                  <Link href="#download">
                    <Download className="mr-2 h-4 w-4 shrink-0" />
                    Download Unified App
                  </Link>
                </Button>
              </div>

              {/* Instant School Portal Launcher */}
              <div className="pt-2 sm:pt-3 max-w-md mx-auto lg:mx-0">
                <form
                  onSubmit={handlePortalJump}
                  className="p-2 min-[420px]:p-1.5 rounded-xl bg-slate-900/60 border border-white/15 backdrop-blur-md flex flex-col min-[420px]:flex-row items-stretch min-[420px]:items-center gap-2"
                >
                  <div className="flex items-center gap-2 flex-1 min-w-0 px-1 min-[420px]:px-0">
                    <Globe className="h-4 w-4 text-slate-400 ml-1 min-[420px]:ml-2.5 shrink-0" />
                    <input
                      type="text"
                      value={portalSubdomain}
                      onChange={(e) => setPortalSubdomain(e.target.value)}
                      placeholder="Enter school subdomain..."
                      aria-label="Enter school subdomain"
                      className="bg-transparent text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none flex-1 min-w-0 py-1 min-[420px]:py-0"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full min-[420px]:w-auto px-3.5 py-2 min-[420px]:py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors shrink-0 flex items-center justify-center gap-1"
                  >
                    Open Portal <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </form>
                <p className="text-[11px] text-slate-300/75 mt-1.5 pl-1 break-words">
                  Example: <span className="text-secondary font-mono">kings-college.omrtech.app</span> • Supports
                  Single & Multi-Campus groups
                </p>
              </div>
            </div>

            {/* Right Column: Interactive Live OMR Vision & Portal Showcase Mockup */}
            <div className="lg:col-span-6 relative mx-auto w-full max-w-xl lg:max-w-none min-w-0">
              <div className="rounded-2xl border border-white/15 bg-slate-900/90 backdrop-blur-xl shadow-2xl overflow-hidden transition-all duration-500">
                {/* Browser Window Bar + Mode Switcher */}
                <div className="border-b border-white/10 flex flex-wrap sm:flex-nowrap items-center justify-between px-3 sm:px-4 py-2 sm:py-2.5 bg-slate-950/70 gap-2">
                  <div className="flex items-center gap-1.5 shrink-0 order-1">
                    <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-rose-500" />
                    <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-amber-500" />
                    <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-emerald-500" />
                  </div>

                  {/* Interactive Mode Pills */}
                  <div className="w-full sm:w-auto order-3 sm:order-2 grid grid-cols-3 sm:flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/10">
                    <button
                      type="button"
                      onClick={() => setHeroTab("scanner")}
                      className={`px-1.5 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-bold transition-all text-center whitespace-nowrap ${heroTab === "scanner"
                          ? "bg-secondary text-slate-950 shadow-sm"
                          : "text-slate-300 hover:text-white"
                        }`}
                    >
                      <span className="sm:hidden">1. Scanner</span>
                      <span className="hidden sm:inline">1. Vision Scanner</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroTab("key")}
                      className={`px-1.5 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-bold transition-all text-center whitespace-nowrap ${heroTab === "key"
                          ? "bg-secondary text-slate-950 shadow-sm"
                          : "text-slate-300 hover:text-white"
                        }`}
                    >
                      <span className="sm:hidden">2. Key</span>
                      <span className="hidden sm:inline">2. Answer Key</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroTab("analytics")}
                      className={`px-1.5 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-bold transition-all text-center whitespace-nowrap ${heroTab === "analytics"
                          ? "bg-secondary text-slate-950 shadow-sm"
                          : "text-slate-300 hover:text-white"
                        }`}
                    >
                      <span className="sm:hidden">3. Results</span>
                      <span className="hidden sm:inline">3. Batch Results</span>
                    </button>
                  </div>

                  <div className="order-2 sm:order-3 flex lg:hidden xl:flex items-center gap-1.5 text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    OFFLINE READY
                  </div>
                </div>

                {/* Tab 1: Live Vision OMR Scanner Simulation */}
                {heroTab === "scanner" && (
                  <div className="p-3.5 sm:p-5 lg:p-4 xl:p-6 bg-slate-950/60 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 sm:gap-4 lg:gap-3 xl:gap-4 items-center">
                      {/* Simulated A4 OMR Sheet with Fiducials & Laser Scan Line */}
                      <div className="sm:col-span-7 min-w-0 bg-white text-slate-900 rounded-xl p-3 sm:p-3.5 lg:p-2.5 xl:p-3.5 shadow-inner relative overflow-hidden border-2 border-emerald-400/70">
                        {/* Corner Fiducial Markers */}
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 bg-slate-950 border-2 border-emerald-500 flex items-center justify-center">
                            <div className="w-1.5 h-1.5 bg-emerald-400" />
                          </div>
                          <div className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-slate-700 text-center leading-tight min-w-0">
                            KINGS COLLEGE • SS3 MOCK MATHEMATICS
                          </div>
                          <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 bg-slate-950 border-2 border-emerald-500 flex items-center justify-center">
                            <div className="w-1.5 h-1.5 bg-emerald-400" />
                          </div>
                        </div>

                        {/* Student Header Strip */}
                        <div className="flex items-center justify-between gap-2 bg-slate-100 rounded-lg p-2 mb-3 border border-slate-200">
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold text-slate-500">CANDIDATE</div>
                            <div className="text-xs font-extrabold text-slate-900 truncate">ADEBAYO OLUWASEUN</div>
                            <div className="text-[10px] font-mono text-slate-600 truncate">ADM-2026-014 • MAIN CAMPUS</div>
                          </div>
                          <div className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded bg-slate-900 text-white flex items-center justify-center">
                            <QrCode className="h-6 w-6 sm:h-7 sm:w-7 text-emerald-400" />
                          </div>
                        </div>

                        {/* Bubble Grid Preview */}
                        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-x-3 sm:gap-x-4 lg:gap-x-2 xl:gap-x-4 gap-y-1.5 text-[10px] font-mono px-0.5 sm:px-1 lg:px-0 xl:px-1">
                          {[
                            { q: "01", ans: 1, status: "correct" },
                            { q: "02", ans: 3, status: "correct" },
                            { q: "03", ans: 0, status: "correct" },
                            { q: "04", ans: 2, status: "correct" },
                            { q: "05", ans: 1, status: "correct" },
                            { q: "06", ans: 3, status: "wrong" },
                            { q: "07", ans: 0, status: "correct" },
                            { q: "08", ans: 2, status: "correct" },
                            { q: "09", ans: 1, status: "correct" },
                            { q: "10", ans: 0, status: "correct" },
                          ].map((row) => (
                            <div key={row.q} className="flex items-center justify-between gap-1 py-0.5 border-b border-slate-100">
                              <span className="font-bold text-slate-500 shrink-0">{row.q}</span>
                              <div className="flex items-center gap-1 lg:gap-0.5 xl:gap-1">
                                {["A", "B", "C", "D"].map((opt, idx) => {
                                  const isFilled = idx === row.ans;
                                  const isCorrect = row.status === "correct";
                                  return (
                                    <span
                                      key={opt}
                                      className={`w-4 h-4 lg:w-3.5 lg:h-3.5 xl:w-4 xl:h-4 rounded-full flex items-center justify-center text-[8px] lg:text-[7.5px] xl:text-[8px] font-bold border ${isFilled
                                          ? isCorrect
                                            ? "bg-emerald-600 text-white border-emerald-600 ring-2 ring-emerald-200"
                                            : "bg-rose-600 text-white border-rose-600 ring-2 ring-rose-200"
                                          : "border-slate-300 text-slate-400"
                                        }`}
                                    >
                                      {opt}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Bottom Fiducials */}
                        <div className="flex items-center justify-between gap-2 mt-2.5">
                          <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 bg-slate-950 border-2 border-emerald-500 flex items-center justify-center">
                            <div className="w-1.5 h-1.5 bg-emerald-400" />
                          </div>
                          <span className="text-[8.5px] sm:text-[9px] font-mono text-emerald-700 font-bold text-center leading-tight">
                            ✓ 4/4 FIDUCIALS LOCKED • HOMOGRAPHY OK
                          </span>
                          <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 bg-slate-950 border-2 border-emerald-500 flex items-center justify-center">
                            <div className="w-1.5 h-1.5 bg-emerald-400" />
                          </div>
                        </div>
                      </div>

                      {/* Real-time Telemetry Panel */}
                      <div className="sm:col-span-5 min-w-0 space-y-3">
                        <div className="p-3 sm:p-3.5 rounded-xl bg-slate-900 border border-white/10">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Instant Grading Result
                          </div>
                          <div className="text-xl sm:text-2xl font-black text-emerald-400 mt-0.5">58 / 60 (96.7%)</div>
                          <div className="text-[11px] text-slate-300 mt-1">
                            Graded in <span className="font-bold text-white">140ms</span> • Confidence:{" "}
                            <span className="text-emerald-400 font-bold">99.4%</span>
                          </div>
                        </div>

                        <div className="p-3 sm:p-3.5 rounded-xl bg-slate-900 border border-white/10 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-400">QR Student Match</span>
                            <span className="text-emerald-400 font-bold shrink-0">✓ Verified</span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-400">Double Marks</span>
                            <span className="text-slate-200 font-bold shrink-0">0 Detected</span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-400">Package Signature</span>
                            <span className="text-secondary font-mono text-[11px] shrink-0">Ed25519 OK</span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-secondary/10 border border-secondary/30 text-xs text-secondary flex items-center gap-2">
                          <WifiOff className="h-4 w-4 shrink-0" />
                          <span>Works 100% offline on Windows & Android; syncs when reconnected.</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 2: Answer Key Studio Preview */}
                {heroTab === "key" && (
                  <div className="p-4 sm:p-6 bg-slate-950/60 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-secondary uppercase tracking-wider">
                          Campus Admin Portal
                        </div>
                        <div className="text-sm sm:text-base font-extrabold text-white">
                          SS3 Mock Mathematics • 60 Questions (A–D)
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0 whitespace-nowrap">
                        Answer Key Locked
                      </span>
                    </div>
                    <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-2.5">
                      {[
                        { q: "Q01", ans: "B", pts: "1 pt" },
                        { q: "Q02", ans: "D", pts: "1 pt" },
                        { q: "Q03", ans: "A", pts: "2 pts" },
                        { q: "Q04", ans: "C", pts: "1 pt" },
                        { q: "Q05", ans: "B", pts: "1 pt" },
                        { q: "Q06", ans: "A", pts: "1 pt" },
                      ].map((item) => (
                        <div
                          key={item.q}
                          className="p-2.5 rounded-lg bg-slate-900 border border-white/10 flex items-center justify-between gap-2"
                        >
                          <span className="text-xs font-mono font-bold text-slate-300">{item.q}</span>
                          <div className="flex items-center gap-1">
                            {["A", "B", "C", "D"].map((opt) => (
                              <span
                                key={opt}
                                className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center ${item.ans === opt
                                    ? "bg-secondary text-slate-950"
                                    : "bg-slate-800 text-slate-400"
                                  }`}
                              >
                                {opt}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-300">
                      <span>✓ Generates A4 Printable OMR PDF + Signed .omrpkg Bundle</span>
                      <span className="text-secondary font-bold shrink-0">SHA-256 Verified</span>
                    </div>
                  </div>
                )}

                {/* Tab 3: Multi-Campus Batch Results Preview */}
                {heroTab === "analytics" && (
                  <div className="p-4 sm:p-6 bg-slate-950/60 space-y-4">
                    <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 sm:gap-3">
                      <div className="p-3 rounded-xl bg-slate-900 border border-white/10 min-w-0">
                        <div className="text-[10px] text-slate-400 uppercase font-bold">Total Scanned</div>
                        <div className="text-lg sm:text-xl font-black text-white mt-0.5">1,425</div>
                        <div className="text-[10px] text-emerald-400">Across 3 Campuses</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-900 border border-white/10 min-w-0">
                        <div className="text-[10px] text-slate-400 uppercase font-bold">Mean Score</div>
                        <div className="text-lg sm:text-xl font-black text-secondary mt-0.5">78.4%</div>
                        <div className="text-[10px] text-slate-300">Pass Rate: 91.2%</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-900 border border-white/10 min-w-0">
                        <div className="text-[10px] text-slate-400 uppercase font-bold">Conflicts</div>
                        <div className="text-lg sm:text-xl font-black text-emerald-400 mt-0.5">0 Open</div>
                        <div className="text-[10px] text-slate-300">5 Resolved</div>
                      </div>
                    </div>
                    <div className="space-y-2">
                      {[
                        { campus: "Main Campus (Ikeja)", scanned: "620 / 620", avg: "81.2%" },
                        { campus: "Annex Campus (Lekki)", scanned: "495 / 495", avg: "77.9%" },
                        { campus: "Junior & Senior College (Abuja)", scanned: "310 / 310", avg: "75.4%" },
                      ].map((c) => (
                        <div
                          key={c.campus}
                          className="p-2.5 rounded-lg bg-slate-900 border border-white/10 flex flex-col min-[460px]:flex-row min-[460px]:items-center justify-between gap-1.5 text-xs"
                        >
                          <span className="font-bold text-white min-w-0 truncate">{c.campus}</span>
                          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
                            <span className="text-slate-400">{c.scanned} scripts</span>
                            <span className="font-bold text-emerald-400">{c.avg} Avg</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ─── SOCIAL PROOF & HIGH-TRUST METRICS STRIP ─────────────────────────── */}
        <section className="w-full py-8 sm:py-10 bg-slate-50 border-b border-slate-200">
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4 sm:space-y-5">
            <p className="text-[11px] sm:text-xs font-bold tracking-widest text-slate-500 uppercase flex items-center justify-center gap-3 sm:gap-4">
              <span className="hidden sm:block w-10 lg:w-12 h-px bg-slate-300" />
              <span>Engineered for schools, exam bodies & multi-campus institutions</span>
              <span className="hidden sm:block w-10 lg:w-12 h-px bg-slate-300" />
            </p>
            <div className="grid grid-cols-1 min-[440px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6 text-slate-700 font-semibold text-xs sm:text-sm">
              <div className="flex items-center justify-center gap-2 bg-white py-3 px-4 rounded-xl border border-slate-200/80 shadow-sm">
                <Zap className="h-4 w-4 text-primary shrink-0" />
                <span>Portals provisioned in seconds</span>
              </div>
              <div className="flex items-center justify-center gap-2 bg-white py-3 px-4 rounded-xl border border-slate-200/80 shadow-sm">
                <QrCode className="h-4 w-4 text-primary shrink-0" />
                <span>A4 Vector OMR sheets generated instantly</span>
              </div>
              <div className="flex items-center justify-center gap-2 bg-white py-3 px-4 rounded-xl border border-slate-200/80 shadow-sm">
                <WifiOff className="h-4 w-4 text-primary shrink-0" />
                <span>100% offline Desktop & Android grading</span>
              </div>
              <div className="flex items-center justify-center gap-2 bg-white py-3 px-4 rounded-xl border border-slate-200/80 shadow-sm">
                <Layers className="h-4 w-4 text-primary shrink-0" />
                <span>Single-school & Multi-Campus ready</span>
              </div>
            </div>
          </div>
        </section>

        {/* ─── FEATURES SECTION (UPGRADED BENTO GRID) ─────────────────────────── */}
        <section id="features" className="w-full py-14 sm:py-20 lg:py-24 bg-white">
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-14 lg:mb-16">
              <div className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3.5 py-1 text-xs font-bold text-primary mb-3">
                Enterprise OMR Platform
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900">
                Everything you need to run high-stakes OMR exams
              </h2>
              <p className="mt-3 sm:mt-4 text-sm sm:text-base lg:text-lg text-slate-600">
                Simple, fast, and built for real school and examination workflows—from sheet generation to offline
                grading and broadsheet export.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {/* Feature 1 */}
              <div className="flex flex-col items-start space-y-3.5 sm:space-y-4 p-5 sm:p-7 rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all min-w-0">
                <div className="p-3 bg-primary/10 rounded-xl text-primary">
                  <Zap className="h-6 w-6" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">Get Your School Portal Instantly</h3>
                <p className="text-slate-600 leading-relaxed text-sm sm:text-base">
                  Register your school and claim your dedicated subdomain (e.g.{" "}
                  <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded break-all sm:break-normal">
                    school.omrtech.app
                  </span>
                  ) immediately with zero technical setup.
                </p>
              </div>

              {/* Feature 2 */}
              <div className="flex flex-col items-start space-y-3.5 sm:space-y-4 p-5 sm:p-7 rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all min-w-0">
                <div className="p-3 bg-primary/10 rounded-xl text-primary">
                  <QrCode className="h-6 w-6" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">Vector A4 OMR Sheet Generator</h3>
                <p className="text-slate-600 leading-relaxed text-sm sm:text-base">
                  Generate print-ready A4 bubble sheets (10 to 100 questions, A–D or A–E) with 4-corner fiducial
                  markers and candidate QR codes.
                </p>
              </div>

              {/* Feature 3: Highlighted "Available Now" Native App Card (matching schmgtportal style) */}
              <article className="flex flex-col items-start space-y-3.5 sm:space-y-4 p-5 sm:p-7 rounded-2xl border border-primary/25 bg-primary/5 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all relative overflow-hidden min-w-0">
                <div className="pointer-events-none absolute top-0 right-0 overflow-hidden whitespace-nowrap bg-primary text-primary-foreground text-[10px] font-bold uppercase py-1 px-8 translate-x-[25px] translate-y-[15px] rotate-45 border-y border-primary/20 z-10 shadow-sm">
                  Available Now
                </div>
                <div className="p-3 bg-primary text-white rounded-xl shadow-sm">
                  <Monitor className="h-6 w-6" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 pr-6">Offline Examiner App Engine</h3>
                <p className="text-slate-600 leading-relaxed text-sm sm:text-base">
                  Examiners log in with their Examiner Code on Windows Desktop or Android to scan and grade OMR sheets
                  100% offline with homography alignment.
                </p>
              </article>

              {/* Feature 4 */}
              <div className="flex flex-col items-start space-y-3.5 sm:space-y-4 p-5 sm:p-7 rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all min-w-0">
                <div className="p-3 bg-primary/10 rounded-xl text-primary">
                  <Layers className="h-6 w-6" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">Multi-Campus Director Suite</h3>
                <p className="text-slate-600 leading-relaxed text-sm sm:text-base">
                  Manage standalone schools or multi-campus school groups under one Executive Director with
                  campus-isolated admins, examiners, and analytics.
                </p>
              </div>

              {/* Feature 5 */}
              <div className="flex flex-col items-start space-y-3.5 sm:space-y-4 p-5 sm:p-7 rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all min-w-0">
                <div className="p-3 bg-primary/10 rounded-xl text-primary">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">Ed25519 Signed Exam Packages</h3>
                <p className="text-slate-600 leading-relaxed text-sm sm:text-base">
                  Every offline exam package is cryptographically signed and SHA-256 verified so answer keys and
                  scoring rules remain tamper-proof on field devices.
                </p>
              </div>

              {/* Feature 6 */}
              <div className="flex flex-col items-start space-y-3.5 sm:space-y-4 p-5 sm:p-7 rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all min-w-0">
                <div className="p-3 bg-primary/10 rounded-xl text-primary">
                  <FileCheck2 className="h-6 w-6" />
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">Conflict & Flagged Sheet Review</h3>
                <p className="text-slate-600 leading-relaxed text-sm sm:text-base">
                  Automatically flag double-filled or erased bubbles, resolve multi-device scan duplicates, and export
                  verified score sheets to CSV or PDF.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ─── HOW IT WORKS (4-STEP CONNECTED WORKFLOW) ───────────────────────── */}
        <section id="how-it-works" className="w-full py-14 sm:py-20 lg:py-24 bg-slate-50 border-t border-slate-200">
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-14 lg:mb-16">
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-bold text-slate-600 mb-3 shadow-sm">
                Simple 4-Step Pipeline
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900">
                How It Works
              </h2>
              <p className="mt-3 text-slate-600 text-sm sm:text-base lg:text-lg">
                Go from school registration to graded OMR broadsheets in minutes.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 relative">
              <div className="hidden lg:block absolute top-[24px] left-[12%] w-[76%] h-px bg-slate-300 z-0" />
              {[
                {
                  step: "1",
                  title: "Register Your School in 1 Minute",
                  desc: "Choose Single School or Multi-Campus Group and get your dedicated school portal (.omrtech.app) provisioned immediately.",
                },
                {
                  step: "2",
                  title: "Onboard Classes, Students & Examiners",
                  desc: "Complete the guided setup wizard, upload your student directory, and generate Examiner login codes for your grading staff.",
                },
                {
                  step: "3",
                  title: "Generate OMR Sheets & Signed Packages",
                  desc: "Set your exam answer key, print vector A4 OMR bubble sheets, and publish the signed offline exam package.",
                },
                {
                  step: "4",
                  title: "Scan Offline & Publish Results",
                  desc: "Examiners scan sheets offline on Desktop or Android, sync graded batches to your portal, and export official score sheets.",
                },
              ].map((item) => (
                <article
                  key={item.step}
                  className="flex flex-col items-center text-center space-y-3 sm:space-y-3.5 relative z-10 bg-slate-50 pt-1 min-w-0"
                >
                  <div className="w-12 h-12 rounded-full bg-primary text-white flex items-center justify-center text-lg font-extrabold shadow-md ring-8 ring-slate-50">
                    {item.step}
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">{item.title}</h3>
                  <p className="text-slate-600 text-sm leading-relaxed max-w-[280px]">{item.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ─── PRODUCT PREVIEWS IN ACTION (3 ALTERNATING INTERACTIVE SECTIONS) ─ */}
        <section id="in-action" className="w-full py-14 sm:py-20 lg:py-24 bg-white overflow-hidden border-t border-slate-200">
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16 lg:mb-20">
              <div className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3.5 py-1 text-xs font-bold text-primary mb-3">
                Interactive Product Tour
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900">
                See Your OMR Portal in Action
              </h2>
              <p className="mt-3 text-slate-600 text-sm sm:text-base lg:text-lg">
                Explore the Admin Portal, Interactive A4 OMR Sheet Customizer, and Offline Examiner App.
              </p>
            </div>

            <div className="space-y-14 sm:space-y-20 lg:space-y-24">
              {/* Preview 1: Admin & Director Interactive Slider */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 xl:gap-14 items-center">
                <div className="lg:col-span-5 min-w-0 order-2 lg:order-1 space-y-4 sm:space-y-5">
                  <div className="inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold bg-primary/5 text-primary border-primary/20">
                    Admin & Director View
                  </div>
                  <h3 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900">
                    Unified OMR Exam & Package Command Center
                  </h3>
                  <p className="text-slate-600 text-sm sm:text-base lg:text-lg leading-relaxed">
                    Create OMR exams, configure weighted answer keys, issue Ed25519 signed offline packages, and
                    inspect flagged or conflicted scripts from one intuitive dashboard.
                  </p>
                  <div className="space-y-2 pt-1">
                    {ADMIN_PREVIEW_SLIDES.map((s, idx) => (
                      <button
                        key={s.title}
                        type="button"
                        onClick={() => setActiveSlide(idx)}
                        className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-2 ${activeSlide === idx
                            ? "border-primary bg-primary/5 text-primary font-bold shadow-sm"
                            : "border-slate-200 hover:border-slate-300 text-slate-600"
                          }`}
                      >
                        <span className="text-xs sm:text-sm min-w-0">{s.title}</span>
                        <ChevronRight className="h-4 w-4 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className="lg:col-span-7 min-w-0 order-1 lg:order-2"
                  onMouseEnter={() => setSliderPaused(true)}
                  onMouseLeave={() => setSliderPaused(false)}
                >
                  <div className="rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
                    <div className="h-10 bg-slate-100 border-b border-slate-200 flex items-center px-3 sm:px-4 justify-between gap-2">
                      <div className="flex gap-1.5 sm:gap-2 shrink-0">
                        <div className="h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full bg-rose-400" />
                        <div className="h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full bg-amber-400" />
                        <div className="h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full bg-emerald-400" />
                      </div>
                      <div className="text-[10px] sm:text-[11px] font-mono text-slate-500 min-w-0 truncate text-center">
                        admin.kings-college.omrtech.app
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        {ADMIN_PREVIEW_SLIDES.map((_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setActiveSlide(idx)}
                            className={`h-2 rounded-full transition-all ${activeSlide === idx ? "w-5 sm:w-6 bg-primary" : "w-2 bg-slate-300"
                              }`}
                            aria-label={`View slide ${idx + 1}`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 bg-slate-50/60">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                            {currentSlide.badge}
                          </span>
                          <h4 className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">{currentSlide.title}</h4>
                          <p className="text-xs text-slate-500 mt-0.5">{currentSlide.subtitle}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 min-[440px]:grid-cols-3 gap-2.5 sm:gap-3">
                        {currentSlide.metrics.map((m) => (
                          <div key={m.label} className="p-3 rounded-xl bg-white border border-slate-200 shadow-sm min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {m.label}
                            </div>
                            <div className="text-xs sm:text-sm font-extrabold text-slate-900 mt-1 break-words">{m.value}</div>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                        <div className="divide-y divide-slate-100">
                          {currentSlide.rows.map((r) => (
                            <div
                              key={r.q}
                              className="px-3 sm:px-4 py-2.5 flex items-center justify-between text-xs gap-2 hover:bg-slate-50"
                            >
                              <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                                <span className="font-mono font-bold text-primary bg-primary/10 px-1.5 sm:px-2 py-0.5 rounded shrink-0 text-[11px] sm:text-xs">
                                  {r.q}
                                </span>
                                <span className="font-semibold text-slate-800 truncate">{r.topic}</span>
                              </div>
                              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                                <span className="text-slate-500 hidden sm:inline">{r.weight}</span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${r.dist.includes("Needs")
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-emerald-100 text-emerald-800"
                                    }`}
                                >
                                  {r.dist}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Preview 2: Interactive A4 OMR Sheet Customizer */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 xl:gap-14 items-center">
                <div className="lg:col-span-7 min-w-0 order-1 relative">
                  <div className="rounded-2xl border border-slate-200 bg-white shadow-2xl p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <Sliders className="h-4 w-4 text-primary shrink-0" />
                        <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-700">
                          Interactive A4 OMR Sheet Preview
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        {([25, 50, 100] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setSheetQuestionCount(cnt)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${sheetQuestionCount === cnt
                                ? "bg-primary text-white"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                              }`}
                          >
                            {cnt} Qs
                          </button>
                        ))}
                        {([4, 5] as const).map((opts) => (
                          <button
                            key={opts}
                            type="button"
                            onClick={() => setSheetOptionsCount(opts)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${sheetOptionsCount === opts
                                ? "bg-secondary text-slate-950"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                              }`}
                          >
                            A–{opts === 5 ? "E" : "D"}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Simulated A4 Sheet */}
                    <div className="rounded-xl border-2 border-slate-800 bg-white p-3 sm:p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 bg-slate-950" />
                        <div className="text-center min-w-0">
                          <div className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-slate-900 leading-tight">
                            OFFICIAL OMR ANSWER SHEET ({sheetQuestionCount} QUESTIONS • OPTIONS A–
                            {sheetOptionsCount === 5 ? "E" : "D"})
                          </div>
                          <div className="text-[9px] sm:text-[10px] text-slate-500 font-mono mt-0.5">
                            USE HB PENCIL OR DARK PEN • SHADE CIRCLES COMPLETELY
                          </div>
                        </div>
                        <div className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 bg-slate-950" />
                      </div>

                      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5 pt-1">
                        {Array.from({ length: 9 }).map((_, idx) => {
                          const qNum = idx + 1;
                          return (
                            <div
                              key={qNum}
                              className="flex items-center justify-between gap-1.5 px-2 py-1.5 sm:py-1 rounded bg-slate-50 border border-slate-200/80 text-[10px] font-mono min-w-0"
                            >
                              <span className="font-bold text-slate-600 shrink-0">{String(qNum).padStart(2, "0")}</span>
                              <div className="flex items-center gap-1 shrink-0">
                                {optionLetters.map((letter, optIdx) => (
                                  <span
                                    key={letter}
                                    className={`w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold border ${(qNum + optIdx) % 4 === 0
                                        ? "bg-slate-900 text-white border-slate-900"
                                        : "border-slate-400 text-slate-500"
                                      }`}
                                  >
                                    {letter}
                                  </span>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 bg-slate-950" />
                        <span className="text-[9.5px] sm:text-[10px] font-mono text-slate-500 text-center">
                          Layout: {sheetQuestionCount <= 25 ? "2 Columns" : sheetQuestionCount <= 50 ? "3 Columns" : "4 Columns"} • Vector PDF
                        </span>
                        <div className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 bg-slate-950" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 min-w-0 order-2 space-y-4 sm:space-y-5">
                  <div className="inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold bg-emerald-50 text-emerald-700 border-emerald-200">
                    Vector OMR Sheet Engine
                  </div>
                  <h3 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900">
                    Print-Ready A4 OMR Bubble Sheets on Ordinary Paper
                  </h3>
                  <p className="text-slate-600 text-sm sm:text-base lg:text-lg leading-relaxed">
                    No expensive proprietary scanner paper required. Print high-contrast vector OMR sheets on standard
                    80gsm A4 paper using any office laser or inkjet printer.
                  </p>
                  <ul className="space-y-2.5 text-sm text-slate-700 font-medium">
                    <li className="flex items-start sm:items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                      <span>Pre-filled student QR codes or blank generic sheets</span>
                    </li>
                    <li className="flex items-start sm:items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                      <span>4-corner fiducial markers for perspective & skew correction</span>
                    </li>
                    <li className="flex items-start sm:items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                      <span>Supports 10 to 100 objective questions (A–D or A–E)</span>
                    </li>
                  </ul>
                </div>
              </div>

              {/* Preview 3: Examiner App View (Desktop & Android) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 xl:gap-14 items-center">
                <div className="lg:col-span-5 min-w-0 order-2 lg:order-1 space-y-4 sm:space-y-5">
                  <div className="inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold bg-blue-50 text-blue-700 border-blue-200">
                    Examiner Desktop & Android App
                  </div>
                  <h3 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900">
                    Two-Stage Provisioning & Offline Batch Grading
                  </h3>
                  <p className="text-slate-600 text-sm sm:text-base lg:text-lg leading-relaxed">
                    Just like students use a dedicated CBT app, your examiners use the native{" "}
                    <strong>GenAlpha OMR Examiner App</strong>. Provision once with your school subdomain, sign in with
                    an Examiner Code, and grade entire class batches offline.
                  </p>
                  <div className="flex flex-wrap gap-2 sm:gap-2.5 pt-1 sm:pt-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800 text-xs font-bold">
                      <Monitor className="h-3.5 w-3.5 text-primary shrink-0" /> Windows x64 & x86
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-bold">
                      <Smartphone className="h-3.5 w-3.5 text-emerald-600 shrink-0" /> Android APK
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-bold">
                      <WifiOff className="h-3.5 w-3.5 text-amber-600 shrink-0" /> SQLite Offline Queue
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-7 min-w-0 order-1 lg:order-2">
                  <div className="rounded-2xl border border-slate-200 bg-slate-900 text-white shadow-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 shrink-0 rounded-lg bg-secondary text-slate-950 flex items-center justify-center font-black">
                          <ScanLine className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">
                            GenAlpha OMR Unified App v{appRelease.version}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            Provisioned: kings-college.omrtech.app
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0 whitespace-nowrap">
                        Examiner: EXM-2026-004
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-slate-800/80 border border-white/10 space-y-1.5 min-w-0">
                        <div className="text-[10px] font-bold uppercase text-slate-400">Step 1 • School Binding</div>
                        <div className="text-sm font-bold text-white">Subdomain + Campus Lock</div>
                        <p className="text-xs text-slate-300">
                          Binds the app to your school logo, HSL colors, and active campus list automatically.
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-slate-800/80 border border-white/10 space-y-1.5 min-w-0">
                        <div className="text-[10px] font-bold uppercase text-slate-400">Step 2 • Offline Sync</div>
                        <div className="text-sm font-bold text-secondary">Idempotent Result Upload</div>
                        <p className="text-xs text-slate-300">
                          Queues graded sheets locally and syncs batch scores when internet is restored.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ─── SINGLE SCHOOL VS MULTI-CAMPUS ARCHITECTURE SECTION ─────────────── */}
        <section id="multi-campus" className="w-full py-14 sm:py-20 lg:py-24 bg-slate-50 border-t border-slate-200">
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-14">
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3.5 py-1 text-xs font-bold text-slate-600 mb-3 shadow-sm">
                Flexible Institutional Architecture
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900">
                Built for Both Single Schools & Multi-Campus Groups
              </h2>
              <p className="mt-3 text-slate-600 text-sm sm:text-base lg:text-lg">
                Choose the structure that fits your institution during registration.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 max-w-5xl mx-auto">
              {/* Single School Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm flex flex-col justify-between space-y-6 min-w-0">
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold">
                    <Building2 className="h-3.5 w-3.5 shrink-0" />
                    Single-Campus Mode
                  </div>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">Standalone School Portal</h3>
                  <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                    Ideal for individual primary, secondary, or tutorial colleges operating on a single site.
                  </p>
                  <ul className="space-y-2.5 text-sm text-slate-700 pt-2">
                    <li className="flex items-start sm:items-center gap-2.5">
                      <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                      <span className="break-words">Dedicated school subdomain (e.g. myschool.omrtech.app)</span>
                    </li>
                    <li className="flex items-start sm:items-center gap-2.5">
                      <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                      <span>Direct School Admin & Examiner dashboards</span>
                    </li>
                    <li className="flex items-start sm:items-center gap-2.5">
                      <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                      <span>Guided 3-step onboarding wizard</span>
                    </li>
                  </ul>
                </div>
                <Button asChild className="w-full h-11 font-bold rounded-xl bg-primary text-white hover:bg-primary/90">
                  <Link href="/register">Register Single School</Link>
                </Button>
              </div>

              {/* Multi-Campus Card */}
              <div className="rounded-2xl border-2 border-primary bg-white p-6 sm:p-8 shadow-lg flex flex-col justify-between space-y-6 relative min-w-0">
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary/25 text-slate-900 text-xs font-extrabold">
                    <Layers className="h-3.5 w-3.5 text-primary shrink-0" />
                    Multi-Campus Group Mode
                  </div>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                    Executive Director + Multiple Campuses
                  </h3>
                  <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                    Ideal for school groups with Primary & Secondary sections or multiple geographic annexes under one
                    umbrella domain.
                  </p>
                  <ul className="space-y-2.5 text-sm text-slate-700 pt-2">
                    <li className="flex items-start sm:items-center gap-2.5">
                      <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                      <span>Centralized Executive Director Portal (/director)</span>
                    </li>
                    <li className="flex items-start sm:items-center gap-2.5">
                      <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                      <span>Campus selector dropdown on Web & Examiner App login</span>
                    </li>
                    <li className="flex items-start sm:items-center gap-2.5">
                      <Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                      <span>Cross-campus OMR exam & result comparison</span>
                    </li>
                  </ul>
                </div>
                <Button
                  asChild
                  className="w-full h-11 font-extrabold rounded-xl bg-secondary text-secondary-foreground hover:bg-secondary/90"
                >
                  <Link href="/register">Register Multi-Campus Group</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* ─── UNIFIED OMR SYSTEM APP DOWNLOAD SECTION ────────────────────────── */}
        <section id="download" className="w-full py-16 sm:py-20 lg:py-24 bg-slate-950 text-white relative overflow-hidden">
          <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-10 sm:space-y-12">
            <div className="text-center max-w-3xl mx-auto space-y-3.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-secondary/30 bg-secondary/10 px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-secondary">
                <Download className="h-3.5 w-3.5" />
                Unified OMR System App &bull; v{appRelease.version}
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
                Download the Complete GenAlpha OMR Ecosystem
              </h2>
              <p className="text-slate-300 text-sm sm:text-base lg:text-lg leading-relaxed">
                Install one unified suite for Windows Desktop and Android. Includes Guided School Registration,
                dedicated Director &amp; Campus Admin Portals, Built-In App Browser with In-Suite PDF Downloads, and
                Offline Examiner OMR Vision Scanning.
              </p>
            </div>

            {(() => {
              const findArtifact = (target: string, fallbackUrl: string) => {
                const hit = appRelease.artifacts.find((a) => a.target === target);
                return {
                  url: hit?.downloadUrl || fallbackUrl,
                  sizeLabel: hit?.sizeLabel || "",
                  available: hit?.available ?? target !== "ios",
                };
              };
              const winExe = findArtifact("windows-exe", "/api/omr/download/windows-exe");
              const winMsi = findArtifact("windows-msi", "/api/omr/download/windows-msi");
              const android = findArtifact("android", "/api/omr/download/android");
              const ios = findArtifact("ios", "/api/omr/download/ios");

              return (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Windows Desktop Card */}
                  <div className="rounded-2xl border border-white/15 bg-slate-900/90 p-6 sm:p-7 flex flex-col justify-between space-y-6 shadow-xl">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="h-11 w-11 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center">
                          <Monitor className="h-6 w-6" />
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] font-bold border border-emerald-500/30">
                          Windows 10 / 11 (x64)
                        </span>
                      </div>
                      <h3 className="text-xl font-extrabold text-white">Windows Desktop Suite</h3>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        Full-screen Admin/Director command console, USB &amp; wireless camera OMR grading, and
                        built-in WebView2 browser with in-suite printing.
                      </p>
                    </div>
                    <div className="space-y-2.5">
                      <a
                        href={winExe.url}
                        className="w-full h-11 rounded-xl bg-secondary hover:bg-secondary/90 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                      >
                        <Download className="h-4 w-4 shrink-0" />
                        <span>Download .EXE Setup</span>
                        {winExe.sizeLabel && (
                          <span className="text-[11px] font-bold opacity-80">({winExe.sizeLabel})</span>
                        )}
                      </a>
                      <a
                        href={winMsi.url}
                        className="w-full h-10 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-white font-bold text-xs flex items-center justify-center gap-2 transition"
                      >
                        <Package className="h-3.5 w-3.5 shrink-0" />
                        <span>Download .MSI Enterprise Package</span>
                        {winMsi.sizeLabel && (
                          <span className="text-[11px] text-slate-300">({winMsi.sizeLabel})</span>
                        )}
                      </a>
                    </div>
                  </div>

                  {/* Android Mobile Card */}
                  <div className="rounded-2xl border-2 border-secondary/60 bg-slate-900 p-6 sm:p-7 flex flex-col justify-between space-y-6 shadow-2xl">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="h-11 w-11 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center">
                          <Smartphone className="h-6 w-6" />
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-secondary/20 text-secondary text-[11px] font-bold border border-secondary/30">
                          Android 8.0+ APK
                        </span>
                      </div>
                      <h3 className="text-xl font-extrabold text-white">Android Mobile App</h3>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        Signed universal APK with Examiner camera OMR scanner, multi-role Director &amp; Admin mobile
                        workspaces, Light/Dark modes, and MediaStore Downloads.
                      </p>
                    </div>
                    <div className="space-y-2.5">
                      <a
                        href={android.url}
                        className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                      >
                        <Download className="h-4 w-4 shrink-0" />
                        <span>Download Android .APK</span>
                        {android.sizeLabel && (
                          <span className="text-[11px] font-bold opacity-85">({android.sizeLabel})</span>
                        )}
                      </a>
                      <p className="text-[11px] text-slate-400 text-center">
                        Universal APK (ARM64 + ARMv7 + x86_64) &bull; Offline ready
                      </p>
                    </div>
                  </div>

                  {/* Web + iOS Companion Card */}
                  <div className="rounded-2xl border border-white/15 bg-slate-900/90 p-6 sm:p-7 flex flex-col justify-between space-y-6 shadow-xl">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="h-11 w-11 rounded-xl bg-white/10 border border-white/20 text-white flex items-center justify-center">
                          <Globe className="h-6 w-6" />
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200 text-[11px] font-bold border border-white/15">
                          Cloud Portal &amp; iOS
                        </span>
                      </div>
                      <h3 className="text-xl font-extrabold text-white">Web Portal &amp; iPhone</h3>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        Create your dedicated school domain right inside the app or online. Sign in seamlessly on any
                        browser at <span className="text-secondary font-mono">yourschool.omrtech.app</span>.
                      </p>
                    </div>
                    <div className="space-y-2.5">
                      {ios.available ? (
                        <a
                          href={ios.url}
                          className="w-full h-11 rounded-xl bg-white text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition hover:bg-slate-100"
                        >
                          <Download className="h-4 w-4 shrink-0" />
                          <span>Download iOS Package</span>
                        </a>
                      ) : (
                        <Button
                          asChild
                          className="w-full h-11 rounded-xl bg-white text-slate-950 hover:bg-slate-100 font-black text-xs sm:text-sm"
                        >
                          <Link href="/register">
                            Provision Your School Domain <ArrowRight className="ml-1.5 h-4 w-4" />
                          </Link>
                        </Button>
                      )}
                      <p className="text-[11px] text-slate-400 text-center">
                        Or register inside the Desktop / Android app on first launch
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </section>

        {/* ─── FINAL CTA SECTION ──────────────────────────────────────────────── */}
        <section className="w-full py-16 sm:py-20 lg:py-24 bg-white relative overflow-hidden border-t border-slate-200">
          <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6 sm:space-y-8 relative z-10">
            <div className="space-y-4 sm:space-y-5">
              <h2 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
                Create Your School OMR Portal Today. It&apos;s Free and Fast.
              </h2>
              <p className="text-slate-600 text-sm sm:text-lg lg:text-xl font-medium">
                Get started in minutes. Provision your dedicated school subdomain with zero technical setup.
              </p>
            </div>
            <div className="pt-1 sm:pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button
                size="lg"
                className="w-full sm:w-auto h-12 sm:h-14 px-6 sm:px-10 text-sm sm:text-base lg:text-lg font-extrabold rounded-xl shadow-xl hover:shadow-2xl transition-all bg-primary text-primary-foreground hover:bg-primary/90 hover:-translate-y-0.5"
                asChild
              >
                <Link href="/register">
                  Create Your Free Portal <ArrowRight className="ml-2 h-5 w-5 shrink-0" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* ─── FOOTER ─────────────────────────────────────────────────────────── */}
      <footer className="w-full py-10 sm:py-12 bg-primary text-[#D1D5DB]">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-8 md:gap-12">
          {/* Brand Column */}
          <div className="space-y-4 min-w-0 sm:col-span-2 md:col-span-1">
            <div className="flex items-center gap-3 font-bold text-white text-xl">
              <Image
                src="/icon.png"
                alt="GenAlpha OMR Logo"
                width={32}
                height={32}
                className="object-contain rounded-lg bg-white p-1 shrink-0 shadow-sm"
              />
              <span>GenAlpha OMR</span>
            </div>
            <p className="text-sm leading-relaxed max-w-xs">
              Enterprise optical mark recognition portal and offline grading engine for modern schools and multi-campus
              institutions.
            </p>
            <div className="inline-flex max-w-full items-center gap-2 mt-4 text-xs font-medium text-emerald-300 bg-emerald-400/10 px-3 py-1.5 rounded-full border border-emerald-400/20">
              <Lock className="h-3 w-3 shrink-0" />
              <span>Ed25519 Signed & Tenant-Isolated OMR Data</span>
            </div>
          </div>

          {/* Navigation Column */}
          <div className="space-y-4 md:pl-12 lg:pl-20 min-w-0">
            <h4 className="text-white font-semibold">Product</h4>
            <ul className="space-y-3 text-sm">
              <li>
                <Link href="#features" className="hover:text-white transition-colors">
                  Features
                </Link>
              </li>
              <li>
                <Link href="#how-it-works" className="hover:text-white transition-colors">
                  How It Works
                </Link>
              </li>
              <li>
                <Link href="#in-action" className="hover:text-white transition-colors">
                  Interactive Previews
                </Link>
              </li>
              <li>
                <Link href="#download" className="hover:text-white transition-colors">
                  Download Unified App
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-white transition-colors text-secondary font-semibold">
                  Get Started
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact Column */}
          <div className="space-y-4 min-w-0">
            <h4 className="text-white font-semibold">Contact</h4>
            <ul className="space-y-3 text-sm">
              <li>
                <a href="mailto:support@omrtech.app" className="hover:text-white transition-colors break-all sm:break-normal">
                  support@omrtech.app
                </a>
              </li>
              <li className="flex items-center gap-2">Lagos, Nigeria</li>
              <li className="pt-1">
                <Link href="/control-room" className="text-xs text-slate-400 hover:text-white transition-colors">
                  Platform Control Room
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 sm:mt-12 pt-6 sm:pt-8 border-t border-white/10 text-xs sm:text-sm flex flex-col md:flex-row items-center justify-between gap-4 sm:gap-6 text-center md:text-left">
          <p>
            © {new Date().getFullYear()} GenAlpha OMR. A product of{" "}
            <strong className="text-secondary font-black">GenAlpha EdTech Solution</strong>.
          </p>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-secondary bg-secondary/10 px-3 py-1.5 rounded-full">
            <Zap className="h-3 w-3 shrink-0" />
            <span>Fast, deterministic & offline-capable grading</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

