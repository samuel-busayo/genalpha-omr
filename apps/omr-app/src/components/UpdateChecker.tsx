import { useState, useEffect, useCallback, useRef } from "react";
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
type DownloadStage = "idle" | "downloading" | "reconnecting" | "paused" | "ready" | "error";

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

interface DownloadState {
    stage: DownloadStage;
    percent: number;
    receivedBytes: number;
    totalBytes: number;
    speedBps: number;
    etaSeconds?: number;
    resumable: boolean;
    filePath?: string;
    fileName?: string;
    url?: string;
    error?: string;
}

const INITIAL_DOWNLOAD_STATE: DownloadState = {
    stage: "idle",
    percent: 0,
    receivedBytes: 0,
    totalBytes: 0,
    speedBps: 0,
    resumable: false,
};

interface UpdateCheckerProps {
    isOnline: boolean;
}

type CheckStatus = "idle" | "checking" | "available" | "up-to-date" | "error";

export function formatDownloadSpeed(bps: number): string {
    if (!Number.isFinite(bps) || bps <= 0) return "";
    if (bps >= 1_048_576) return `${(bps / 1_048_576).toFixed(1)} MB/s`;
    if (bps >= 1_024) return `${Math.round(bps / 1_024)} KB/s`;
    return `${Math.round(bps)} B/s`;
}

export function formatDownloadEta(etaSeconds?: number): string {
    if (!Number.isFinite(etaSeconds) || etaSeconds === undefined || etaSeconds < 0) return "";
    if (etaSeconds < 60) return `~${Math.max(1, Math.round(etaSeconds))}s left`;
    const mins = Math.floor(etaSeconds / 60);
    const secs = Math.round(etaSeconds % 60);
    if (mins < 60) return secs > 0 ? `~${mins}m ${secs}s left` : `~${mins}m left`;
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `~${hrs}h ${remMins}m left`;
}

export function formatBytesMb(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0.0 MB";
    return `${(bytes / 1_048_576).toFixed(1)} MB`;
}

function normalizeProgressPayload(detail: any): DownloadState | null {
    if (!detail || typeof detail !== "object") return null;
    const rawStage = String(detail.stage || "downloading");
    const stage: DownloadStage =
        rawStage === "idle" ||
        rawStage === "downloading" ||
        rawStage === "reconnecting" ||
        rawStage === "paused" ||
        rawStage === "ready" ||
        rawStage === "error"
            ? rawStage
            : "downloading";
    const receivedBytes = Math.max(0, Number(detail.receivedBytes) || 0);
    const totalBytes = Math.max(0, Number(detail.totalBytes) || 0);
    const rawPct = Number(detail.percent);
    const percent = Number.isFinite(rawPct)
        ? Math.max(0, Math.min(100, Math.round(rawPct)))
        : totalBytes > 0
            ? Math.min(100, Math.round((receivedBytes * 100) / totalBytes))
            : 0;
    const rawEta = detail.etaSeconds;
    const etaSeconds =
        rawEta !== undefined && rawEta !== null && Number.isFinite(Number(rawEta)) && Number(rawEta) >= 0
            ? Number(rawEta)
            : undefined;

    return {
        stage,
        percent,
        receivedBytes,
        totalBytes,
        speedBps: Math.max(0, Number(detail.speedBps) || 0),
        etaSeconds,
        resumable: Boolean(detail.resumable ?? (receivedBytes > 0 && stage !== "ready")),
        filePath: detail.filePath || undefined,
        fileName: detail.fileName || undefined,
        url: detail.url || undefined,
        error: detail.error || undefined,
    };
}

export function UpdateChecker({ isOnline }: UpdateCheckerProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [status, setStatus] = useState<CheckStatus>("idle");
    const [errorMessage, setErrorMessage] = useState<string>("");
    const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);
    const [currentVersion, setCurrentVersion] = useState<string>("0.1.5");
    const [downloadState, setDownloadState] = useState<DownloadState>(INITIAL_DOWNLOAD_STATE);
    const [runtimePlatform, setRuntimePlatform] = useState<AppPlatform>(() => {
        if (typeof navigator === "undefined") return "android";
        const ua = navigator.userAgent || "";
        if (/iPad|iPhone|iPod/i.test(ua)) return "ios";
        if (/Android/i.test(ua)) return "android";
        if (/Windows/i.test(ua)) return "windows";
        return "android";
    });
    const [selectedTarget, setSelectedTarget] = useState<UpdateTarget>(() => {
        if (typeof navigator !== "undefined") {
            const ua = navigator.userAgent || "";
            if (/iPad|iPhone|iPod/i.test(ua)) return "ios";
            if (/Windows/i.test(ua) && !/Android/i.test(ua)) return "windows-exe";
        }
        return "android";
    });

    const downloadStageRef = useRef<DownloadStage>("idle");
    downloadStageRef.current = downloadState.stage;

    const isActivelyDownloading =
        downloadState.stage === "downloading" || downloadState.stage === "reconnecting";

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

        // If a download is already active/paused/ready for an update, keep it visible without failing offline
        const activeStage = downloadStageRef.current;
        if (!navigator.onLine && !isOnline) {
            if (activeStage === "downloading" || activeStage === "reconnecting" || activeStage === "paused" || activeStage === "ready") {
                return;
            }
            setStatus("error");
            setErrorMessage(
                "You are currently offline. Please connect to the internet to check for GenAlpha OMR updates."
            );
            return;
        }

        if (activeStage !== "downloading" && activeStage !== "reconnecting") {
            setStatus("checking");
        }
        setErrorMessage("");

        try {
            const runtime = await getAppRuntimeInfo();
            const current = runtime.version || currentVersion || "0.1.5";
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
                if (activeStage === "idle" || activeStage === "error") {
                    setStatus("error");
                    setErrorMessage(
                        "Unable to reach the release server. Please check your network connection and try again."
                    );
                }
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
            if (activeStage === "idle" || activeStage === "error") {
                setStatus("error");
                setErrorMessage(e?.message || "Failed to check for updates.");
            }
        }
    }, [currentVersion, isOnline]);

    // Listen for explicit user-triggered "Check Updates" clicks
    useEffect(() => {
        const handleTrigger = () => {
            const st = downloadStageRef.current;
            if (st === "idle" || st === "error") {
                setDownloadState(INITIAL_DOWNLOAD_STATE);
            }
            performUpdateCheck();
        };
        window.addEventListener(OMR_CHECK_UPDATES_EVENT, handleTrigger);
        return () => {
            window.removeEventListener(OMR_CHECK_UPDATES_EVENT, handleTrigger);
        };
    }, [performUpdateCheck]);

    // Subscribe to native download progress from both Android ForegroundService and Tauri desktop updater
    useEffect(() => {
        const applyProgress = (detail: any) => {
            const parsed = normalizeProgressPayload(detail);
            if (!parsed) return;
            setDownloadState(parsed);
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

    const portalBase = getPortalBaseUrl();
    const isWindowsRuntime = runtimePlatform === "windows";
    const resolveTargetDownloadUrl = useCallback(
        (target: UpdateTarget): string => {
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
        },
        [portalBase, versionInfo]
    );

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

    // Sync saved/resumable/active download state from native disk/service when target changes or app resumes
    const syncNativeDownloadState = useCallback(async () => {
        if (!versionInfo || activeTarget === "ios") return;
        try {
            if (typeof window !== "undefined" && window.GenAlphaNative?.getUpdateDownloadState) {
                const rawJson = window.GenAlphaNative.getUpdateDownloadState(
                    downloadUrl,
                    suggestedUpdateFilename
                );
                if (rawJson) {
                    const parsed = normalizeProgressPayload(JSON.parse(rawJson));
                    if (parsed) setDownloadState(parsed);
                }
                return;
            }

            if (isTauriEnvironment()) {
                const raw = await invoke<any>("get_update_download_state", {
                    url: downloadUrl,
                    filename: suggestedUpdateFilename,
                });
                const parsed = normalizeProgressPayload(raw);
                if (parsed) setDownloadState(parsed);
            }
        } catch {
            // Non-fatal: bridge unavailable in pure web preview
        }
    }, [activeTarget, downloadUrl, suggestedUpdateFilename, versionInfo]);

    useEffect(() => {
        syncNativeDownloadState();
    }, [syncNativeDownloadState, isOpen]);

    // Also re-sync immediately when user returns from screen lock or backgrounded app
    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState === "visible") {
                syncNativeDownloadState();
            }
        };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("focus", onVisible);
        return () => {
            document.removeEventListener("visibilitychange", onVisible);
            window.removeEventListener("focus", onVisible);
        };
    }, [syncNativeDownloadState]);

    const handleStartOrResumeDownload = async () => {
        if (!downloadUrl) return;

        // If already 100% downloaded on disk, launch installer directly without re-downloading!
        if (downloadState.stage === "ready") {
            await handleInstallReadyUpdate();
            return;
        }

        setDownloadState((prev) => ({
            ...prev,
            stage: "downloading",
            error: undefined,
            fileName: suggestedUpdateFilename,
            url: downloadUrl,
        }));

        try {
            if (activeTarget === "ios") {
                await openUrlInExternalBrowser(downloadUrl);
                setDownloadState({
                    ...INITIAL_DOWNLOAD_STATE,
                    stage: "ready",
                    percent: 100,
                });
                return;
            }

            if (typeof window !== "undefined" && window.GenAlphaNative?.downloadAndInstallUpdate) {
                window.GenAlphaNative.downloadAndInstallUpdate(downloadUrl, suggestedUpdateFilename);
                return;
            }

            if (isTauriEnvironment()) {
                await invoke<string>("download_and_install_update", {
                    url: downloadUrl,
                    filename: suggestedUpdateFilename,
                });
                return;
            }

            await openUrlInAppBrowser(downloadUrl, "GenAlpha OMR Update");
            setDownloadState(INITIAL_DOWNLOAD_STATE);
        } catch (openErr: any) {
            console.warn("[OMR] Direct update download failed:", openErr);
            setDownloadState((prev) => ({
                ...prev,
                stage: "error",
                speedBps: 0,
                etaSeconds: undefined,
                resumable: prev.receivedBytes > 0,
                error:
                    openErr?.message ||
                    "Direct installer download interrupted. Tap Resume or use Browser fallback below.",
            }));
        }
    };

    const handlePauseDownload = async () => {
        try {
            if (typeof window !== "undefined" && window.GenAlphaNative?.pauseUpdateDownload) {
                window.GenAlphaNative.pauseUpdateDownload();
                return;
            }
            if (isTauriEnvironment()) {
                await invoke("pause_update_download");
            }
        } catch (err) {
            console.warn("[OMR] Pause download failed:", err);
        }
    };

    const handleCancelDownload = async () => {
        try {
            if (typeof window !== "undefined" && window.GenAlphaNative?.cancelUpdateDownload) {
                window.GenAlphaNative.cancelUpdateDownload(downloadUrl, suggestedUpdateFilename);
                setDownloadState(INITIAL_DOWNLOAD_STATE);
                return;
            }
            if (isTauriEnvironment()) {
                await invoke("cancel_update_download", { filename: suggestedUpdateFilename });
                setDownloadState(INITIAL_DOWNLOAD_STATE);
            }
        } catch (err) {
            console.warn("[OMR] Cancel download failed:", err);
        }
    };

    const handleInstallReadyUpdate = async () => {
        const targetName = downloadState.fileName || suggestedUpdateFilename;
        try {
            if (typeof window !== "undefined" && window.GenAlphaNative?.installDownloadedUpdate) {
                const ok = window.GenAlphaNative.installDownloadedUpdate(targetName);
                if (!ok) {
                    setDownloadState((prev) => ({
                        ...prev,
                        error: `Saved in Downloads/GenAlphaOMR/${targetName}. Tap it in Files if Android blocked the prompt.`,
                    }));
                }
                return;
            }
            if (isTauriEnvironment()) {
                const ok = await invoke<boolean>("install_downloaded_update", {
                    filename: targetName,
                });
                if (!ok) {
                    // File was moved/deleted externally — re-download cleanly
                    setDownloadState(INITIAL_DOWNLOAD_STATE);
                    await invoke<string>("download_and_install_update", {
                        url: downloadUrl,
                        filename: targetName,
                    });
                }
            }
        } catch (err: any) {
            setDownloadState((prev) => ({
                ...prev,
                error: err?.message || "Could not launch installer automatically.",
            }));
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

    // Floating background download pill when modal is minimized while a download is active/ready/paused
    if (!isOpen) {
        const showFloatingPill =
            downloadState.stage === "downloading" ||
            downloadState.stage === "reconnecting" ||
            downloadState.stage === "paused" ||
            downloadState.stage === "ready";
        if (!showFloatingPill) return null;

        const pillSpeed = formatDownloadSpeed(downloadState.speedBps);
        return (
            <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="fixed bottom-4 right-4 z-[9990] flex items-center gap-2.5 px-4 py-2.5 rounded-2xl shadow-xl border border-indigo-200 bg-primary text-white text-xs font-black tracking-tight hover:bg-primary/95 transition-all cursor-pointer"
            >
                {downloadState.stage === "ready" ? (
                    <>
                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
                        <span>Update Ready — Tap to Install</span>
                    </>
                ) : downloadState.stage === "paused" ? (
                    <>
                        <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                        <span>Update Paused ({downloadState.percent}%) — Resume</span>
                    </>
                ) : downloadState.stage === "reconnecting" ? (
                    <>
                        <span className="h-2.5 w-2.5 rounded-full bg-amber-300 animate-ping" />
                        <span>Waiting for Network ({downloadState.percent}% saved)</span>
                    </>
                ) : (
                    <>
                        <svg className="h-3.5 w-3.5 animate-spin text-emerald-300" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        <span>
                            Updating {downloadState.percent}%
                            {pillSpeed ? ` • ${pillSpeed}` : ""}
                        </span>
                    </>
                )}
            </button>
        );
    }

    const platformChoices: Array<{ id: UpdateTarget; label: string }> = isWindowsRuntime
        ? [
            { id: "windows-exe", label: "Windows (.EXE Setup)" },
            { id: "windows-msi", label: "Windows (.MSI Installer)" },
        ]
        : [
            { id: "android", label: "Android (.APK)" },
            { id: "ios", label: "iOS (iPhone / iPad)" },
        ];

    const hasSavedPartial =
        downloadState.resumable &&
        downloadState.receivedBytes > 0 &&
        (downloadState.stage === "paused" || downloadState.stage === "error");

    const activeArtifactSizeLabel = versionInfo?.artifacts?.find(
        (a) => a.target === activeTarget
    )?.sizeLabel;

    const downloadButtonLabel =
        downloadState.stage === "ready"
            ? "Install Update Now"
            : hasSavedPartial
                ? `Resume Download (${downloadState.percent}%)`
                : activeTarget === "windows-exe"
                    ? "Download Windows .EXE"
                    : activeTarget === "windows-msi"
                        ? "Download Windows .MSI"
                        : activeTarget === "ios"
                            ? "Download iOS Update"
                            : "Download Android APK";

    const speedLabel = formatDownloadSpeed(downloadState.speedBps);
    const etaLabel = formatDownloadEta(downloadState.etaSeconds);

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
                        onClick={() => setIsOpen(false)}
                        className="h-8 w-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white transition-colors"
                        title={isActivelyDownloading ? "Minimize (continues downloading in background)" : "Close"}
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
                                        New Version Ready{activeArtifactSizeLabel ? ` • ${activeArtifactSizeLabel}` : ""}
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
                                            disabled={isActivelyDownloading}
                                            onClick={() => setSelectedTarget(p.id)}
                                            className={`flex-1 h-8 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all disabled:opacity-60 ${activeTarget === p.id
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
                                    <p className="text-xs text-slate-700 font-medium leading-relaxed bg-slate-50 p-3 rounded-2xl border border-slate-200 max-h-24 overflow-y-auto">
                                        {versionInfo.releaseNotes}
                                    </p>
                                </div>
                            )}

                            {/* Active / Reconnecting / Paused Progress Card */}
                            {(downloadState.stage === "downloading" ||
                                downloadState.stage === "reconnecting" ||
                                downloadState.stage === "paused") && (
                                <div
                                    className={`p-3.5 rounded-2xl border space-y-2.5 ${
                                        downloadState.stage === "paused"
                                            ? "bg-amber-50 border-amber-200"
                                            : downloadState.stage === "reconnecting"
                                                ? "bg-amber-50/80 border-amber-200"
                                                : "bg-indigo-50 border-indigo-200"
                                    }`}
                                >
                                    <div className="flex items-center justify-between text-[11px] font-black">
                                        <span
                                            className={
                                                downloadState.stage === "downloading"
                                                    ? "text-indigo-950"
                                                    : "text-amber-950"
                                            }
                                        >
                                            {downloadState.stage === "paused"
                                                ? "Download Paused (Progress Saved)"
                                                : downloadState.stage === "reconnecting"
                                                    ? "Waiting for Network — Auto-Resuming..."
                                                    : "Fast Multi-Stream Download..."}
                                        </span>
                                        <span
                                            className={
                                                downloadState.stage === "downloading"
                                                    ? "text-indigo-800"
                                                    : "text-amber-800"
                                            }
                                        >
                                            {downloadState.percent > 0
                                                ? `${downloadState.percent}%`
                                                : downloadState.receivedBytes > 0
                                                    ? formatBytesMb(downloadState.receivedBytes)
                                                    : "Connecting..."}
                                        </span>
                                    </div>

                                    <div className="h-2 w-full rounded-full bg-white/80 overflow-hidden border border-black/5">
                                        <div
                                            className={`h-full transition-all duration-200 ${
                                                downloadState.stage === "downloading"
                                                    ? "bg-indigo-600"
                                                    : "bg-amber-500"
                                            }`}
                                            style={{
                                                width: `${Math.max(4, downloadState.percent || 8)}%`,
                                            }}
                                        />
                                    </div>

                                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-700">
                                        <span>
                                            {downloadState.totalBytes > 0
                                                ? `${formatBytesMb(downloadState.receivedBytes)} / ${formatBytesMb(downloadState.totalBytes)}`
                                                : downloadState.receivedBytes > 0
                                                    ? `${formatBytesMb(downloadState.receivedBytes)} saved`
                                                    : "Preparing parallel streams..."}
                                        </span>
                                        <span>
                                            {[speedLabel, etaLabel].filter(Boolean).join(" • ")}
                                        </span>
                                    </div>

                                    <p className="text-[10px] font-medium text-slate-600 leading-snug">
                                        Continues safely if you minimize the app or lock your screen, and resumes automatically if your network drops.
                                    </p>

                                    {isActivelyDownloading && (
                                        <div className="flex items-center gap-2 pt-0.5">
                                            <button
                                                type="button"
                                                onClick={handlePauseDownload}
                                                className="flex-1 h-8 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 font-bold text-[11px] uppercase tracking-wider transition-colors cursor-pointer"
                                            >
                                                Pause
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleCancelDownload}
                                                className="h-8 px-3 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 font-bold text-[11px] uppercase tracking-wider transition-colors cursor-pointer"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {downloadState.stage === "ready" && (
                                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-900 space-y-1">
                                    <p className="font-black text-emerald-950">
                                        Update Downloaded &amp; Ready to Install
                                    </p>
                                    {downloadState.filePath && (
                                        <p className="font-mono text-[10px] break-all text-emerald-800">
                                            Saved to: {downloadState.filePath}
                                        </p>
                                    )}
                                    {downloadState.error && (
                                        <p className="text-[10px] text-amber-800 pt-1">
                                            {downloadState.error}
                                        </p>
                                    )}
                                </div>
                            )}

                            {downloadState.stage === "error" && downloadState.error && (
                                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 space-y-1">
                                    <p>{downloadState.error}</p>
                                    {downloadState.receivedBytes > 0 && (
                                        <p className="text-[11px] font-bold text-rose-900">
                                            {downloadState.percent}% ({formatBytesMb(downloadState.receivedBytes)}
                                            {downloadState.totalBytes > 0
                                                ? ` / ${formatBytesMb(downloadState.totalBytes)}`
                                                : ""}
                                            ) saved — tapping Resume picks up where it stopped.
                                        </p>
                                    )}
                                </div>
                            )}

                            <div className="flex items-center gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setIsOpen(false)}
                                    className="h-11 px-3.5 rounded-2xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
                                >
                                    {isActivelyDownloading ? "Background" : "Later"}
                                </button>

                                {hasSavedPartial && (
                                    <button
                                        type="button"
                                        onClick={handleCancelDownload}
                                        className="h-11 px-3 rounded-2xl border border-rose-200 text-rose-700 hover:bg-rose-50 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
                                        title="Discard partial download and start fresh"
                                    >
                                        Reset
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={handleStartOrResumeDownload}
                                    disabled={isActivelyDownloading}
                                    className="flex-1 h-11 bg-primary hover:bg-primary/90 text-white rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-primary/25 transition-all disabled:opacity-60 cursor-pointer"
                                >
                                    {isActivelyDownloading ? (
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
                                                {downloadState.stage === "reconnecting"
                                                    ? `Reconnecting (${downloadState.percent}%)...`
                                                    : downloadState.percent > 0
                                                        ? `Downloading ${downloadState.percent}%...`
                                                        : "Starting..."}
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
export function isNewerVersion(latest: string, current: string): boolean {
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
