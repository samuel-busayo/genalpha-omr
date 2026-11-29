import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import {
    isTauriEnvironment,
    openUrlInAppBrowser,
    openUrlInExternalBrowser,
} from "../lib/inAppBrowser";
import {
    ENDPOINTS,
    IS_DEV_BUILD,
    deduplicateEndpointUrls,
    getPortalBaseUrl,
} from "../lib/config";
import { AppPlatform, getAppRuntimeInfo } from "../lib/runtimePlatform";

export const OMR_CHECK_UPDATES_EVENT = "omr:check-for-updates";

export function triggerAppUpdateCheck() {
    if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(OMR_CHECK_UPDATES_EVENT));
    }
}

type UpdateTarget = "android" | "ios" | "windows-exe" | "windows-msi";

interface VersionArtifact {
    target: string;
    downloadUrl?: string;
    sizeLabel?: string;
    available?: boolean;
}

interface VersionInfo {
    version: string;
    releaseNotes?: string;
    pubDate?: string;
    artifacts?: VersionArtifact[];
    downloads: {
        android?: string;
        ios?: string;
        "windows-exe"?: string;
        "windows-msi"?: string;
        windowsExe?: string;
        windowsMsi?: string;
    };
}

interface UpdateCheckerProps {
    isOnline: boolean;
}

type CheckStatus = "idle" | "checking" | "available" | "up-to-date" | "error";

export function UpdateChecker({ isOnline }: UpdateCheckerProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [status, setStatus] = useState<CheckStatus>("idle");
    const [errorMessage, setErrorMessage] = useState<string>("");
    const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);
    const [currentVersion, setCurrentVersion] = useState<string>("0.1.4");
    const [downloadState, setDownloadState] = useState<{
        stage: "idle" | "downloading" | "ready" | "error";
        percent: number;
        receivedBytes: number;
        totalBytes: number;
        filePath?: string;
        error?: string;
    }>({ stage: "idle", percent: 0, receivedBytes: 0, totalBytes: 0 });
    const [runtimePlatform, setRuntimePlatform] = useState<AppPlatform>(() => {
        if (typeof navigator === "undefined") return "android";
        const ua = navigator.userAgent || "";
        if (/iPad|iPhone|iPod/i.test(ua)) return "ios";
        if (/Android/i.test(ua)) return "android";
        if (/Windows/i.test(ua)) return "windows";
        return "android";
    });
    const [isDownloading, setIsDownloading] = useState(false);

    const [selectedTarget, setSelectedTarget] = useState<UpdateTarget>(() => {
        if (typeof navigator !== "undefined") {
            const ua = navigator.userAgent || "";
            if (/iPad|iPhone|iPod/i.test(ua)) return "ios";
            if (/Windows/i.test(ua) && !/Android/i.test(ua)) return "windows-exe";
        }
        return "android";
    });

    // Read installed app version and OS platform cleanly once on mount
    useEffect(() => {
        let isMounted = true;
        getAppRuntimeInfo().then((info) => {
            if (!isMounted) return;
            setCurrentVersion(info.version);
            setRuntimePlatform(info.platform);
            if (info.platform === "windows") {
                setSelectedTarget((prev) =>
                    prev === "windows-msi" ? "windows-msi" : "windows-exe"
                );
            } else if (info.platform === "ios") {
                setSelectedTarget("ios");
            } else if (info.platform === "android") {
                setSelectedTarget("android");
            }
        });
        return () => {
            isMounted = false;
        };
    }, []);

    const performUpdateCheck = useCallback(async () => {
        setIsOpen(true);

        if (!navigator.onLine && !isOnline) {
            setStatus("error");
            setErrorMessage(
                "You are currently offline. Please connect to the internet to check for GenAlpha OMR updates."
            );
            return;
        }

        setStatus("checking");
        setErrorMessage("");

        try {
            const runtime = await getAppRuntimeInfo();
            const current = runtime.version || currentVersion || "0.1.1";
            setCurrentVersion(current);
            setRuntimePlatform(runtime.platform);

            const portalBase = getPortalBaseUrl();
            const endpointsToTry = deduplicateEndpointUrls([
                ENDPOINTS.version,
                `${portalBase}/api/omr/version`,
                ...(!IS_DEV_BUILD
                    ? [
                        "https://www.omrtech.app/api/omr/version",
                        "https://omrtech.app/api/omr/version",
                    ]
                    : []),
            ]);

            const fetchWithTimeout = async (url: string): Promise<VersionInfo> => {
                const res = await tauriFetch(url, {
                    method: "GET",
                    connectTimeout: 5000,
                } as any).catch(() =>
                    fetch(url, {
                        cache: "no-store",
                    })
                );
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const data = await res.json();
                if (!data?.version) throw new Error("Invalid version data");
                return data;
            };

            const info = await Promise.any(
                endpointsToTry.map((url) => fetchWithTimeout(url))
            ).catch(() => null);

            if (!info || !info.version) {
                setStatus("error");
                setErrorMessage(
                    "Unable to reach the release server. Please check your network connection and try again."
                );
                return;
            }

            setVersionInfo(info);

            if (isNewerVersion(info.version, current)) {
                setStatus("available");
                console.log(`[OMR] Update available: ${current} -> ${info.version}`);
            } else {
                setStatus("up-to-date");
            }
        } catch (e: any) {
            console.warn("[OMR] Update check failed:", e);
            setStatus("error");
            setErrorMessage(e?.message || "Failed to check for updates.");
        }
    }, [currentVersion, isOnline]);

    // Listen for explicit user-triggered "Check Updates" clicks
    useEffect(() => {
        const handleTrigger = () => {
            setDownloadState({ stage: "idle", percent: 0, receivedBytes: 0, totalBytes: 0 });
            performUpdateCheck();
        };
        window.addEventListener(OMR_CHECK_UPDATES_EVENT, handleTrigger);
        return () => {
            window.removeEventListener(OMR_CHECK_UPDATES_EVENT, handleTrigger);
        };
    }, [performUpdateCheck]);

    // Subscribe to native download progress from both Android bridge and Tauri desktop events
    useEffect(() => {
        const applyProgress = (detail: any) => {
            if (!detail) return;
            const stage = detail.stage === "ready" || detail.stage === "error" || detail.stage === "downloading"
                ? detail.stage
                : "downloading";
            setDownloadState({
                stage,
                percent: Number(detail.percent) || 0,
                receivedBytes: Number(detail.receivedBytes) || 0,
                totalBytes: Number(detail.totalBytes) || 0,
                filePath: detail.filePath || undefined,
                error: detail.error || undefined,
            });
            if (stage === "ready" || stage === "error") {
                setIsDownloading(false);
            }
        };

        const domHandler = (ev: Event) => {
            applyProgress((ev as CustomEvent).detail);
        };
        window.addEventListener("omr:update-progress", domHandler);

        let unlistenTauri: (() => void) | undefined;
        if (isTauriEnvironment()) {
            import("@tauri-apps/api/event")
                .then(({ listen }) => listen("omr://update-progress", (e) => applyProgress(e.payload)))
                .then((fn) => {
                    unlistenTauri = fn;
                })
                .catch(() => {});
        }

        return () => {
            window.removeEventListener("omr:update-progress", domHandler);
            if (unlistenTauri) unlistenTauri();
        };
    }, []);

    if (!isOpen) return null;

    const portalBase = getPortalBaseUrl();
    const isWindowsRuntime = runtimePlatform === "windows";
    const resolveTargetDownloadUrl = (target: UpdateTarget): string => {
        if (!versionInfo) return `${portalBase}/api/omr/download/${target}`;
        const artifactUrl = versionInfo.artifacts?.find(
            (a) => a.target === target
        )?.downloadUrl;
        if (artifactUrl) return artifactUrl;
        if (target === "windows-exe") {
            return (
                versionInfo.downloads?.["windows-exe"] ||
                versionInfo.downloads?.windowsExe ||
                `${portalBase}/api/omr/download/windows-exe`
            );
        }
        if (target === "windows-msi") {
            return (
                versionInfo.downloads?.["windows-msi"] ||
                versionInfo.downloads?.windowsMsi ||
                `${portalBase}/api/omr/download/windows-msi`
            );
        }
        return (
            versionInfo.downloads?.[target] ||
            `${portalBase}/api/omr/download/${target}`
        );
    };

    const activeTarget: UpdateTarget = isWindowsRuntime
        ? selectedTarget === "windows-msi"
            ? "windows-msi"
            : "windows-exe"
        : selectedTarget === "ios"
            ? "ios"
            : "android";
    const downloadUrl = versionInfo ? resolveTargetDownloadUrl(activeTarget) : "";

    const suggestedUpdateFilename = versionInfo
        ? activeTarget === "windows-exe"
            ? `omrtech-windows-${versionInfo.version}-x64-setup.exe`
            : activeTarget === "windows-msi"
                ? `omrtech-windows-${versionInfo.version}-x64.msi`
                : `omrtech-android-${versionInfo.version}.apk`
        : "GenAlpha-OMR-Update";

    const handleDownload = async () => {
        if (!downloadUrl) return;
        setIsDownloading(true);
        setDownloadState({ stage: "downloading", percent: 0, receivedBytes: 0, totalBytes: 0 });

        try {
            if (activeTarget === "ios") {
                await openUrlInExternalBrowser(downloadUrl);
                setDownloadState({ stage: "ready", percent: 100, receivedBytes: 0, totalBytes: 0 });
                setIsDownloading(false);
                return;
            }

            if (typeof window !== "undefined" && window.GenAlphaNative?.downloadAndInstallUpdate) {
                window.GenAlphaNative.downloadAndInstallUpdate(downloadUrl, suggestedUpdateFilename);
                return;
            }

            if (isTauriEnvironment()) {
                const savedPath = await invoke<string>("download_and_install_update", {
                    url: downloadUrl,
                    filename: suggestedUpdateFilename,
                });
                setDownloadState((prev) => ({
                    ...prev,
                    stage: "ready",
                    percent: 100,
                    filePath: savedPath || prev.filePath,
                }));
                setIsDownloading(false);
                return;
            }

            await openUrlInAppBrowser(downloadUrl, "GenAlpha OMR Update");
            setDownloadState({ stage: "idle", percent: 0, receivedBytes: 0, totalBytes: 0 });
            setIsDownloading(false);
        } catch (openErr: any) {
            console.warn("[OMR] Direct update download failed:", openErr);
            setDownloadState({
                stage: "error",
                percent: 0,
                receivedBytes: 0,
                totalBytes: 0,
                error: openErr?.message || "Direct installer download failed. Try Open in Browser below.",
            });
            setIsDownloading(false);
        }
    };

    const handleOpenInBrowserFallback = async () => {
        if (!downloadUrl) return;
        try {
            await openUrlInExternalBrowser(downloadUrl);
        } catch {
            await openUrlInAppBrowser(downloadUrl, "GenAlpha OMR Update").catch(() => {});
        }
    };

    const platformChoices: Array<{ id: UpdateTarget; label: string }> = isWindowsRuntime
        ? [
            { id: "windows-exe", label: "Windows (.EXE Setup)" },
            { id: "windows-msi", label: "Windows (.MSI Installer)" },
        ]
        : [
            { id: "android", label: "Android (.APK)" },
            { id: "ios", label: "iOS (iPhone / iPad)" },
        ];

    const downloadButtonLabel =
        activeTarget === "windows-exe"
            ? "Download Windows .EXE"
            : activeTarget === "windows-msi"
                ? "Download Windows .MSI"
                : activeTarget === "ios"
                    ? "Download iOS Update"
                    : "Download Android APK";

    return (
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden ring-1 ring-black/5">
                {/* Header Banner */}
                <div className="bg-primary px-6 py-4 flex items-center justify-between text-white">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 bg-white/15 rounded-2xl flex items-center justify-center backdrop-blur-sm border border-white/20 shrink-0">
                            <svg
                                className="h-5 w-5 text-emerald-300"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2.5}
                                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                                />
                            </svg>
                        </div>
                        <div>
                            <p className="font-black text-xs uppercase tracking-wider text-slate-200">
                                {isWindowsRuntime ? "Desktop Updates" : "App Updates"}
                            </p>
                            <p className="text-white font-black text-sm tracking-tight">
                                Current Version: v{currentVersion}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => !isDownloading && setIsOpen(false)}
                        disabled={isDownloading}
                        className="h-8 w-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white transition-colors disabled:opacity-50"
                        title="Close"
                    >
                        <svg
                            className="h-4 w-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2.5}
                                d="M6 18L18 6M6 6l12 12"
                            />
                        </svg>
                    </button>
                </div>

                {/* Body Content */}
                <div className="p-6 space-y-5">
                    {status === "checking" && (
                        <div className="py-8 text-center space-y-3">
                            <div className="h-12 w-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mx-auto">
                                <svg
                                    className="h-6 w-6 animate-spin text-indigo-600"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                >
                                    <circle
                                        className="opacity-25"
                                        cx="12"
                                        cy="12"
                                        r="10"
                                        stroke="currentColor"
                                        strokeWidth="4"
                                    />
                                    <path
                                        className="opacity-75"
                                        fill="currentColor"
                                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                                    />
                                </svg>
                            </div>
                            <div className="space-y-1">
                                <p className="text-sm font-black text-slate-900 uppercase tracking-wider">
                                    Checking for Updates...
                                </p>
                                <p className="text-xs font-medium text-slate-600">
                                    Checking if a newer version of GenAlpha OMR is available.
                                </p>
                            </div>
                        </div>
                    )}

                    {status === "up-to-date" && (
                        <div className="space-y-5">
                            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3.5">
                                <div className="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                    <svg
                                        className="h-5 w-5"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2.5}
                                            d="M5 13l4 4L19 7"
                                        />
                                    </svg>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-sm font-black text-emerald-950">
                                        You&apos;re Up to Date!
                                    </p>
                                    <p className="text-xs font-medium text-emerald-800 leading-relaxed">
                                        You are using the latest version of GenAlpha OMR (<strong>v{currentVersion}</strong>).
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-2.5">
                                <button
                                    type="button"
                                    onClick={performUpdateCheck}
                                    className="h-10 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs uppercase tracking-wider transition-colors"
                                >
                                    Check Again
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsOpen(false)}
                                    className="h-10 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs uppercase tracking-wider transition-colors"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    )}

                    {status === "error" && (
                        <div className="space-y-5">
                            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1">
                                <p className="text-sm font-black">Update Check Failed</p>
                                <p className="text-xs font-medium text-rose-800 leading-relaxed">
                                    {errorMessage}
                                </p>
                            </div>

                            <div className="flex items-center justify-end gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setIsOpen(false)}
                                    className="h-10 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs uppercase tracking-wider transition-colors"
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    onClick={performUpdateCheck}
                                    className="h-10 px-5 rounded-xl bg-primary hover:bg-primary/90 text-white font-black text-xs uppercase tracking-wider transition-colors"
                                >
                                    Retry Check
                                </button>
                            </div>
                        </div>
                    )}

                    {status === "available" && versionInfo && (
                        <div className="space-y-4">
                            <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-between">
                                <div>
                                    <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 block">
                                        New Version Ready
                                    </span>
                                    <span className="text-base font-black text-slate-900">
                                        v{currentVersion} →{" "}
                                        <span className="text-indigo-700">v{versionInfo.version}</span>
                                    </span>
                                </div>
                                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-black text-[10px] uppercase tracking-wider">
                                    Recommended
                                </span>
                            </div>

                            <div className="space-y-1.5">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                                    {isWindowsRuntime
                                        ? "Select Windows Installer Format"
                                        : "Select Mobile Platform"}
                                </span>
                                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl">
                                    {platformChoices.map((p) => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => setSelectedTarget(p.id)}
                                            className={`flex-1 h-8 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${activeTarget === p.id
                                                ? "bg-white text-slate-900 shadow-sm"
                                                : "text-slate-600 hover:text-slate-900"
                                                }`}
                                        >
                                            {p.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {versionInfo.releaseNotes && (
                                <div className="space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                                        What&apos;s New
                                    </span>
                                    <p className="text-xs text-slate-700 font-medium leading-relaxed bg-slate-50 p-3 rounded-2xl border border-slate-200 max-h-28 overflow-y-auto">
                                        {versionInfo.releaseNotes}
                                    </p>
                                </div>
                            )}

                            {downloadState.stage === "downloading" && (
                                <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-2">
                                    <div className="flex items-center justify-between text-[11px] font-bold text-indigo-900">
                                        <span>Downloading installer directly...</span>
                                        <span>
                                            {downloadState.percent > 0
                                                ? `${downloadState.percent}%`
                                                : downloadState.receivedBytes > 0
                                                    ? `${(downloadState.receivedBytes / 1048576).toFixed(1)} MB`
                                                    : "Starting..."}
                                        </span>
                                    </div>
                                    <div className="h-2 w-full rounded-full bg-indigo-100 overflow-hidden">
                                        <div
                                            className="h-full bg-indigo-600 transition-all duration-150"
                                            style={{
                                                width: `${Math.max(4, downloadState.percent || 12)}%`,
                                            }}
                                        />
                                    </div>
                                    {downloadState.totalBytes > 0 && (
                                        <p className="text-[10px] font-semibold text-indigo-700">
                                            {(downloadState.receivedBytes / 1048576).toFixed(1)} MB /{" "}
                                            {(downloadState.totalBytes / 1048576).toFixed(1)} MB
                                        </p>
                                    )}
                                </div>
                            )}

                            {downloadState.stage === "ready" && (
                                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-900 space-y-1">
                                    <p className="font-black text-emerald-950">
                                        Update Downloaded &amp; Installer Launched
                                    </p>
                                    {downloadState.filePath && (
                                        <p className="font-mono text-[10px] break-all text-emerald-800">
                                            Saved to: {downloadState.filePath}
                                        </p>
                                    )}
                                </div>
                            )}

                            {downloadState.stage === "error" && downloadState.error && (
                                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
                                    {downloadState.error}
                                </div>
                            )}

                            <div className="flex items-center gap-2.5 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setIsOpen(false)}
                                    disabled={isDownloading}
                                    className="h-11 px-4 rounded-2xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs uppercase tracking-wider transition-colors"
                                >
                                    Later
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDownload}
                                    disabled={isDownloading}
                                    className="flex-1 h-11 bg-primary hover:bg-primary/90 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-primary/25 transition-all disabled:opacity-60 cursor-pointer"
                                >
                                    {isDownloading ? (
                                        <>
                                            <svg
                                                className="h-4 w-4 animate-spin text-white"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                            >
                                                <circle
                                                    className="opacity-25"
                                                    cx="12"
                                                    cy="12"
                                                    r="10"
                                                    stroke="currentColor"
                                                    strokeWidth="4"
                                                />
                                                <path
                                                    className="opacity-75"
                                                    fill="currentColor"
                                                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                                                />
                                            </svg>
                                            <span>
                                                {downloadState.percent > 0
                                                    ? `Downloading ${downloadState.percent}%...`
                                                    : "Downloading Installer..."}
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <svg
                                                className="h-4 w-4"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                stroke="currentColor"
                                            >
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    strokeWidth={2.5}
                                                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                                                />
                                            </svg>
                                            <span>{downloadButtonLabel}</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={handleOpenInBrowserFallback}
                                className="w-full text-center text-[11px] font-bold text-slate-500 hover:text-primary py-1 transition-colors"
                            >
                                Prefer external browser? Download via Chrome / Edge
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

/**
 * Returns true if `latest` is a strictly newer semantic version than `current`.
 * Strips leading 'v' and compares major.minor.patch numeric components.
 */
function isNewerVersion(latest: string, current: string): boolean {
    if (!latest || !current) return false;
    const parse = (v: string) =>
        v
            .replace(/^v/i, "")
            .split(".")
            .map((n) => parseInt(n, 10) || 0);

    const [la = 0, lb = 0, lc = 0] = parse(latest);
    const [ca = 0, cb = 0, cc = 0] = parse(current);
    if (la !== ca) return la > ca;
    if (lb !== cb) return lb > cb;
    return lc > cc;
}
