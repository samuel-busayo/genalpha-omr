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
import { APP_VERSION, AppPlatform, getAppRuntimeInfo } from "../lib/runtimePlatform";

export const OMR_CHECK_UPDATES_EVENT = "omr:check-for-updates";

export function triggerAppUpdateCheck() {
    if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(OMR_CHECK_UPDATES_EVENT));
    }
}

type UpdateTarget = "android" | "ios" | "windows-exe" | "windows-msi";
export type DownloadStage =
    | "idle"
    | "downloading"
    | "reconnecting"
    | "paused"
    | "verifying"
    | "installing"
    | "ready"
    | "error";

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
    message?: string;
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
            rawStage === "verifying" ||
            rawStage === "installing" ||
            rawStage === "ready" ||
            rawStage === "error"
            ? rawStage
            : "downloading";
    const receivedBytes = Math.max(
        0,
        Number(detail.receivedBytes ?? detail.downloadedBytes) || 0
    );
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
        resumable: Boolean(
            detail.resumable ??
            (receivedBytes > 0 && stage !== "ready" && stage !== "installing" && stage !== "verifying")
        ),
        filePath: detail.filePath || undefined,
        fileName: detail.fileName || undefined,
        url: detail.url || undefined,
        message: detail.message || undefined,
        error: detail.error || undefined,
    };
}

export function UpdateChecker({ isOnline }: UpdateCheckerProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [status, setStatus] = useState<CheckStatus>("idle");
    const [errorMessage, setErrorMessage] = useState<string>("");
    const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);
    const [currentVersion, setCurrentVersion] = useState<string>(APP_VERSION);
    const [downloadState, setDownloadState] = useState<DownloadState>(INITIAL_DOWNLOAD_STATE);
    const [isPillDismissed, setIsPillDismissed] = useState(false);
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
    const currentVersionRef = useRef<string>(currentVersion);
    currentVersionRef.current = currentVersion;
    const latestVersionRef = useRef<string | null>(null);
    latestVersionRef.current = versionInfo?.version || null;

    const isActivelyDownloading =
        downloadState.stage === "downloading" ||
        downloadState.stage === "reconnecting" ||
        downloadState.stage === "verifying" ||
        downloadState.stage === "installing";

    const cleanupStaleNativeUpdates = useCallback(async (installedVer: string) => {
        if (!installedVer) return;
        try {
            if (typeof window !== "undefined" && window.GenAlphaNative?.cleanupStaleUpdates) {
                window.GenAlphaNative.cleanupStaleUpdates(installedVer);
                return;
            }
            if (isTauriEnvironment()) {
                await invoke("cleanup_stale_update_files", { currentVersion: installedVer });
            }
        } catch {
            // Non-fatal in pure browser dev mode
        }
    }, []);

    // Read installed app version, purge any cached installers from this or older versions, and detect OS platform
    useEffect(() => {
        let isMounted = true;
        getAppRuntimeInfo().then((info) => {
            if (!isMounted) return;
            setCurrentVersion(info.version);
            currentVersionRef.current = info.version;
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
            void cleanupStaleNativeUpdates(info.version);
        });
        return () => {
            isMounted = false;
        };
    }, [cleanupStaleNativeUpdates]);

    const performUpdateCheck = useCallback(async () => {
        setIsOpen(true);

        const activeStage = downloadStageRef.current;
        if (!navigator.onLine && !isOnline) {
            if (
                activeStage === "downloading" ||
                activeStage === "reconnecting" ||
                activeStage === "verifying" ||
                activeStage === "installing" ||
                activeStage === "paused" ||
                activeStage === "ready"
            ) {
                return;
            }
            setStatus("error");
            setErrorMessage(
                "You are currently offline. Please connect to the internet to check for GenAlpha OMR updates."
            );
            return;
        }

        if (
            activeStage !== "downloading" &&
            activeStage !== "reconnecting" &&
            activeStage !== "verifying" &&
            activeStage !== "installing"
        ) {
            setStatus("checking");
        }
        setErrorMessage("");

        try {
            const runtime = await getAppRuntimeInfo();
            const current = runtime.version || currentVersion || APP_VERSION;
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
                const sep = url.includes("?") ? "&" : "?";
                const bustedUrl = `${url}${sep}t=${Date.now()}`;
                const res = await tauriFetch(bustedUrl, {
                    method: "GET",
                    connectTimeout: 5000,
                } as any).catch(() =>
                    fetch(bustedUrl, {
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
            latestVersionRef.current = info.version;

            if (isNewerVersion(info.version, current)) {
                setStatus("available");
                console.log(`[OMR] Update available: ${current} -> ${info.version}`);
            } else {
                setStatus("up-to-date");
                setDownloadState(INITIAL_DOWNLOAD_STATE);
                setIsPillDismissed(false);
                void cleanupStaleNativeUpdates(current);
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

    // Subscribe to native download progress from Android ForegroundService & Tauri desktop updater
    useEffect(() => {
        const applyProgress = (detail: any) => {
            const parsed = normalizeProgressPayload(detail);
            if (!parsed) return;
            if (
                !isDownloadStateRelevantForVersion(
                    parsed,
                    currentVersionRef.current,
                    latestVersionRef.current
                )
            ) {
                setDownloadState(INITIAL_DOWNLOAD_STATE);
                return;
            }
            if (parsed.stage === "downloading" || parsed.stage === "installing") {
                setIsPillDismissed(false);
            }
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
                .catch(() => { });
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

    // Sync saved/resumable/active download state only when a newer release actually exists
    const syncNativeDownloadState = useCallback(async () => {
        if (!versionInfo || activeTarget === "ios") return;
        if (!isNewerVersion(versionInfo.version, currentVersion)) {
            setDownloadState(INITIAL_DOWNLOAD_STATE);
            return;
        }
        try {
            if (typeof window !== "undefined" && window.GenAlphaNative?.getUpdateDownloadState) {
                const rawJson = window.GenAlphaNative.getUpdateDownloadState(
                    downloadUrl,
                    suggestedUpdateFilename
                );
                if (rawJson) {
                    const parsed = normalizeProgressPayload(JSON.parse(rawJson));
                    if (
                        parsed &&
                        isDownloadStateRelevantForVersion(parsed, currentVersion, versionInfo.version)
                    ) {
                        setDownloadState(parsed);
                    } else {
                        setDownloadState(INITIAL_DOWNLOAD_STATE);
                    }
                }
                return;
            }

            if (isTauriEnvironment()) {
                const raw = await invoke<any>("get_update_download_state", {
                    url: downloadUrl,
                    filename: suggestedUpdateFilename,
                });
                const parsed = normalizeProgressPayload(raw);
                if (
                    parsed &&
                    isDownloadStateRelevantForVersion(parsed, currentVersion, versionInfo.version)
                ) {
                    setDownloadState(parsed);
                } else {
                    setDownloadState(INITIAL_DOWNLOAD_STATE);
                }
            }
        } catch {
            // Non-fatal in pure browser dev mode
        }
    }, [activeTarget, currentVersion, downloadUrl, suggestedUpdateFilename, versionInfo]);

    useEffect(() => {
        syncNativeDownloadState();
    }, [syncNativeDownloadState, isOpen]);

    // 400ms fallback polling while actively downloading/verifying (myportal pattern) so returning from lock screen never freezes
    useEffect(() => {
        if (!isActivelyDownloading) return;
        const timer = setInterval(() => {
            void syncNativeDownloadState();
        }, 400);
        return () => clearInterval(timer);
    }, [isActivelyDownloading, syncNativeDownloadState]);

    // Re-sync immediately when returning from screen lock or background
    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState === "visible") {
                void syncNativeDownloadState();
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

        if (downloadState.stage === "ready") {
            await handleInstallReadyUpdate();
            return;
        }

        setIsPillDismissed(false);
        setDownloadState((prev) => ({
            ...prev,
            stage: "downloading",
            error: undefined,
            message: isWindowsRuntime
                ? "Connecting to GenAlpha OMR release server..."
                : "Downloading GenAlpha OMR APK...",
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
            await openUrlInAppBrowser(downloadUrl, "GenAlpha OMR Update").catch(() => { });
        }
    };

    const hasAvailableUpdate = Boolean(
        versionInfo && isNewerVersion(versionInfo.version, currentVersion)
    );

    // Floating background download pill when modal is minimized while a real newer download is active/ready/paused
    if (!isOpen) {
        const stateRelevant = isDownloadStateRelevantForVersion(
            downloadState,
            currentVersion,
            versionInfo?.version
        );
        const showFloatingPill =
            stateRelevant &&
            !isPillDismissed &&
            (isActivelyDownloading ||
                (hasAvailableUpdate &&
                    (downloadState.stage === "paused" || downloadState.stage === "ready")));
        if (!showFloatingPill) return null;

        const canDismissPill =
            downloadState.stage === "ready" || downloadState.stage === "paused";
        const pillSpeed = formatDownloadSpeed(downloadState.speedBps);
        return (
            <div className="fixed bottom-20 lg:bottom-4 right-4 z-40 flex items-center gap-1.5 rounded-2xl shadow-xl border border-indigo-200 bg-primary text-white text-xs font-black tracking-tight pr-1.5">
                <button
                    type="button"
                    onClick={() => setIsOpen(true)}
                    className="flex items-center gap-2.5 pl-4 pr-2.5 py-2.5 hover:opacity-95 transition-opacity cursor-pointer"
                >
                    {downloadState.stage === "ready" ? (
                        <>
                            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
                            <span>Update Ready — Tap to Install</span>
                        </>
                    ) : downloadState.stage === "installing" ? (
                        <>
                            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-ping" />
                            <span>Installing &amp; Restarting...</span>
                        </>
                    ) : downloadState.stage === "verifying" ? (
                        <>
                            <span className="h-2.5 w-2.5 rounded-full bg-emerald-300 animate-pulse" />
                            <span>Verifying Package (99%)...</span>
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
                {canDismissPill && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsPillDismissed(true);
                        }}
                        className="h-7 w-7 rounded-xl flex items-center justify-center text-white/75 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                        title="Hide notification"
                        aria-label="Hide update notification"
                    >
                        ×
                    </button>
                )}
            </div>
        );
    }

    const platformChoices: Array<{ id: UpdateTarget; label: string }> = isWindowsRuntime
        ? [
            { id: "windows-exe", label: "Windows (.EXE Setup)" },
            { id: "windows-msi", label: "Windows (.MSI)" },
        ]
        : [
            { id: "android", label: "Android (.APK)" },
            { id: "ios", label: "iOS" },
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
            ? isWindowsRuntime
                ? "Install & Restart Now"
                : "Install Update Now"
            : hasSavedPartial
                ? `Resume Download & Install (${downloadState.percent}%)`
                : activeTarget === "ios"
                    ? "Download iOS Update"
                    : "Download & Install Update";

    const speedLabel = formatDownloadSpeed(downloadState.speedBps);
    const etaLabel = formatDownloadEta(downloadState.etaSeconds);
    const statusHeadline =
        downloadState.message ||
        (downloadState.stage === "paused"
            ? "Download Paused (Progress Saved)"
            : downloadState.stage === "reconnecting"
                ? "Waiting for Network — Auto-Resuming..."
                : downloadState.stage === "verifying"
                    ? "Verifying downloaded installer package..."
                    : downloadState.stage === "installing"
                        ? "Installing update & restarting GenAlpha OMR..."
                        : "Downloading GenAlpha OMR installer...");

    return (
        <div className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
                {/* Crisp myportal-matched Header */}
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white">
                    <div>
                        <h3 className="text-base font-black text-slate-900 tracking-tight">
                            GenAlpha OMR Updates
                        </h3>
                        <p className="text-xs font-medium text-slate-500">
                            Installed v{currentVersion}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setIsOpen(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                        title={
                            isActivelyDownloading
                                ? "Minimize (continues downloading in background)"
                                : "Close"
                        }
                    >
                        {isActivelyDownloading ? "Background" : "Close"}
                    </button>
                </div>

                {/* Body Content */}
                <div className="p-5 space-y-4 text-sm">
                    {status === "checking" && (
                        <div className="py-6 text-center space-y-2">
                            <svg
                                className="h-6 w-6 animate-spin text-blue-600 mx-auto"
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
                            <p className="text-xs font-semibold text-slate-600">
                                Checking GenAlpha OMR release manifest...
                            </p>
                        </div>
                    )}

                    {status === "up-to-date" && (
                        <div className="space-y-4">
                            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-900 text-xs font-semibold leading-relaxed">
                                You are running the latest version of GenAlpha OMR (
                                <strong>v{currentVersion}</strong>).
                            </div>
                            <div className="flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={performUpdateCheck}
                                    className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs"
                                >
                                    Check Again
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsOpen(false)}
                                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    )}

                    {status === "error" && (
                        <div className="space-y-4">
                            <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-rose-800 text-xs font-semibold leading-relaxed">
                                {errorMessage}
                            </div>
                            <div className="flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setIsOpen(false)}
                                    className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-xs"
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    onClick={performUpdateCheck}
                                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"
                                >
                                    Retry Check
                                </button>
                            </div>
                        </div>
                    )}

                    {status === "available" && versionInfo && (
                        <div className="space-y-4">
                            <div className="rounded-xl bg-blue-50 border border-blue-200 p-4">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="font-bold text-blue-950 text-sm">
                                        New Release v{versionInfo.version} Available
                                    </p>
                                    {activeArtifactSizeLabel && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white text-blue-800 border border-blue-200">
                                            {activeArtifactSizeLabel}
                                        </span>
                                    )}
                                </div>
                                {versionInfo.releaseNotes && (
                                    <p className="text-xs text-blue-900/80 mt-1.5 leading-relaxed max-h-24 overflow-y-auto">
                                        {versionInfo.releaseNotes}
                                    </p>
                                )}
                            </div>

                            <div className="flex items-center gap-2 text-xs">
                                <span className="text-slate-500 font-medium shrink-0">
                                    {isWindowsRuntime ? "Installer format:" : "Platform:"}
                                </span>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    {platformChoices.map((p) => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            disabled={isActivelyDownloading}
                                            onClick={() => setSelectedTarget(p.id)}
                                            className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-all disabled:opacity-60 cursor-pointer ${activeTarget === p.id
                                                    ? "bg-slate-900 text-white border-slate-900"
                                                    : "border-slate-300 text-slate-600 hover:text-slate-900 bg-white"
                                                }`}
                                        >
                                            {p.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Active / Verifying / Installing / Paused Progress */}
                            {(downloadState.stage === "downloading" ||
                                downloadState.stage === "reconnecting" ||
                                downloadState.stage === "verifying" ||
                                downloadState.stage === "installing" ||
                                downloadState.stage === "paused") && (
                                    <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
                                        <div className="flex items-center justify-between gap-2 text-xs text-slate-700 font-semibold">
                                            <span className="truncate">{statusHeadline}</span>
                                            <span className="shrink-0 font-bold text-slate-900">
                                                {downloadState.percent}% ({formatBytesMb(downloadState.receivedBytes)})
                                            </span>
                                        </div>
                                        <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                                            <div
                                                className={`h-full transition-all duration-150 ${downloadState.stage === "paused" ||
                                                        downloadState.stage === "reconnecting"
                                                        ? "bg-amber-500"
                                                        : downloadState.stage === "installing" ||
                                                            downloadState.stage === "verifying"
                                                            ? "bg-emerald-600"
                                                            : "bg-blue-600"
                                                    }`}
                                                style={{
                                                    width: `${Math.max(4, downloadState.percent || 6)}%`,
                                                }}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                                            <span>
                                                {downloadState.totalBytes > 0
                                                    ? `${formatBytesMb(downloadState.receivedBytes)} / ${formatBytesMb(downloadState.totalBytes)}`
                                                    : "Resumable multi-stream download"}
                                            </span>
                                            <span>
                                                {[speedLabel, etaLabel].filter(Boolean).join(" • ")}
                                            </span>
                                        </div>
                                        {(downloadState.stage === "downloading" ||
                                            downloadState.stage === "reconnecting") && (
                                                <div className="flex items-center gap-2 pt-0.5">
                                                    <button
                                                        type="button"
                                                        onClick={handlePauseDownload}
                                                        className="flex-1 h-8 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold text-[11px] cursor-pointer"
                                                    >
                                                        Pause
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={handleCancelDownload}
                                                        className="h-8 px-3 rounded-lg bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 font-bold text-[11px] cursor-pointer"
                                                    >
                                                        Cancel
                                                    </button>
                                                </div>
                                            )}
                                    </div>
                                )}

                            {downloadState.stage === "ready" && (
                                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 space-y-1">
                                    <p className="font-bold text-emerald-950">
                                        Update Verified &amp; Ready to Install
                                    </p>
                                    {downloadState.filePath && (
                                        <p className="font-mono text-[10px] break-all text-emerald-800">
                                            Saved to: {downloadState.filePath}
                                        </p>
                                    )}
                                    {downloadState.error && (
                                        <p className="text-[11px] text-amber-800 pt-1">
                                            {downloadState.error}
                                        </p>
                                    )}
                                </div>
                            )}

                            {downloadState.stage === "error" && downloadState.error && (
                                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 space-y-1">
                                    <p>{downloadState.error}</p>
                                    {downloadState.receivedBytes > 0 && (
                                        <p className="text-[11px] font-bold text-rose-900">
                                            {downloadState.percent}% ({formatBytesMb(downloadState.receivedBytes)}) saved — tapping Resume continues from where it stopped.
                                        </p>
                                    )}
                                </div>
                            )}

                            <div className="flex items-center gap-2">
                                {hasSavedPartial && (
                                    <button
                                        type="button"
                                        onClick={handleCancelDownload}
                                        className="py-2.5 px-3 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 font-bold text-xs cursor-pointer"
                                        title="Discard partial download and start fresh"
                                    >
                                        Reset
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={handleStartOrResumeDownload}
                                    disabled={isActivelyDownloading}
                                    className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-55 text-white text-sm font-bold transition-colors cursor-pointer"
                                >
                                    {downloadState.stage === "verifying"
                                        ? "Verifying Package..."
                                        : downloadState.stage === "installing"
                                            ? "Installing & Restarting..."
                                            : isActivelyDownloading
                                                ? "Downloading & Installing..."
                                                : downloadButtonLabel}
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={handleOpenInBrowserFallback}
                                className="w-full text-center text-[11px] font-semibold text-slate-500 hover:text-blue-700 py-0.5 transition-colors cursor-pointer"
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
 * Extracts a `major.minor.patch` semver string from an installer filename
 * such as `omrtech-windows-0.1.7-x64-setup.exe` or `omrtech-android-0.1.7.apk`.
 */
export function extractVersionFromFilename(fileName?: string | null): string | null {
    if (!fileName) return null;
    const match = String(fileName).match(/(?:^|[^0-9])(\d+\.\d+\.\d+)(?:$|[^0-9])/);
    return match?.[1] ?? null;
}

/**
 * Prevents already-installed / older cached installers on disk from triggering
 * a false "Update Ready — Tap to Install" banner when the app is already up to date.
 */
export function isDownloadStateRelevantForVersion(
    state: Pick<DownloadState, "stage" | "fileName">,
    currentVersion: string,
    latestVersion?: string | null
): boolean {
    if (!state || state.stage === "idle") return false;
    const isActivelyRunning =
        state.stage === "downloading" ||
        state.stage === "reconnecting" ||
        state.stage === "verifying" ||
        state.stage === "installing";

    if (latestVersion && !isNewerVersion(latestVersion, currentVersion)) {
        return false;
    }

    const fileVer = extractVersionFromFilename(state.fileName);
    if (fileVer && !isNewerVersion(fileVer, currentVersion) && !isActivelyRunning) {
        return false;
    }
    return true;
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
