"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Download, X, Smartphone, Monitor, Package, ArrowUpRight } from "lucide-react";
import { Button } from "./ui/button";
import { CURRENT_OMR_APP_VERSION } from "@/lib/app-version";

interface FloatingReleaseState {
  version: string;
  downloads: {
    android: string;
    ios: string;
    windowsExe: string;
    windowsMsi: string;
  };
  availability: {
    android: boolean;
    ios: boolean;
    windowsExe: boolean;
    windowsMsi: boolean;
  };
}

export function CbtDownloadButton({ role }: { role?: string }) {
  const [isVisible, setIsVisible] = useState(false);
  const [release, setRelease] = useState<FloatingReleaseState>({
    version: CURRENT_OMR_APP_VERSION,
    downloads: {
      android: `/downloads/omrtech-android-${CURRENT_OMR_APP_VERSION}.apk`,
      ios: "/api/omr/download/ios",
      windowsExe: "/api/omr/download/windows-exe",
      windowsMsi: "/api/omr/download/windows-msi",
    },
    availability: {
      android: true,
      ios: false,
      windowsExe: false,
      windowsMsi: false,
    },
  });

  useEffect(() => {
    const dismissed = localStorage.getItem("omr_download_dismissed");
    if (!dismissed) {
      setIsVisible(true);
    }

    let active = true;
    fetch("/api/omr/version", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.version) return;
        const artifacts = Array.isArray(data.artifacts) ? data.artifacts : [];
        const isReady = (t: string) =>
          Boolean(artifacts.find((a: any) => a.target === t)?.available);

        setRelease({
          version: data.version,
          downloads: {
            android: data.downloads?.android || "/api/omr/download/android",
            ios: data.downloads?.ios || "/api/omr/download/ios",
            windowsExe:
              data.downloads?.["windows-exe"] ||
              data.downloads?.windowsExe ||
              "/api/omr/download/windows-exe",
            windowsMsi:
              data.downloads?.["windows-msi"] ||
              data.downloads?.windowsMsi ||
              "/api/omr/download/windows-msi",
          },
          availability: {
            android: isReady("android"),
            ios: isReady("ios"),
            windowsExe: isReady("windows-exe"),
            windowsMsi: isReady("windows-msi"),
          },
        });
      })
      .catch(() => {
        // Keep defaults on transient network error
      });

    return () => {
      active = false;
    };
  }, []);

  const handleDismiss = () => {
    setIsVisible(false);
    localStorage.setItem("omr_download_dismissed", "true");
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end animate-in slide-in-from-bottom-8 fade-in duration-500">
      <div className="bg-primary text-primary-foreground shadow-2xl rounded-2xl p-4 pr-12 flex flex-wrap items-center gap-3 relative border border-primary/20">
        <button
          onClick={handleDismiss}
          className="absolute top-2 right-2 text-primary-foreground/70 hover:text-white transition-colors bg-black/15 hover:bg-black/25 rounded-full p-1"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="h-10 w-10 bg-white/15 rounded-xl flex items-center justify-center shrink-0">
          <Smartphone className="w-5 h-5 text-white" />
        </div>

        <div className="flex flex-col">
          <span className="text-sm font-bold tracking-tight">
            GenAlpha OMR App (v{release.version})
          </span>
          <span className="text-[10px] text-primary-foreground/80 uppercase tracking-widest font-semibold mt-0.5">
            Android &amp; Windows (.exe / .msi)
          </span>
        </div>

        <div className="flex items-center gap-1.5 ml-2 flex-wrap">
          {release.availability.android && (
            <Button
              asChild
              size="sm"
              className="bg-white text-primary hover:bg-slate-100 font-bold uppercase tracking-widest text-[10px] h-8 px-3 rounded-lg shadow-sm"
            >
              <a href={release.downloads.android} download>
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Android
              </a>
            </Button>
          )}

          {release.availability.windowsExe && (
            <Button
              asChild
              size="sm"
              className="bg-white text-primary hover:bg-slate-100 font-bold uppercase tracking-widest text-[10px] h-8 px-3 rounded-lg shadow-sm"
            >
              <a href={release.downloads.windowsExe} download>
                <Monitor className="w-3.5 h-3.5 mr-1.5" />
                Win .exe
              </a>
            </Button>
          )}

          {release.availability.windowsMsi && (
            <Button
              asChild
              size="sm"
              className="bg-white/15 text-white hover:bg-white/25 font-bold uppercase tracking-widest text-[10px] h-8 px-3 rounded-lg border border-white/20 shadow-sm"
            >
              <a href={release.downloads.windowsMsi} download>
                <Package className="w-3.5 h-3.5 mr-1.5" />
                Win .msi
              </a>
            </Button>
          )}

          {release.availability.ios && (
            <Button
              asChild
              size="sm"
              className="bg-white/15 text-white hover:bg-white/25 font-bold uppercase tracking-widest text-[10px] h-8 px-3 rounded-lg border border-white/20 shadow-sm"
            >
              <a href={release.downloads.ios} target="_blank" rel="noopener noreferrer">
                <Download className="w-3.5 h-3.5 mr-1.5" />
                iOS
              </a>
            </Button>
          )}

          {role === "examiner" && (
            <Button
              asChild
              size="sm"
              className="bg-white text-primary hover:bg-slate-100 font-bold uppercase tracking-widest text-[10px] h-8 px-3 rounded-lg shadow-sm"
            >
              <Link href="/examiner/app">
                All Apps <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
              </Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
