"use client";

import { useState } from "react";
import Link from "next/link";
import type { OmrAppReleaseInfo } from "@/lib/omr-app-release";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Camera,
  Check,
  Copy,
  Download,
  ArrowRight,
  Monitor,
  Package,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TabletSmartphone,
  UploadCloud,
} from "lucide-react";

interface OmrAppDownloadBannerProps {
  releaseInfo: OmrAppReleaseInfo;
  variant?: "banner" | "full";
  examinerCode?: string;
  subdomain?: string;
  schoolName?: string;
  themePrimary?: string | null;
  themeSecondary?: string | null;
}

function isLightHex(hex?: string | null): boolean {
  if (!hex || !/^#?[0-9a-fA-F]{6}$/.test(hex.trim())) return false;
  const clean = hex.trim().replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.65;
}

function resolveHex(hex?: string | null, fallback = "#141f52"): string {
  if (hex && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex.trim())) {
    return hex.trim();
  }
  return fallback;
}

function artifactButtonLabel(target: string, platform: string): string {
  if (target === "windows-exe") return "Windows (.exe)";
  if (target === "windows-msi") return "Windows (.msi)";
  if (target === "android") return "Android (.apk)";
  return `Download for ${platform}`;
}

function ArtifactIcon({ target }: { target: string }) {
  if (target === "ios") return <TabletSmartphone className="w-4 h-4" />;
  if (target === "windows-exe") return <Monitor className="w-4 h-4" />;
  if (target === "windows-msi") return <Package className="w-4 h-4" />;
  return <Smartphone className="w-4 h-4" />;
}

export function OmrAppDownloadBanner({
  releaseInfo,
  variant = "banner",
  examinerCode,
  subdomain,
  schoolName,
  themePrimary,
  themeSecondary,
}: OmrAppDownloadBannerProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const primaryColor = resolveHex(themePrimary, "#141f52");
  const secondaryColor = resolveHex(themeSecondary, "#f59e0b");
  const lightSurface = isLightHex(primaryColor);

  const handleCopy = async (label: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => {
        setCopiedField((prev) => (prev === label ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const readyArtifacts = releaseInfo.artifacts.filter((a) => a.available);

  if (variant === "banner") {
    const textMain = lightSurface ? "text-slate-900" : "text-white";
    const textMuted = lightSurface ? "text-slate-700" : "text-white/85";
    const chipClass = lightSurface
      ? "bg-slate-900/10 hover:bg-slate-900/15 border border-slate-900/15 text-slate-900"
      : "bg-white/15 hover:bg-white/25 border border-white/20 text-white";

    return (
      <Card
        className="rounded-3xl border-0 shadow-sm overflow-hidden"
        style={{ backgroundColor: primaryColor }}
      >
        <CardContent
          className={`p-6 md:p-7 flex flex-col xl:flex-row xl:items-center justify-between gap-5 ${textMain}`}
        >
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-900 shadow-xs"
                style={{ backgroundColor: secondaryColor }}
              >
                <ScanLine className="w-3.5 h-3.5" />
                Android &amp; Windows Desktop (.exe / .msi)
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  lightSurface
                    ? "bg-slate-900/10 text-slate-800"
                    : "bg-white/15 text-white"
                }`}
              >
                <Sparkles className="w-3 h-3" />
                Version {releaseInfo.version}
              </span>
            </div>

            <h2 className="text-lg sm:text-xl font-black tracking-tight">
              Scan &amp; Grade Answer Sheets on Mobile or Windows Desktop
            </h2>
            <p className={`text-xs sm:text-sm leading-relaxed ${textMuted}`}>
              Run bubble-sheet camera scanning and image file grading on{" "}
              <strong className={textMain}>Android</strong> or{" "}
              <strong className={textMain}>Windows PC (.exe / .msi)</strong> with external USB &amp; wireless cameras, then sync results directly to{" "}
              {schoolName || "your campus portal"}.
            </p>

            {(subdomain || examinerCode) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {subdomain && (
                  <button
                    type="button"
                    onClick={() => handleCopy("subdomain", subdomain)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-mono transition ${chipClass}`}
                    title="Copy Campus Subdomain"
                  >
                    <span className="font-sans opacity-80">Subdomain:</span>
                    <span className="font-bold">{subdomain}</span>
                    {copiedField === "subdomain" ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 opacity-80" />
                    )}
                  </button>
                )}
                {examinerCode && (
                  <button
                    type="button"
                    onClick={() => handleCopy("examinerCode", examinerCode)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-mono transition ${chipClass}`}
                    title="Copy Examiner ID"
                  >
                    <span className="font-sans opacity-80">Examiner ID:</span>
                    <span className="font-bold">{examinerCode}</span>
                    {copiedField === "examinerCode" ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 opacity-80" />
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {readyArtifacts.map((artifact) => {
              const isExternal = Boolean(artifact.externalUrl);
              return (
                <a
                  key={artifact.target}
                  href={artifact.downloadUrl}
                  {...(isExternal
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : { download: artifact.fileName })}
                  className="inline-flex items-center gap-2 rounded-xl bg-white text-slate-900 hover:bg-slate-100 px-3.5 py-2.5 text-xs font-bold shadow-sm transition"
                  style={{ color: "#0f172a" }}
                >
                  <span style={{ color: primaryColor }}>
                    <ArtifactIcon target={artifact.target} />
                  </span>
                  <span>{artifactButtonLabel(artifact.target, artifact.platform)}</span>
                </a>
              );
            })}

            <Link
              href="/examiner/app"
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                readyArtifacts.length > 0
                  ? chipClass
                  : "bg-white text-slate-900 hover:bg-slate-100 shadow-sm"
              }`}
            >
              <Download className="w-4 h-4" />
              <span>All Downloads</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  // variant === "full" (/examiner/app Download OMR-App page)
  const textMain = lightSurface ? "text-slate-900" : "text-white";
  const textMuted = lightSurface ? "text-slate-700" : "text-white/85";
  const infoCardSurface = lightSurface
    ? "bg-slate-900/10 border border-slate-900/15 text-slate-900"
    : "bg-white/15 border border-white/20 text-white";
  const infoSubFieldSurface = lightSurface
    ? "bg-white/75 border border-slate-900/10 text-slate-900"
    : "bg-black/20 border border-white/15 text-white";

  return (
    <div className="space-y-6">
      {/* Main Hero Banner using Solid School Theme Color */}
      <Card
        className="rounded-3xl border-0 shadow-sm overflow-hidden"
        style={{ backgroundColor: primaryColor }}
      >
        <CardContent className={`p-6 md:p-8 space-y-6 ${textMain}`}>
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-900 shadow-xs"
                  style={{ backgroundColor: secondaryColor }}
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  Official Mobile &amp; Desktop Client
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                    lightSurface
                      ? "bg-slate-900/10 text-slate-800"
                      : "bg-white/15 text-white"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Latest Release: v{releaseInfo.version}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                {releaseInfo.appName}
              </h1>
              <p className={`text-sm leading-relaxed ${textMuted}`}>
                Optical bubble-sheet scanning, connected USB &amp; wireless camera selection, single or batch image upload, student barcode lookup, and automated script marking run on{" "}
                <strong className={textMain}>Android</strong> and{" "}
                <strong className={textMain}>Windows Desktop (.exe &amp; .msi)</strong>. Select your platform installer below to get started.
              </p>

              <div className={`rounded-2xl p-4 text-xs space-y-1 ${infoCardSurface}`}>
                <p className="font-bold uppercase tracking-wider text-[11px]">
                  What&apos;s New in v{releaseInfo.version}
                </p>
                <p className={`leading-relaxed ${textMuted}`}>{releaseInfo.releaseNotes}</p>
              </div>
            </div>

            {(subdomain || examinerCode) && (
              <div
                className={`rounded-2xl p-4 sm:p-5 space-y-3 min-w-[260px] lg:max-w-xs shrink-0 ${infoCardSurface}`}
              >
                <p className="text-xs font-bold uppercase tracking-wider">
                  Your App Sign-In Details
                </p>
                {schoolName && (
                  <div>
                    <p className="text-[11px] opacity-75">Institution / Campus</p>
                    <p className="text-sm font-bold">{schoolName}</p>
                  </div>
                )}
                {subdomain && (
                  <div
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 ${infoSubFieldSurface}`}
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider opacity-75">
                        School Subdomain
                      </p>
                      <p className="text-xs font-mono font-bold truncate">{subdomain}</p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2 shrink-0 hover:bg-black/10"
                      onClick={() => handleCopy("full-subdomain", subdomain)}
                    >
                      {copiedField === "full-subdomain" ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                )}
                {examinerCode && (
                  <div
                    className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 ${infoSubFieldSurface}`}
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider opacity-75">
                        Examiner ID
                      </p>
                      <p className="text-xs font-mono font-bold truncate">{examinerCode}</p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2 shrink-0 hover:bg-black/10"
                      onClick={() => handleCopy("full-examinerCode", examinerCode)}
                    >
                      {copiedField === "full-examinerCode" ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Platform Download Cards (Android APK + Windows .EXE + Windows .MSI + iOS) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {releaseInfo.artifacts.map((artifact) => {
          const isExternal = Boolean(artifact.externalUrl);
          return (
            <Card
              key={artifact.target}
              className="rounded-3xl border-slate-200/80 bg-white shadow-xs hover:shadow-md transition-all"
            >
              <CardContent className="p-6 flex flex-col justify-between h-full gap-5">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <div
                        className="h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 border border-slate-200 bg-slate-50"
                        style={{ color: primaryColor }}
                      >
                        {artifact.target === "windows-exe" ? (
                          <Monitor className="w-6 h-6" />
                        ) : artifact.target === "windows-msi" ? (
                          <Package className="w-6 h-6" />
                        ) : artifact.target === "ios" ? (
                          <TabletSmartphone className="w-6 h-6" />
                        ) : (
                          <Smartphone className="w-6 h-6" />
                        )}
                      </div>
                      <div>
                        <h3 className="text-base font-black text-slate-900">{artifact.label}</h3>
                        <p className="text-xs font-semibold text-slate-500">
                          {artifact.platform} &bull; {artifact.archOrExt} &bull; v
                          {releaseInfo.version}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold shrink-0 ${
                        artifact.available
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {artifact.available ? artifact.sizeLabel : "Coming Soon"}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {artifact.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
                  {artifact.available ? (
                    <>
                      <a
                        href={artifact.downloadUrl}
                        {...(isExternal
                          ? { target: "_blank", rel: "noopener noreferrer" }
                          : { download: artifact.fileName })}
                        className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white hover:opacity-95 transition shadow-sm"
                        style={{ backgroundColor: primaryColor }}
                      >
                        <Download className="w-4 h-4" />
                        <span>
                          Download {artifactButtonLabel(artifact.target, artifact.platform)} ({artifact.sizeLabel})
                        </span>
                      </a>
                      <span className="text-[11px] font-mono text-slate-500 truncate">
                        {artifact.fileName}
                      </span>
                    </>
                  ) : (
                    <span className="text-xs font-medium text-slate-500">
                      This installer is currently being prepared. Check back shortly or contact your administrator.
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* 4-Step Workflow */}
      <Card className="rounded-3xl border-slate-200 overflow-hidden bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
          <CardTitle className="text-base font-black text-slate-900">
            4-Step Scan &amp; Sync Workflow
          </CardTitle>
          <CardDescription className="text-xs">
            Follow these steps on your Android phone or Windows Desktop PC for every examination.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 p-4 space-y-2 bg-slate-50/50">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
                style={{ backgroundColor: primaryColor }}
              >
                <Download className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold text-slate-900">1. Install &amp; Sign In</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Install GenAlpha OMR v{releaseInfo.version} on Android or Windows (.exe / .msi) and sign in with your campus subdomain and Examiner credentials.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 p-4 space-y-2 bg-slate-50/50">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
                style={{ backgroundColor: primaryColor }}
              >
                <ShieldCheck className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold text-slate-900">2. Load Exam Package</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Confirm your assigned exam shows Answer Key Ready, then sync or import the exam package into the app.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 p-4 space-y-2 bg-slate-50/50">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
                style={{ backgroundColor: primaryColor }}
              >
                <Camera className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold text-slate-900">3. Scan Camera or Images</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Pick your preferred USB/wireless camera on desktop or mobile lens, or upload single/multiple sheet image files for instant grading.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 p-4 space-y-2 bg-slate-50/50">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white"
                style={{ backgroundColor: primaryColor }}
              >
                <UploadCloud className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold text-slate-900">4. Upload &amp; Track Sync</p>
              <p className="text-xs text-slate-600 leading-relaxed">
                Upload your graded batch from the app, then verify progress in{" "}
                <Link href="/examiner/sync" className="font-semibold text-primary hover:underline">
                  Grading &amp; Sync Tracker
                </Link>
                .
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
