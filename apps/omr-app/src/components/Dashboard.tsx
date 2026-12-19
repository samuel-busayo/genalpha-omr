import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    AlertTriangle,
    Bell,
    Building2,
    Camera,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Clock,
    CloudUpload,
    Download,
    FileCheck2,
    History,
    ImagePlus,
    LogOut,
    Menu,
    Monitor,
    Moon,
    PackageCheck,
    QrCode,
    RefreshCw,
    RotateCcw,
    ScanLine,
    Search,
    Settings,
    ShieldCheck,
    SlidersHorizontal,
    Sun,
    Trash2,
    Upload,
    Wifi,
    WifiOff,
    X,
} from "lucide-react";
import { Examiner } from "../lib/auth";
import { generateOmrSheetPdfBlob } from "../lib/omrPdfExport";
import { InAppDocumentViewer, type InAppPdfPreviewPayload } from "./InAppDocumentViewer";
import { APP_VERSION, getAppRuntimeInfo } from "../lib/runtimePlatform";
import { filterImageFileList, filterImageFilesFromDrop } from "../lib/cameraDevices";
import {
    getThemeMode,
    isDarkThemeActive,
    setThemeMode,
    subscribeResolvedTheme,
    type ThemeMode,
} from "../lib/theme";
import {
    CloudHistoryPackageSummary,
    ExaminerPortalSummary,
    LocalGradedSheetRecord,
    RejectedCloudScriptRecord,
    completeExamGradingOnServer,
    deleteLocalGradedSheet,
    getCachedExaminerBundleState,
    getCachedOmrExams,
    getLocalGradedSheets,
    getLocalRejectedScripts,
    pushPendingOmrResults,
    recordOfflineGradedSheet,
    syncExaminerCloudBundle,
    syncOmrPackages,
} from "../lib/omrSync";
import { OmrExamPackage, gradeCandidateOmrSheet } from "../lib/omr/ScoringEngine";
import type { ExpectedExamHint, ProcessedOmrSheetResult } from "../lib/omr/OmrVisionPipeline";
import {
    ExamLifecycleState,
    SaveSheetParams,
    computeExamLifecycleState,
} from "../lib/omr/galleryBatch";
import { QuestionAnalysisGrid } from "./QuestionAnalysisGrid";
import { ScannerCamera } from "./ScannerCamera";
import { ScanReviewModal } from "./ScanReviewModal";
import { GalleryBatchScanner } from "./GalleryBatchScanner";
import { triggerAppUpdateCheck } from "./UpdateChecker";
import { DevServerConfig } from "./DevServerConfig";
import { IS_DEV_BUILD, resolvePortalAssetUrl } from "../lib/config";
import { getMenuThemePalette } from "../lib/themeColors";

interface DashboardProps {
    examiner: Examiner;
    schoolLogoUrl?: string;
    autoSyncOnMount?: boolean;
    onSignOut: () => void;
}

type BottomTab = "exams" | "scan" | "queue" | "profile";
type ExamScopeFilter = "ALL" | "ASSIGNED_TO_YOU" | "OPEN_CAMPUS" | "COMPLETED";
type QueueFilter = "PENDING" | "SYNCED" | "REJECTED" | "CLOUD";

function playRejectionChime() {
    try {
        const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const freqs = [660, 880];
        freqs.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "triangle";
            osc.frequency.setValueAtTime(freq, now + idx * 0.14);
            gain.gain.setValueAtTime(0.08, now + idx * 0.14);
            gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.18);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + idx * 0.14);
            osc.stop(now + idx * 0.14 + 0.2);
        });
    } catch {
        // Ignore audio playback errors in headless/restricted WebViews
    }
}

export function Dashboard({
    examiner,
    schoolLogoUrl,
    autoSyncOnMount = true,
    onSignOut,
}: DashboardProps) {
    const [activeTab, setActiveTab] = useState<BottomTab>("exams");
    const [exams, setExams] = useState<OmrExamPackage[]>([]);
    const [sheets, setSheets] = useState<LocalGradedSheetRecord[]>([]);
    const [rejectedSheets, setRejectedSheets] = useState<RejectedCloudScriptRecord[]>([]);
    const [rejectedAlertCount, setRejectedAlertCount] = useState(0);
    const [cloudHistory, setCloudHistory] = useState<CloudHistoryPackageSummary[]>([]);
    const [selectedExam, setSelectedExam] = useState<OmrExamPackage | null>(null);
    const prevRejectedIdsRef = useRef<Set<string>>(new Set());

    const [scopeFilter, setScopeFilter] = useState<ExamScopeFilter>("ALL");
    const [searchQuery, setSearchQuery] = useState("");
    const [queueFilter, setQueueFilter] = useState<QueueFilter>("PENDING");

    const [isOnline, setIsOnline] = useState<boolean>(
        typeof navigator !== "undefined" ? navigator.onLine : true
    );
    const [isSyncing, setIsSyncing] = useState(false);
    const isSyncingRef = useRef(false);
    const [bannerMsg, setBannerMsg] = useState<{
        text: string;
        tone: "info" | "success" | "warn" | "error";
    } | null>(null);
    const [runtimeVersion, setRuntimeVersion] = useState(APP_VERSION);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [portalSummary, setPortalSummary] = useState<ExaminerPortalSummary | null>(null);
    const [pdfPreview, setPdfPreview] = useState<InAppPdfPreviewPayload | null>(null);
    const [runtimePlatform, setRuntimePlatform] = useState<string>(() =>
        typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent)
            ? "windows"
            : "android"
    );
    const [isDesktopRuntime, setIsDesktopRuntime] = useState<boolean>(() =>
        typeof navigator !== "undefined" &&
        /Windows|Macintosh|Linux/i.test(navigator.userAgent) &&
        !/Android/i.test(navigator.userAgent)
    );
    const [isWideDesktop, setIsWideDesktop] = useState<boolean>(() =>
        typeof window !== "undefined" ? window.innerWidth >= 1024 : false
    );
    const [isDropOverUpload, setIsDropOverUpload] = useState(false);
    const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getThemeMode());
    const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() => isDarkThemeActive());
    const hasAutoSyncedRef = useRef(false);

    useEffect(() => {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
        const mq = window.matchMedia("(min-width: 1024px)");
        const update = () => setIsWideDesktop(mq.matches);
        update();
        mq.addEventListener("change", update);
        return () => mq.removeEventListener("change", update);
    }, []);

    useEffect(() => {
        return subscribeResolvedTheme((dark) => {
            setIsDarkTheme(dark);
            setThemeModeState(getThemeMode());
        });
    }, []);

    const handleSelectTheme = (mode: ThemeMode) => {
        setThemeMode(mode);
        setThemeModeState(mode);
    };

    const cycleTheme = () => {
        const order: ThemeMode[] = ["light", "dark", "system"];
        const next = order[(order.indexOf(themeMode) + 1) % order.length];
        handleSelectTheme(next);
    };

    // Camera + Scan Review State
    const [showCamera, setShowCamera] = useState(false);
    const [galleryFiles, setGalleryFiles] = useState<File[] | null>(null);
    const [pendingReviewScan, setPendingReviewScan] =
        useState<ProcessedOmrSheetResult | null>(null);
    const [lastGradedSheet, setLastGradedSheet] =
        useState<LocalGradedSheetRecord | null>(null);
    const [expandedSheetId, setExpandedSheetId] = useState<string | null>(null);
    const [expandedRejectedId, setExpandedRejectedId] = useState<string | null>(null);

    // Manual Entry / Fallback State
    const [showManualFallback, setShowManualFallback] = useState(false);
    const barcodeInputRef = useRef<HTMLInputElement | null>(null);
    const [selectedStudentId, setSelectedStudentId] = useState("");
    const [studentIdentifier, setStudentIdentifier] = useState("");
    const [studentName, setStudentName] = useState("");
    const [sheetBarcodeInput, setSheetBarcodeInput] = useState("");
    const [verifiedBarcode, setVerifiedBarcode] = useState("");
    const [barcodeError, setBarcodeError] = useState<string | null>(null);
    const [bubbleAnswers, setBubbleAnswers] = useState<Record<string, string[]>>({});

    const loadVault = useCallback(async () => {
        const [cachedExams, localSheets, localRejected] = await Promise.all([
            getCachedOmrExams(examiner.schoolId),
            getLocalGradedSheets(examiner.schoolId),
            getLocalRejectedScripts(examiner.schoolId),
        ]);
        const cachedBundle = getCachedExaminerBundleState(examiner.schoolId);
        setExams(cachedExams);
        setSheets(localSheets);
        setRejectedSheets(
            cachedBundle?.rejectedItems.length ? cachedBundle.rejectedItems : localRejected
        );
        if (cachedBundle) {
            setCloudHistory(cachedBundle.packages);
            setPortalSummary(cachedBundle.portalSummary);
        }
        prevRejectedIdsRef.current = new Set(localRejected.map((r) => r.id));
    }, [examiner.schoolId]);

    useEffect(() => {
        loadVault();
    }, [loadVault]);

    useEffect(() => {
        let mounted = true;
        getAppRuntimeInfo().then((info) => {
            if (!mounted) return;
            setRuntimeVersion(info.version);
            setRuntimePlatform(info.platform);
            setIsDesktopRuntime(info.isDesktop);
        });
        return () => {
            mounted = false;
        };
    }, []);

    const handleSyncCloud = useCallback(async () => {
        if (isSyncingRef.current) return;
        isSyncingRef.current = true;
        setIsSyncing(true);
        setBannerMsg({
            text: "Updating exams and uploading saved scores...",
            tone: "info",
        });

        try {
            const pushRes = await pushPendingOmrResults(examiner.schoolId, examiner.userId);
            if (pushRes.requiresReauth) {
                setBannerMsg({
                    text: pushRes.errorMessage || "Your session has expired. Please sign out and sign in again.",
                    tone: "error",
                });
            }

            // Single consolidated round-trip: delta exam packages + cloud history + rejected items + summary
            const bundle = await syncExaminerCloudBundle(examiner.schoolId, examiner.userId);
            const freshExams = bundle.exams;
            setExams(freshExams);
            setSelectedExam((prev) =>
                prev ? freshExams.find((e) => e.id === prev.id) || null : null
            );
            const updatedSheets = await getLocalGradedSheets(examiner.schoolId);
            setSheets(updatedSheets);
            setCloudHistory(bundle.packages);
            setRejectedSheets(bundle.rejectedItems);
            setPortalSummary(bundle.portalSummary);

            const newlyRejected = bundle.rejectedItems.filter(
                (r) => !prevRejectedIdsRef.current.has(r.id)
            ).length;
            prevRejectedIdsRef.current = new Set(bundle.rejectedItems.map((r) => r.id));
            if (newlyRejected > 0) {
                setRejectedAlertCount(newlyRejected);
                playRejectionChime();
            }

            if (!pushRes.requiresReauth) {
                const parts: string[] = [`${freshExams.length} exam(s) ready`];
                if (pushRes.syncedCount > 0) parts.push(`${pushRes.syncedCount} sheet(s) uploaded`);
                if (pushRes.conflictsCount > 0) parts.push(`${pushRes.conflictsCount} duplicate warning(s)`);
                if (bundle.rejectedItems.length > 0) {
                    parts.push(
                        `${bundle.rejectedItems.length} sheet(s) need re-scanning`
                    );
                }
                if (pushRes.failedCount > 0) {
                    parts.push(
                        `${pushRes.failedCount} failed (${pushRes.errorMessage || "try again later"})`
                    );
                }
                setBannerMsg({
                    text: `Updated: ${parts.join(" • ")}`,
                    tone:
                        pushRes.failedCount > 0
                            ? "error"
                            : pushRes.conflictsCount > 0 || bundle.rejectedItems.length > 0
                                ? "warn"
                                : "success",
                });
            }
        } catch (err: any) {
            const msg = String(err?.message || "");
            if (msg.startsWith("AUTH_")) {
                setBannerMsg({
                    text: msg.replace(/^AUTH_[A-Z]+:\s*/, ""),
                    tone: "error",
                });
            } else if (msg.startsWith("SYNC_PACKAGE_INVALID:")) {
                setBannerMsg({
                    text: msg.replace(/^SYNC_PACKAGE_INVALID:\s*/, ""),
                    tone: "warn",
                });
            } else if (typeof navigator !== "undefined" && !navigator.onLine) {
                setIsOnline(false);
                setBannerMsg({
                    text: "You are offline — using exams saved on this device.",
                    tone: "warn",
                });
            } else if (
                /network|failed to fetch|timeout|timed out|connection|econnrefused|enotfound/i.test(
                    msg
                )
            ) {
                setBannerMsg({
                    text: "Could not reach the server. Using saved exams — tap Sync to try again.",
                    tone: "warn",
                });
            } else {
                setBannerMsg({
                    text: `Sync issue: ${msg || "Could not load exams right now."}`,
                    tone: "error",
                });
            }
        } finally {
            isSyncingRef.current = false;
            setIsSyncing(false);
        }
    }, [examiner.schoolId, examiner.userId]);

    // Auto-sync published packages on mount when resuming an existing session online
    useEffect(() => {
        if (!autoSyncOnMount || hasAutoSyncedRef.current) return;
        hasAutoSyncedRef.current = true;
        if (typeof navigator === "undefined" || navigator.onLine) {
            handleSyncCloud();
        }
    }, [autoSyncOnMount, handleSyncCloud]);

    // Network listener + automatic queue upload when back online
    useEffect(() => {
        const onOnline = () => {
            setIsOnline(true);
            handleSyncCloud();
        };
        const onOffline = () => setIsOnline(false);
        window.addEventListener("online", onOnline);
        window.addEventListener("offline", onOffline);
        return () => {
            window.removeEventListener("online", onOnline);
            window.removeEventListener("offline", onOffline);
        };
    }, [handleSyncCloud]);

    const pendingSheets = useMemo(() => sheets.filter((s) => !s.synced), [sheets]);
    const syncedSheets = useMemo(() => sheets.filter((s) => s.synced), [sheets]);

    const examLifecycleByExam = useMemo(() => {
        const map = new Map<string, ExamLifecycleState>();
        for (const exam of exams) {
            map.set(exam.id, computeExamLifecycleState(exam, sheets, rejectedSheets));
        }
        return map;
    }, [exams, sheets, rejectedSheets]);

    const scanProgressByExam = useMemo(() => {
        const map = new Map<string, { scanned: number; total: number; complete: boolean }>();
        for (const [id, st] of examLifecycleByExam.entries()) {
            map.set(id, { scanned: st.scanned, total: st.total, complete: st.complete });
        }
        return map;
    }, [examLifecycleByExam]);

    const examScopeCounts = useMemo(() => {
        let allActive = 0;
        let assignedActive = 0;
        let openActive = 0;
        let completed = 0;
        for (const exam of exams) {
            const closed = Boolean(examLifecycleByExam.get(exam.id)?.closed);
            if (closed) {
                completed += 1;
            } else {
                allActive += 1;
                if (exam.isAssignedToMe) assignedActive += 1;
                if (exam.assignmentScope === "OPEN_CAMPUS") openActive += 1;
            }
        }
        return {
            ALL: allActive,
            ASSIGNED_TO_YOU: assignedActive,
            OPEN_CAMPUS: openActive,
            COMPLETED: completed,
        };
    }, [exams, examLifecycleByExam]);

    const filteredExams = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return exams.filter((e) => {
            const closed = Boolean(examLifecycleByExam.get(e.id)?.closed);
            if (scopeFilter === "COMPLETED") {
                if (!closed) return false;
            } else {
                if (closed) return false;
                if (scopeFilter === "ASSIGNED_TO_YOU" && !e.isAssignedToMe) return false;
                if (scopeFilter === "OPEN_CAMPUS" && e.assignmentScope !== "OPEN_CAMPUS") {
                    return false;
                }
            }
            if (!q) return true;
            return (
                e.title.toLowerCase().includes(q) ||
                e.examCode.toLowerCase().includes(q) ||
                e.subjectName.toLowerCase().includes(q) ||
                e.className.toLowerCase().includes(q)
            );
        });
    }, [exams, scopeFilter, searchQuery, examLifecycleByExam]);

    const activeSelectableExams = useMemo(
        () => exams.filter((e) => !examLifecycleByExam.get(e.id)?.closed),
        [exams, examLifecycleByExam]
    );

    const openExamForScanning = (exam: OmrExamPackage) => {
        const lifecycle = examLifecycleByExam.get(exam.id);
        if (lifecycle?.closed) {
            setBannerMsg({
                text: `Grading for ${exam.examCode} is already completed and submitted. It is locked unless an admin rejects a script for re-scanning.`,
                tone: "warn",
            });
            return;
        }
        setSelectedExam(exam);
        setActiveTab("scan");
        setSheetBarcodeInput("");
        setVerifiedBarcode("");
        setBarcodeError(null);
        setSelectedStudentId("");
        setStudentIdentifier("");
        setStudentName("");
        setBubbleAnswers({});
    };

    const handleFinishExamGrading = async (exam: OmrExamPackage) => {
        if (isSyncingRef.current) return;
        const lifecycle = examLifecycleByExam.get(exam.id);
        if (lifecycle && lifecycle.rejectedRemaining > 0) {
            setBannerMsg({
                text: `Re-scan and upload all ${lifecycle.rejectedRemaining} admin-rejected script(s) before finishing grading.`,
                tone: "warn",
            });
            return;
        }
        if (!isOnline) {
            setBannerMsg({
                text: "Connect to the internet to finalize and submit exam grading.",
                tone: "warn",
            });
            return;
        }

        isSyncingRef.current = true;
        setIsSyncing(true);
        try {
            if ((lifecycle?.pendingUploadCount || 0) > 0) {
                const pushRes = await pushPendingOmrResults(examiner.schoolId, examiner.userId);
                if (pushRes.failedCount > 0) {
                    setBannerMsg({
                        text:
                            pushRes.errorMessage ||
                            "Upload pending scripts before finishing exam grading.",
                        tone: "error",
                    });
                    return;
                }
            }

            const res = await completeExamGradingOnServer(examiner.schoolId, exam.id);
            if (!res.ok) {
                setBannerMsg({
                    text: res.error || "Could not finalize exam grading.",
                    tone: "error",
                });
                return;
            }

            const [bundle, updatedSheets] = await Promise.all([
                syncExaminerCloudBundle(examiner.schoolId, examiner.userId),
                getLocalGradedSheets(examiner.schoolId),
            ]);
            setExams(bundle.exams);
            setSheets(updatedSheets);
            setCloudHistory(bundle.packages);
            setRejectedSheets(bundle.rejectedItems);
            setPortalSummary(bundle.portalSummary);
            prevRejectedIdsRef.current = new Set(bundle.rejectedItems.map((r) => r.id));

            setSelectedExam(null);
            setActiveTab("exams");
            setScopeFilter("COMPLETED");
            setBannerMsg({
                text: `${exam.examCode} finalized and moved to Completed Exam Grading. Regrading is locked unless an admin rejects a script.`,
                tone: "success",
            });
        } finally {
            isSyncingRef.current = false;
            setIsSyncing(false);
        }
    };

    const openRejectedQueue = () => {
        setActiveTab("queue");
        setQueueFilter("REJECTED");
        setRejectedAlertCount(0);
    };

    const handleRegradeRejectedScript = (item: RejectedCloudScriptRecord) => {
        const exam =
            exams.find((e) => e.id === item.examId) ||
            exams.find((e) => e.examCode.toUpperCase() === item.examCode.toUpperCase());
        if (!exam) {
            setBannerMsg({
                text: `Sync exam ${item.examCode} first before re-grading ${item.studentName}.`,
                tone: "warn",
            });
            return;
        }
        openExamForScanning(exam);
        setSelectedStudentId(item.studentId || "");
        setStudentIdentifier(item.studentIdentifier);
        setStudentName(item.studentName);
        if (item.sheetBarcode) {
            setSheetBarcodeInput(item.sheetBarcode);
            setVerifiedBarcode(item.sheetBarcode);
        }
        setRejectedAlertCount(0);
        if (!isWideDesktop) {
            setShowCamera(true);
        }
        setBannerMsg({
            text: `Re-grading rejected script for ${item.studentName} (${item.studentIdentifier}). Align paper & proceed when ready.`,
            tone: "info",
        });
    };

    const handleSelectedImageFiles = (fileList: FileList | null) => {
        const { files, rejectedNonImageCount } = filterImageFileList(fileList);
        if (files.length === 0) {
            if ((fileList?.length || 0) > 0) {
                setBannerMsg({
                    text: "Please choose image files (PNG, JPG, WEBP, BMP) only — folders are not accepted.",
                    tone: "warn",
                });
            }
            return;
        }
        if (rejectedNonImageCount > 0) {
            setBannerMsg({
                text: `${rejectedNonImageCount} unsupported file(s) skipped. Grading ${files.length} image(s).`,
                tone: "info",
            });
        }
        setGalleryFiles(files);
    };

    const handleDroppedImageFiles = (dataTransfer: DataTransfer | null) => {
        const { files, rejectedFolderCount, rejectedNonImageCount } =
            filterImageFilesFromDrop(dataTransfer);
        if (rejectedFolderCount > 0) {
            setBannerMsg({
                text: "Folders are not accepted. Please select or drop one or more OMR sheet image files instead.",
                tone: "warn",
            });
            return;
        }
        if (files.length === 0) {
            if (rejectedNonImageCount > 0) {
                setBannerMsg({
                    text: "Unsupported files dropped. Choose one or more OMR sheet image files (PNG, JPG, WEBP, BMP).",
                    tone: "warn",
                });
            }
            return;
        }
        if (rejectedNonImageCount > 0) {
            setBannerMsg({
                text: `${rejectedNonImageCount} non-image file(s) skipped. Grading ${files.length} image(s).`,
                tone: "info",
            });
        }
        setGalleryFiles(files);
    };

    const saveSheetRecord = async (
        params: SaveSheetParams,
        scan: ProcessedOmrSheetResult | null,
        pushNow: boolean
    ) => {
        if (!selectedExam) return;
        const lifecycle = examLifecycleByExam.get(selectedExam.id);
        if (lifecycle?.closed) {
            setBannerMsg({
                text: `Grading for ${selectedExam.examCode} is completed and closed. Regrading is only allowed if an admin rejects a script.`,
                tone: "warn",
            });
            setPendingReviewScan(null);
            return;
        }

        const scored = gradeCandidateOmrSheet(params.answers, selectedExam);
        const newSheet: LocalGradedSheetRecord = {
            id: `sheet_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            examId: selectedExam.id,
            examCode: selectedExam.examCode,
            examTitle: selectedExam.title,
            studentId: params.studentId,
            studentIdentifier: params.studentIdentifier,
            studentName: params.studentName,
            ...(params.sheetBarcode ? { sheetBarcode: params.sheetBarcode } : {}),
            answers: scored.answers,
            extractedAnswers: scan?.answers || scored.answers,
            rawScore: scored.rawScore,
            totalMarks: scored.totalMarks,
            maxScore: scored.maxScore,
            percentage: scored.percentage,
            grade: scored.grade,
            correctCount: scored.correctCount,
            wrongCount: scored.wrongCount,
            blankCount: scored.blankCount,
            invalidCount: scored.invalidCount,
            confidence: params.averageConfidence,
            averageConfidence: params.averageConfidence,
            flaggedForReview:
                scored.flaggedForReview || params.flaggedQuestions.length > 0,
            flaggedQuestions: params.flaggedQuestions,
            isManualOverride: params.isManualOverride,
            scanMetadata: scan
                ? {
                    scannedExamCode:
                        scan.qrPayload?.examCode || selectedExam.examCode,
                    perspectiveScore: scan.perspectiveScore,
                    isUpsideDownFixed: scan.isUpsideDownFixed,
                    lighting: scan.lighting.recommendation,
                    sharpness: scan.blur.sharpnessScore,
                }
                : {
                    scannedExamCode: selectedExam.examCode,
                },
            synced: false,
            scannedAt: new Date().toISOString(),
        };

        const [updated, remainingRejected] = await Promise.all([
            recordOfflineGradedSheet(examiner.schoolId, newSheet),
            getLocalRejectedScripts(examiner.schoolId),
        ]);
        setSheets(updated);
        setRejectedSheets(remainingRejected);
        prevRejectedIdsRef.current = new Set(remainingRejected.map((r) => r.id));
        setLastGradedSheet(newSheet);
        setPendingReviewScan(null);

        if (!pushNow) return;

        if (isOnline) {
            const pushRes = await pushPendingOmrResults(examiner.schoolId, examiner.userId);
            const [refreshed, postPushRejected] = await Promise.all([
                getLocalGradedSheets(examiner.schoolId),
                getLocalRejectedScripts(examiner.schoolId),
            ]);
            setSheets(refreshed);
            setRejectedSheets(postPushRejected);
            prevRejectedIdsRef.current = new Set(postPushRejected.map((r) => r.id));
            const latestSaved = refreshed.find((r) => r.id === newSheet.id);
            if (latestSaved) setLastGradedSheet(latestSaved);

            let examClosedNow = false;
            if (pushRes.syncedCount > 0) {
                try {
                    const freshExams = await syncOmrPackages(examiner.schoolId);
                    setExams(freshExams);
                    const updatedExam = freshExams.find((e) => e.id === selectedExam.id) || null;
                    if (updatedExam) {
                        setSelectedExam(updatedExam);
                        examClosedNow = computeExamLifecycleState(
                            updatedExam,
                            refreshed,
                            postPushRejected
                        ).closed;
                    }
                } catch {
                    // Keep cached exam packages if post-upload refresh fails
                }
            }

            const statusLabel =
                pushRes.conflictsCount > 0
                    ? "Flagged duplicate check!"
                    : pushRes.syncedCount > 0
                        ? examClosedNow
                            ? "Uploaded — Exam grading completed & closed!"
                            : "Uploaded to portal!"
                        : pushRes.failedCount > 0
                            ? `Upload queued (${pushRes.errorMessage || "retry in Queue"})`
                            : "Saved locally (queued for retry)";

            setBannerMsg({
                text: `${params.studentName}: ${scored.rawScore}/${scored.totalMarks} (${scored.percentage}%, Grade ${scored.grade}) — ${statusLabel}`,
                tone:
                    pushRes.failedCount > 0
                        ? "warn"
                        : pushRes.conflictsCount > 0
                            ? "warn"
                            : "success",
            });
        } else {
            setBannerMsg({
                text: `Saved on this device: ${params.studentName} — ${scored.rawScore}/${scored.totalMarks} (${scored.percentage}%). Will upload when you are back online.`,
                tone: "info",
            });
        }
    };

    const handleConfirmReviewSave = (params: SaveSheetParams) =>
        saveSheetRecord(params, pendingReviewScan, true);

    const handleGalleryClosed = async (savedCount: number) => {
        setGalleryFiles(null);
        if (savedCount <= 0) return;

        if (!isOnline) {
            setBannerMsg({
                text: `${savedCount} sheet(s) saved on this device. They will upload when you are back online.`,
                tone: "info",
            });
            return;
        }

        const pushRes = await pushPendingOmrResults(examiner.schoolId, examiner.userId);
        const [refreshed, postPushRejected] = await Promise.all([
            getLocalGradedSheets(examiner.schoolId),
            getLocalRejectedScripts(examiner.schoolId),
        ]);
        setSheets(refreshed);
        setRejectedSheets(postPushRejected);
        prevRejectedIdsRef.current = new Set(postPushRejected.map((r) => r.id));

        if (pushRes.syncedCount > 0) {
            try {
                const freshExams = await syncOmrPackages(examiner.schoolId);
                setExams(freshExams);
                setSelectedExam((prev) =>
                    prev ? freshExams.find((e) => e.id === prev.id) || null : null
                );
            } catch {
                // Keep existing state if exam package refresh fails
            }
        }

        const problems = pushRes.failedCount + pushRes.conflictsCount;
        setBannerMsg({
            text:
                problems > 0
                    ? `${savedCount} sheet(s) saved. ${pushRes.failedCount} could not upload yet and ${pushRes.conflictsCount} need a check — see the Results tab.`
                    : `${savedCount} sheet(s) saved and uploaded to the portal.`,
            tone: problems > 0 ? "warn" : "success",
        });
    };

    const buildExpectedExam = (exam: OmrExamPackage): ExpectedExamHint => ({
        examId: exam.id,
        examCode: exam.examCode,
        examTitle: exam.title,
        totalQuestions: exam.totalQuestions,
        optionsCount: exam.optionsCount,
        markingMode: exam.markingMode,
        validStudentBarcodes: (exam.students || [])
            .map((s) => s.sheetBarcode)
            .filter((b): b is string => Boolean(b)),
        gridStartYPage1Mm: exam.layoutConfig?.sheetGeometry?.gridStartYPage1Mm,
        availHeightPage1Mm: exam.layoutConfig?.sheetGeometry?.availHeightPage1Mm,
        infoYMm: exam.layoutConfig?.sheetGeometry?.infoYMm,
    });

    const handleVerifyManualBarcode = (rawCode?: string) => {
        if (!selectedExam) return;
        const clean = (rawCode !== undefined ? rawCode : sheetBarcodeInput).trim().toUpperCase();
        setBarcodeError(null);
        if (!clean) {
            setVerifiedBarcode("");
            setBarcodeError("Enter or scan the dedicated student sheet barcode.");
            return;
        }
        const matched = (selectedExam.students || []).find(
            (s) => String(s.sheetBarcode || "").trim().toUpperCase() === clean
        );
        if (!matched) {
            setVerifiedBarcode("");
            const otherExam = exams.find(
                (ex) =>
                    ex.id !== selectedExam.id &&
                    (ex.students || []).some(
                        (s) => String(s.sheetBarcode || "").trim().toUpperCase() === clean
                    )
            );
            if (otherExam) {
                setBarcodeError(
                    `Wrong OMR-Sheet! Dedicated code "${clean}" belongs to "${otherExam.title}" (${otherExam.examCode}), not "${selectedExam.examCode}".`
                );
            } else {
                setBarcodeError(
                    `Wrong or Previous OMR-Sheet! Dedicated code "${clean}" does not belong to exam "${selectedExam.examCode}".`
                );
            }
            return;
        }
        setSheetBarcodeInput(matched.sheetBarcode || clean);
        setVerifiedBarcode(matched.sheetBarcode || clean);
        setSelectedStudentId(matched.id);
        setStudentIdentifier(matched.admissionNumber);
        setStudentName(matched.fullName);
    };

    const handleSaveManualFallback = async () => {
        if (!selectedExam) return;
        if (selectedExam.markingMode === "AUTOMATIC" && !verifiedBarcode) {
            setBannerMsg({
                text: "Verify the student sheet barcode before saving in Automatic Mode.",
                tone: "error",
            });
            return;
        }
        if (!studentIdentifier.trim()) {
            setBannerMsg({
                text: "Select a candidate or enter an Admission Number.",
                tone: "error",
            });
            return;
        }
        await handleConfirmReviewSave({
            studentId: selectedStudentId || undefined,
            studentIdentifier: studentIdentifier.trim(),
            studentName: studentName.trim() || studentIdentifier.trim(),
            sheetBarcode: verifiedBarcode || undefined,
            answers: bubbleAnswers,
            averageConfidence: 1,
            flaggedQuestions: [],
            isManualOverride: true,
        });
        setBubbleAnswers({});
        setSheetBarcodeInput("");
        setVerifiedBarcode("");
    };

    const handlePreviewExamPdf = async (exam: OmrExamPackage) => {
        try {
            const previewExam = {
                id: exam.id,
                title: exam.title,
                examCode: exam.examCode,
                totalQuestions: exam.totalQuestions,
                optionsCount: exam.optionsCount,
                totalMarks: exam.totalMarks,
                durationMinutes: exam.durationMinutes,
                sessionName: exam.sessionName,
                termName: exam.termName,
                scoringType: exam.scoringType,
                markingMode: exam.markingMode,
                subject: { name: exam.subjectName, code: exam.subjectCode },
                class: { name: exam.className },
                classArm: { name: exam.classArmName },
            };
            const previewSchoolInfo = {
                logoUrl: resolvePortalAssetUrl(schoolLogoUrl) || undefined,
                themePrimary: examiner.themePrimary || undefined,
                themeSecondary: examiner.themeSecondary || undefined,
            };
            const { blob, fileName } = await generateOmrSheetPdfBlob({
                exam: previewExam,
                schoolName: examiner.schoolName,
                schoolInfo: previewSchoolInfo,
            });
            setPdfPreview({
                title: `${exam.examCode} — Master OMR Answer Sheet`,
                subtitle: `${exam.title} • ${exam.subjectName}`,
                filename: fileName,
                pdfBlob: blob,
                sheetPreview: {
                    exam: previewExam,
                    schoolName: examiner.schoolName,
                    schoolInfo: previewSchoolInfo,
                    candidates: (exam.students || [])
                        .filter((s) => Boolean(s.sheetBarcode))
                        .map((s) => ({
                            id: s.id,
                            fullName: s.fullName,
                            admissionNumber: s.admissionNumber,
                            barcode: s.sheetBarcode || "",
                        })),
                },
                summaryRows: [
                    { label: "Exam Code", value: exam.examCode },
                    { label: "Questions", value: `${exam.totalQuestions} (${exam.optionsCount} opts)` },
                    { label: "Class", value: exam.className },
                    { label: "Students", value: String(exam.students?.length || 0) },
                ],
            });
        } catch (err: any) {
            setBannerMsg({
                text: err?.message || "Failed to generate OMR sheet PDF.",
                tone: "error",
            });
        }
    };

    const navItems = [
        { id: "exams", label: "Exams", icon: FileCheck2, badge: exams.length },
        { id: "scan", label: "Scan & Grade", mobileLabel: "Scan", icon: Camera, badge: 0 },
        {
            id: "queue",
            label: "Results & Sync",
            mobileLabel: "Results",
            icon: History,
            badge: pendingSheets.length + rejectedSheets.length,
        },
        { id: "profile", label: "Settings", icon: Settings, badge: 0 },
    ] as const;

    const selectedExamLifecycle = selectedExam
        ? examLifecycleByExam.get(selectedExam.id)
        : undefined;

    const showEmbeddedDesktopScanner =
        isWideDesktop &&
        activeTab === "scan" &&
        Boolean(selectedExam) &&
        !selectedExamLifecycle?.closed &&
        !showCamera &&
        !galleryFiles &&
        !pendingReviewScan;

    const {
        primaryHex,
        secondaryHex,
        accentTextHex,
        ink: sidebarInk,
        mutedInk,
        border: borderTone,
        surfaceHover: surfaceHoverTone,
        secondaryInk,
    } = getMenuThemePalette(examiner.themePrimary, examiner.themeSecondary, isDarkTheme);
    const resolvedSchoolLogo = resolvePortalAssetUrl(schoolLogoUrl);

    const renderSidebarNavContent = (isCompact: boolean, closeDrawer?: () => void) => (
        <nav className="space-y-1" aria-label={closeDrawer ? "Mobile Navigation" : "Desktop Navigation"}>
            {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                    <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                            setActiveTab(item.id);
                            closeDrawer?.();
                        }}
                        title={isCompact ? item.label : undefined}
                        style={
                            active
                                ? {
                                    backgroundColor: secondaryHex,
                                    color: secondaryInk,
                                }
                                : { color: mutedInk }
                        }
                        className={`w-full ${isCompact ? "justify-center px-2" : "justify-between px-3"
                            } py-2.5 rounded-xl flex items-center gap-2 text-[13px] transition-colors ${active
                                ? "font-black shadow-xs"
                                : "font-semibold hover:bg-white/10"
                            }`}
                    >
                        <span className={`flex items-center ${isCompact ? "" : "gap-2.5"} min-w-0`}>
                            <Icon className="h-[18px] w-[18px] shrink-0" />
                            {!isCompact && <span className="truncate">{item.label}</span>}
                        </span>
                        {!isCompact && item.badge > 0 && (
                            <span
                                className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-black flex items-center justify-center ${active
                                    ? "bg-slate-950/15"
                                    : item.id === "queue" && rejectedSheets.length > 0
                                        ? "bg-rose-500 text-white"
                                        : "bg-white/15"
                                    }`}
                            >
                                {item.badge}
                            </span>
                        )}
                    </button>
                );
            })}
        </nav>
    );

    const renderSidebarFooterActions = (isCompact: boolean, closeDrawer?: () => void) => (
        <div style={{ borderColor: borderTone }} className="space-y-1 p-3 border-t">
            <button
                type="button"
                onClick={() => {
                    closeDrawer?.();
                    triggerAppUpdateCheck();
                }}
                title={isCompact ? `Updates (v${runtimeVersion})` : undefined}
                style={{ color: mutedInk }}
                className={`w-full h-9 ${isCompact ? "justify-center px-2" : "justify-between px-3"
                    } rounded-xl hover:bg-white/10 text-[13px] font-semibold flex items-center transition-colors`}
            >
                <span className={`flex items-center ${isCompact ? "" : "gap-2.5"} min-w-0`}>
                    <Download className="h-4 w-4 shrink-0" />
                    {!isCompact && <span className="truncate">Check Updates</span>}
                </span>
                {!isCompact && (
                    <span className="text-[10px] font-black opacity-80 shrink-0">
                        v{runtimeVersion}
                    </span>
                )}
            </button>
            <button
                type="button"
                onClick={cycleTheme}
                title={isCompact ? `Theme: ${themeMode}` : undefined}
                style={{ color: mutedInk }}
                className={`w-full h-9 ${isCompact ? "justify-center px-2" : "px-3 gap-2.5"
                    } rounded-xl hover:bg-white/10 text-[13px] font-semibold flex items-center transition-colors`}
            >
                {themeMode === "light" ? (
                    <Sun className="h-4 w-4 shrink-0" />
                ) : themeMode === "dark" ? (
                    <Moon className="h-4 w-4 shrink-0" />
                ) : (
                    <Monitor className="h-4 w-4 shrink-0" />
                )}
                {!isCompact && <span className="capitalize truncate">Theme: {themeMode}</span>}
            </button>
            <button
                type="button"
                onClick={() => {
                    closeDrawer?.();
                    onSignOut();
                }}
                title={isCompact ? "Log out" : undefined}
                style={{ color: mutedInk }}
                className={`w-full h-9 ${isCompact ? "justify-center px-2" : "px-3 gap-2.5"
                    } rounded-xl hover:bg-white/10 text-[13px] font-semibold flex items-center transition-colors`}
            >
                <LogOut className="h-4 w-4 shrink-0" />
                {!isCompact && <span>Log out</span>}
            </button>
        </div>
    );

    return (
        <div className="h-dvh w-screen flex flex-col bg-slate-50 overflow-hidden font-sans">
            {/* Solid School Header Bar */}
            <header className="bg-white border-b border-slate-200 px-3 sm:px-4 pb-2.5 sm:pb-3 flex items-center justify-between gap-2 shrink-0 safe-area-header-pt">
                <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                    <button
                        type="button"
                        onClick={() => setMobileDrawerOpen(true)}
                        className="lg:hidden shrink-0 h-9 w-9 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-700"
                        aria-label="Toggle navigation menu"
                    >
                        <Menu className="h-5 w-5" />
                    </button>
                    {resolvedSchoolLogo ? (
                        <img
                            src={resolvedSchoolLogo}
                            alt="Logo"
                            className="h-8 w-8 sm:h-9 sm:w-9 object-contain rounded-xl omr-brand-badge bg-white border border-slate-100 p-0.5 shrink-0"
                        />
                    ) : (
                        <img
                            src="/icon.png"
                            alt="GenAlpha OMR"
                            className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl object-contain omr-brand-badge border border-slate-100 p-1 shrink-0"
                        />
                    )}
                    <div className="min-w-0 flex-1 overflow-hidden">
                        <div className="flex items-center gap-1 min-w-0 overflow-hidden">
                            {(() => {
                                const schoolText = (examiner.schoolName || "").trim();
                                const campusText = (examiner.campusName || "").trim();
                                const campusIncludesSchool =
                                    Boolean(campusText) &&
                                    Boolean(schoolText) &&
                                    campusText.toLowerCase().includes(schoolText.toLowerCase());
                                if (campusIncludesSchool) {
                                    return (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-black uppercase min-w-0 max-w-full">
                                            <Building2 className="h-2.5 w-2.5 shrink-0 text-slate-500" />
                                            <span className="truncate">{campusText}</span>
                                        </span>
                                    );
                                }
                                return (
                                    <>
                                        <span className="font-black text-slate-900 text-xs sm:text-sm truncate min-w-0">
                                            {schoolText}
                                        </span>
                                        {campusText && (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-black uppercase min-w-0 max-w-[55%]">
                                                <Building2 className="h-2.5 w-2.5 shrink-0 text-slate-500" />
                                                <span className="truncate">{campusText}</span>
                                            </span>
                                        )}
                                    </>
                                );
                            })()}
                        </div>
                        <div className="text-[11px] text-slate-500 font-semibold truncate mt-0.5">
                            {examiner.name} •{" "}
                            <span className="font-mono text-primary font-bold">
                                {examiner.examinerCode}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <span
                        title={isOnline ? "Online" : "Offline"}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black uppercase shrink-0 ${isOnline
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                            }`}
                    >
                        {isOnline ? <Wifi className="h-3 w-3 shrink-0" /> : <WifiOff className="h-3 w-3 shrink-0" />}
                        <span className="hidden sm:inline">{isOnline ? "Online" : "Offline"}</span>
                    </span>

                    <button
                        type="button"
                        onClick={openRejectedQueue}
                        aria-label="Rejected script notifications"
                        title={
                            rejectedSheets.length > 0
                                ? `${rejectedSheets.length} rejected script(s) waiting for re-grade`
                                : "No rejected script notifications"
                        }
                        className={`relative h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${rejectedSheets.length > 0
                            ? "bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100"
                            : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                            }`}
                    >
                        <Bell className={`h-4 w-4 ${rejectedAlertCount > 0 ? "animate-bounce" : ""}`} />
                        {rejectedSheets.length > 0 && (
                            <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center shadow-xs">
                                {rejectedSheets.length}
                            </span>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={handleSyncCloud}
                        disabled={isSyncing}
                        aria-label="Sync Now"
                        className="h-9 px-2.5 sm:px-3 rounded-xl bg-primary text-white text-xs font-black flex items-center gap-1.5 shrink-0 disabled:opacity-60"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                        <span className="hidden sm:inline">Sync</span>
                        {pendingSheets.length > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black leading-none">
                                {pendingSheets.length}
                            </span>
                        )}
                    </button>
                </div>
            </header>

            {/* Status Feedback Strip */}
            {bannerMsg && (
                <div
                    className={`px-4 py-2 text-xs font-bold flex items-center justify-between gap-3 shrink-0 ${bannerMsg.tone === "error"
                        ? "bg-rose-600 text-white"
                        : bannerMsg.tone === "warn"
                            ? "bg-amber-500 text-slate-950"
                            : bannerMsg.tone === "success"
                                ? "bg-emerald-600 text-white"
                                : "bg-primary text-white"
                        }`}
                >
                    <span className="truncate">{bannerMsg.text}</span>
                    <button
                        type="button"
                        onClick={() => setBannerMsg(null)}
                        className="font-black px-1.5 opacity-80 hover:opacity-100"
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Persistent Rejected Scripts Alert Strip */}
            {rejectedSheets.length > 0 && (
                <button
                    type="button"
                    onClick={openRejectedQueue}
                    className="w-full px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-between gap-3 shrink-0 transition-colors text-left"
                >
                    <span className="flex items-center gap-2 min-w-0">
                        <Bell className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                            {rejectedAlertCount > 0 ? "New alert: " : ""}
                            {rejectedSheets.length} answer sheet
                            {rejectedSheets.length === 1 ? " needs" : "s need"} re-scanning (flagged by Admin)
                        </span>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/20 text-[10px] font-black uppercase shrink-0">
                        View →
                    </span>
                </button>
            )}

            {/* Desktop Push-In / Push-Out School-Themed Sidebar + Scrollable Workspace */}
            <div className="flex-1 min-h-0 flex overflow-hidden">
                <aside
                    style={{
                        backgroundColor: primaryHex,
                        color: sidebarInk,
                        borderRight: isDarkTheme ? `1px solid ${borderTone}` : undefined,
                    }}
                    className={`hidden lg:flex h-full shrink-0 flex-col justify-between transition-all duration-300 ease-in-out relative shadow-lg z-20 select-none ${sidebarCollapsed ? "w-[70px]" : "w-[260px]"
                        }`}
                >
                    {/* Floating Push-In / Push-Out Toggle Button */}
                    <button
                        type="button"
                        onClick={() => setSidebarCollapsed((c) => !c)}
                        style={{
                            backgroundColor: secondaryHex,
                            color: secondaryInk,
                            boxShadow: `0 2px 8px rgba(0,0,0,0.18), 0 0 0 2px ${primaryHex}`,
                        }}
                        className="absolute -right-3 top-5 flex h-6 w-6 items-center justify-center rounded-full z-30 hover:opacity-95 transition-transform active:scale-95"
                        title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                        aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                    >
                        <ChevronLeft
                            className={`h-3.5 w-3.5 transition-transform duration-300 ${sidebarCollapsed ? "rotate-180" : ""
                                }`}
                        />
                    </button>

                    <div className="space-y-3 p-3 overflow-y-auto flex-1">
                        <div
                            style={{ borderColor: borderTone }}
                            className={`pb-3 border-b ${sidebarCollapsed ? "text-center" : "px-1"}`}
                        >
                            {!sidebarCollapsed ? (
                                <>
                                    <div className="text-[10px] font-black uppercase tracking-widest opacity-70">
                                        Examiner Workspace
                                    </div>
                                    <div className="text-xs font-black truncate mt-0.5">
                                        {examiner.schoolName}
                                    </div>
                                    <div
                                        style={{ color: accentTextHex }}
                                        className="text-[11px] font-mono font-bold truncate"
                                    >
                                        {isDesktopRuntime
                                            ? `${runtimePlatform === "windows" ? "Windows" : "Desktop"} • v${runtimeVersion}`
                                            : `Mobile • v${runtimeVersion}`}
                                    </div>
                                </>
                            ) : (
                                <span
                                    style={{ color: accentTextHex }}
                                    className="text-[10px] font-mono font-black"
                                >
                                    OMR
                                </span>
                            )}
                        </div>

                        {renderSidebarNavContent(sidebarCollapsed)}
                    </div>

                    {renderSidebarFooterActions(sidebarCollapsed)}
                </aside>

                {/* Main Scrollable Content */}
                <main className="flex-1 min-w-0 overflow-y-auto px-4 lg:px-6 py-4 lg:py-5">
                    <div className="max-w-3xl lg:max-w-7xl mx-auto space-y-4 pb-4">
                        {/* TAB 1: EXAMS */}
                        {activeTab === "exams" && (
                            <>
                                {portalSummary && (
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                        <div className="rounded-2xl bg-white border border-slate-200 px-3.5 py-2.5">
                                            <p className="text-[10px] font-black uppercase text-slate-400">
                                                Assigned to Me
                                            </p>
                                            <p className="text-lg font-black text-slate-900">
                                                {portalSummary.assignedToMe}
                                            </p>
                                        </div>
                                        <div className="rounded-2xl bg-white border border-slate-200 px-3.5 py-2.5">
                                            <p className="text-[10px] font-black uppercase text-slate-400">
                                                Published Exams
                                            </p>
                                            <p className="text-lg font-black text-slate-900">
                                                {portalSummary.publishedExams}
                                            </p>
                                        </div>
                                        <div className="rounded-2xl bg-white border border-slate-200 px-3.5 py-2.5">
                                            <p className="text-[10px] font-black uppercase text-slate-400">
                                                Cloud Graded
                                            </p>
                                            <p className="text-lg font-black text-emerald-700">
                                                {portalSummary.totalGraded}
                                            </p>
                                        </div>
                                        <div className="rounded-2xl bg-white border border-slate-200 px-3.5 py-2.5">
                                            <p className="text-[10px] font-black uppercase text-slate-400">
                                                Offline Ready
                                            </p>
                                            <p className="text-lg font-black text-primary">
                                                {exams.length} Pack{exams.length === 1 ? "" : "s"}
                                            </p>
                                        </div>
                                    </div>
                                )}

                                <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between">
                                    <div className="relative flex-1">
                                        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                        <input
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            placeholder="Search exam code, subject, class..."
                                            className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>

                                    <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 flex-wrap">
                                        {(
                                            [
                                                ["ALL", "Active Exams"],
                                                ["ASSIGNED_TO_YOU", "Assigned to Me"],
                                                ["OPEN_CAMPUS", "Open to All"],
                                                ["COMPLETED", "Completed Exam Grading"],
                                            ] as const
                                        ).map(([key, label]) => (
                                            <button
                                                key={key}
                                                type="button"
                                                onClick={() => setScopeFilter(key)}
                                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors flex items-center gap-1.5 ${scopeFilter === key
                                                    ? key === "COMPLETED"
                                                        ? "bg-purple-700 text-white"
                                                        : "bg-primary text-white"
                                                    : "text-slate-600 hover:bg-slate-100"
                                                    }`}
                                            >
                                                <span>{label}</span>
                                                <span
                                                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${scopeFilter === key
                                                        ? "bg-white/20 text-white"
                                                        : "bg-slate-100 text-slate-600"
                                                        }`}
                                                >
                                                    {examScopeCounts[key]}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {filteredExams.length === 0 ? (
                                    <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3">
                                        <PackageCheck className="h-9 w-9 text-primary mx-auto" />
                                        <h3 className="text-sm font-black text-slate-900">
                                            {exams.length === 0
                                                ? "No Exams Downloaded Yet"
                                                : scopeFilter === "COMPLETED"
                                                    ? "No Completed Exam Grading Yet"
                                                    : "No Active Exams Match This Filter"}
                                        </h3>
                                        <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                                            {exams.length === 0
                                                ? "Tap below to download your school's published exams and student list so you can scan answer sheets offline."
                                                : scopeFilter === "COMPLETED"
                                                    ? "Submitted and finalized exams will appear under Completed Exam Grading unless reopened by an admin script rejection."
                                                    : "Clear your search or switch between Active Exams and Completed Exam Grading above."}
                                        </p>
                                        {exams.length === 0 && (
                                            <button
                                                type="button"
                                                onClick={handleSyncCloud}
                                                className="h-10 px-5 rounded-xl bg-primary text-white text-xs font-black uppercase tracking-wider inline-flex items-center gap-2"
                                            >
                                                <RefreshCw className="h-3.5 w-3.5" /> Download Exams
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                                        {filteredExams.map((exam) => {
                                            const progress = scanProgressByExam.get(exam.id);
                                            const lifecycle = examLifecycleByExam.get(exam.id);
                                            const isClosed = Boolean(lifecycle?.closed);
                                            const rejectedLeft = lifecycle?.rejectedRemaining || 0;
                                            return (
                                                <div
                                                    key={exam.id}
                                                    className={`bg-white rounded-2xl border p-4 space-y-3 shadow-xs ${isClosed
                                                        ? "border-purple-200 bg-purple-50/20"
                                                        : rejectedLeft > 0
                                                            ? "border-rose-300"
                                                            : "border-slate-200"
                                                        }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <span className="font-mono text-[11px] font-black text-primary bg-slate-100 px-2 py-0.5 rounded">
                                                                    {exam.examCode}
                                                                </span>
                                                                <span
                                                                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${exam.markingMode === "AUTOMATIC"
                                                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                                                        : "bg-slate-100 text-slate-700"
                                                                        }`}
                                                                >
                                                                    {exam.markingMode || "MANUAL"}
                                                                </span>
                                                                {exam.isAssignedToMe && (
                                                                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-black uppercase">
                                                                        Assigned to You
                                                                    </span>
                                                                )}
                                                                {rejectedLeft > 0 && (
                                                                    <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase">
                                                                        Reopened • {rejectedLeft} Re-Scan
                                                                    </span>
                                                                )}
                                                                {isClosed ? (
                                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-700 text-white text-[10px] font-black uppercase">
                                                                        <CheckCircle2 className="h-3 w-3" />
                                                                        Completed • Closed
                                                                    </span>
                                                                ) : progress?.complete ? (
                                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black uppercase">
                                                                        <CheckCircle2 className="h-3 w-3" />
                                                                        {lifecycle && lifecycle.pendingUploadCount > 0
                                                                            ? "Ready to Upload"
                                                                            : "Scanning Completed"}
                                                                    </span>
                                                                ) : null}
                                                            </div>
                                                            <h3 className="text-sm font-black text-slate-900 mt-1.5">
                                                                {exam.title}
                                                            </h3>
                                                            <p className="text-xs text-slate-500 font-medium">
                                                                {exam.subjectName} • {exam.className}
                                                                {exam.classArmName ? ` (${exam.classArmName})` : ""}
                                                            </p>
                                                        </div>

                                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg shrink-0">
                                                            <ShieldCheck className="h-3 w-3 text-emerald-600" />
                                                            v{exam.packageVersion}
                                                        </span>
                                                    </div>

                                                    <div className="grid grid-cols-4 gap-2 bg-slate-50 rounded-xl p-2.5 text-center border border-slate-100">
                                                        <div>
                                                            <div className="text-[10px] font-bold text-slate-400 uppercase">
                                                                Questions
                                                            </div>
                                                            <div className="text-xs font-black text-slate-900">
                                                                {exam.totalQuestions}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-[10px] font-bold text-slate-400 uppercase">
                                                                Time
                                                            </div>
                                                            <div className="text-xs font-black text-slate-900">
                                                                {exam.durationMinutes || 60}m
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-[10px] font-bold text-slate-400 uppercase">
                                                                Students
                                                            </div>
                                                            <div className="text-xs font-black text-slate-900">
                                                                {exam.students?.length || 0}
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <div className="text-[10px] font-bold text-slate-400 uppercase">
                                                                Scanned
                                                            </div>
                                                            <div
                                                                className={`text-xs font-black ${isClosed
                                                                    ? "text-purple-700"
                                                                    : progress?.complete
                                                                        ? "text-emerald-600"
                                                                        : "text-primary"
                                                                    }`}
                                                            >
                                                                {progress?.scanned ?? 0}/{progress?.total ?? 0}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-2">
                                                        {isClosed ? (
                                                            <div className="flex-1 h-11 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-2 px-3">
                                                                <CheckCircle2 className="h-4 w-4 text-purple-700 shrink-0" />
                                                                <span className="truncate">
                                                                    Completed &amp; Submitted
                                                                </span>
                                                            </div>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => openExamForScanning(exam)}
                                                                className={`flex-1 h-11 rounded-xl text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 ${rejectedLeft > 0 ? "bg-rose-600 hover:bg-rose-700" : "bg-primary"
                                                                    }`}
                                                            >
                                                                <Camera className="h-4 w-4" />
                                                                {rejectedLeft > 0
                                                                    ? `Re-Scan Rejected (${rejectedLeft})`
                                                                    : "Scan & Grade Sheets"}
                                                                <ChevronRight className="h-4 w-4" />
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => handlePreviewExamPdf(exam)}
                                                            title="Preview & Save Master OMR Sheet PDF"
                                                            className="h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 shrink-0"
                                                        >
                                                            <Download className="h-4 w-4 text-primary" />
                                                            <span className="hidden sm:inline">PDF</span>
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </>
                        )}

                        {/* TAB 2: SCAN */}
                        {activeTab === "scan" && (
                            <>
                                {!selectedExam ? (
                                    <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
                                        <div className="text-center space-y-1.5">
                                            <ScanLine className="h-8 w-8 text-primary mx-auto" />
                                            <h3 className="text-sm font-black text-slate-900">
                                                Choose an Exam to Scan
                                            </h3>
                                            <p className="text-xs text-slate-500">
                                                Pick an active exam below to open the camera scanner.
                                            </p>
                                        </div>
                                        {activeSelectableExams.length === 0 ? (
                                            <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center space-y-3">
                                                <div className="text-xs font-bold text-slate-700">
                                                    All downloaded exams are currently in Completed Exam Grading.
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setScopeFilter("COMPLETED");
                                                        setActiveTab("exams");
                                                    }}
                                                    className="h-9 px-4 rounded-xl bg-purple-700 text-white text-xs font-black uppercase tracking-wider"
                                                >
                                                    View Completed Exam Grading
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                                {activeSelectableExams.map((exam) => {
                                                    const rej = examLifecycleByExam.get(exam.id)?.rejectedRemaining || 0;
                                                    return (
                                                        <button
                                                            key={exam.id}
                                                            type="button"
                                                            onClick={() => openExamForScanning(exam)}
                                                            className={`w-full p-3.5 rounded-2xl border flex items-center justify-between text-left ${rej > 0
                                                                ? "border-rose-300 bg-rose-50 hover:bg-rose-100"
                                                                : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                                                                }`}
                                                        >
                                                            <div>
                                                                <div className="text-xs font-black text-slate-900 flex items-center gap-2 flex-wrap">
                                                                    <span>{exam.title}</span>
                                                                    {rej > 0 && (
                                                                        <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black uppercase">
                                                                            {rej} Rejected
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="text-[11px] font-mono text-slate-500">
                                                                    {exam.examCode} • {exam.totalQuestions} Qs •{" "}
                                                                    {exam.markingMode || "MANUAL"}
                                                                </div>
                                                            </div>
                                                            <ChevronRight className="h-4 w-4 text-slate-400" />
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                ) : selectedExamLifecycle?.closed ? (
                                    <div className="bg-white rounded-3xl border border-purple-200 p-8 max-w-2xl mx-auto text-center space-y-4 shadow-xs">
                                        <div className="h-12 w-12 rounded-2xl bg-purple-100 text-purple-700 mx-auto flex items-center justify-center">
                                            <CheckCircle2 className="h-6 w-6" />
                                        </div>
                                        <div className="space-y-1">
                                            <span className="inline-flex px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-black uppercase tracking-wider">
                                                Completed Exam Grading
                                            </span>
                                            <h3 className="text-base font-black text-slate-900">
                                                {selectedExam.title} ({selectedExam.examCode})
                                            </h3>
                                            <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                                                All submitted scripts ({selectedExamLifecycle.scanned}/{selectedExamLifecycle.total || selectedExamLifecycle.scanned}) have been graded and finalized. Regrading is locked unless an administrator rejects a specific script for re-scanning.
                                            </p>
                                        </div>
                                        <div className="flex items-center justify-center gap-2.5 flex-wrap">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedExam(null)}
                                                className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black uppercase tracking-wider"
                                            >
                                                Switch Active Exam
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedExam(null);
                                                    setScopeFilter("COMPLETED");
                                                    setActiveTab("exams");
                                                }}
                                                className="h-10 px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black uppercase tracking-wider"
                                            >
                                                View Completed Exam Grading
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
                                        {/* Left Desktop Camera Stage (wide desktop only; mobile uses fullscreen modal) */}
                                        <div className="hidden lg:block lg:col-span-7 xl:col-span-8">
                                            {showEmbeddedDesktopScanner ? (
                                                <ScannerCamera
                                                    variant="embedded"
                                                    isDesktop={isDesktopRuntime || isWideDesktop}
                                                    expectedExam={buildExpectedExam(selectedExam)}
                                                    onScanComplete={(res) => setPendingReviewScan(res)}
                                                    onGalleryFiles={(files) => setGalleryFiles(files)}
                                                    onClose={() => {
                                                        setSelectedExam(null);
                                                        setActiveTab("exams");
                                                    }}
                                                />
                                            ) : (
                                                <div className="rounded-3xl border border-slate-200 bg-slate-950 text-white h-[75vh] min-h-[420px] flex flex-col items-center justify-center p-6 text-center space-y-3">
                                                    <Camera className="h-9 w-9 text-slate-400" />
                                                    <div className="text-sm font-black">
                                                        {pendingReviewScan
                                                            ? "Reviewing scanned sheet..."
                                                            : galleryFiles
                                                                ? "Grading uploaded sheet image(s)..."
                                                                : "Camera running in fullscreen"}
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        {/* Right Inspector (and primary mobile stack) */}
                                        <div className="lg:col-span-5 xl:col-span-4 space-y-4">
                                            {/* Selected Exam Summary Card + Image Upload */}
                                            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span className="font-mono text-xs font-black text-primary">
                                                                {selectedExam.examCode}
                                                            </span>
                                                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-black uppercase">
                                                                {selectedExam.markingMode || "MANUAL"} MODE
                                                            </span>
                                                        </div>
                                                        <h2 className="text-base font-black text-slate-900 mt-1">
                                                            {selectedExam.title}
                                                        </h2>
                                                        <p className="text-xs text-slate-500">
                                                            {selectedExam.sessionName || "Current Session"} •{" "}
                                                            {selectedExam.termName || "First Term"} •{" "}
                                                            {selectedExam.totalQuestions} Questions (
                                                            {selectedExam.optionsCount} Options)
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSelectedExam(null)}
                                                        className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0"
                                                    >
                                                        Switch Exam
                                                    </button>
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => setShowCamera(true)}
                                                    className="lg:hidden w-full h-14 rounded-2xl bg-primary text-white text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2.5 shadow-md active:scale-[0.99] transition-transform"
                                                >
                                                    <Camera className="h-5 w-5" />
                                                    Scan Paper Sheet with Camera
                                                </button>

                                                <div
                                                    onDragOver={(e) => {
                                                        e.preventDefault();
                                                        setIsDropOverUpload(true);
                                                    }}
                                                    onDragLeave={() => setIsDropOverUpload(false)}
                                                    onDrop={(e) => {
                                                        e.preventDefault();
                                                        setIsDropOverUpload(false);
                                                        handleDroppedImageFiles(e.dataTransfer);
                                                    }}
                                                    className={`rounded-2xl border-2 border-dashed p-3.5 transition-colors space-y-2 ${isDropOverUpload
                                                        ? "border-primary bg-primary/5"
                                                        : "border-primary/30 bg-slate-50/70"
                                                        }`}
                                                >
                                                    <label className="w-full h-11 rounded-xl bg-white border border-slate-200 hover:border-primary/40 text-primary text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition-all shadow-xs">
                                                        <ImagePlus className="h-4 w-4" />
                                                        <span>
                                                            {isWideDesktop
                                                                ? "Upload Sheet Image(s)"
                                                                : "Upload Sheet Photos from Gallery"}
                                                        </span>
                                                        <input
                                                            type="file"
                                                            accept="image/*"
                                                            multiple
                                                            className="hidden"
                                                            onChange={(e) => {
                                                                handleSelectedImageFiles(e.target.files);
                                                                e.target.value = "";
                                                            }}
                                                        />
                                                    </label>
                                                    <p className="text-[11px] text-slate-500 text-center flex items-center justify-center gap-1.5">
                                                        <Upload className="h-3 w-3 shrink-0" />
                                                        <span>
                                                            {isWideDesktop
                                                                ? "Select or drop 1 image to inspect, or multiple images to batch grade (no folders)."
                                                                : "Pick one photo to check it, or many photos to scan them all at once."}
                                                        </span>
                                                    </p>
                                                </div>

                                                {(selectedExamLifecycle?.rejectedRemaining || 0) > 0 && (
                                                    <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 text-xs font-black text-rose-800">
                                                        <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                                                        Reopened: {selectedExamLifecycle!.rejectedRemaining} admin-rejected script(s) available to re-grade.
                                                    </div>
                                                )}

                                                {scanProgressByExam.get(selectedExam.id)?.complete && (
                                                    <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-xs font-black text-emerald-800">
                                                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                                                        Scanning Completed — every student has been scanned.
                                                    </div>
                                                )}

                                                {!selectedExamLifecycle?.closed &&
                                                    (selectedExamLifecycle?.scanned || 0) > 0 &&
                                                    (selectedExamLifecycle?.pendingUploadCount || 0) === 0 &&
                                                    (selectedExamLifecycle?.rejectedRemaining || 0) === 0 && (
                                                        <button
                                                            type="button"
                                                            disabled={isSyncing || !isOnline}
                                                            onClick={() => handleFinishExamGrading(selectedExam)}
                                                            className="w-full h-10 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                                                        >
                                                            <CheckCircle2 className="h-4 w-4" />
                                                            Finish &amp; Move to Completed Exam Grading
                                                        </button>
                                                    )}

                                                <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                                                    <span>
                                                        Scanned:{" "}
                                                        <strong className="text-slate-900">
                                                            {scanProgressByExam.get(selectedExam.id)?.scanned ?? 0}
                                                        </strong>{" "}
                                                        / {selectedExam.students?.length || 0} students
                                                    </span>
                                                    <span className="font-mono">
                                                        Pass: {selectedExam.passingScore}%
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Collapsible Manual / Hardware Barcode Fallback */}
                                            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                                                <button
                                                    type="button"
                                                    onClick={() => setShowManualFallback((v) => !v)}
                                                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-700 bg-slate-50"
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <SlidersHorizontal className="h-4 w-4 text-slate-500" />
                                                        Enter Answers Manually
                                                    </span>
                                                    <ChevronDown
                                                        className={`h-4 w-4 transition-transform ${showManualFallback ? "rotate-180" : ""
                                                            }`}
                                                    />
                                                </button>

                                                {showManualFallback && (
                                                    <div className="p-4 space-y-4 border-t border-slate-200">
                                                        {selectedExam.markingMode === "AUTOMATIC" && (
                                                            <div className="space-y-2">
                                                                <label className="text-[11px] font-black uppercase text-slate-600 flex items-center gap-1.5">
                                                                    <QrCode className="h-3.5 w-3.5 text-primary" />
                                                                    Sheet Barcode
                                                                </label>
                                                                <div className="flex gap-2">
                                                                    <input
                                                                        ref={barcodeInputRef}
                                                                        value={sheetBarcodeInput}
                                                                        onChange={(e) => {
                                                                            setSheetBarcodeInput(e.target.value);
                                                                            setBarcodeError(null);
                                                                        }}
                                                                        placeholder="e.g. GA-OMR101-A1B2C3D4"
                                                                        className="flex-1 h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono font-bold"
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleVerifyManualBarcode()}
                                                                        className="h-10 px-3 rounded-xl border border-slate-300 text-xs font-bold"
                                                                    >
                                                                        Verify
                                                                    </button>
                                                                </div>
                                                                {barcodeError && (
                                                                    <p className="text-xs font-bold text-rose-600">
                                                                        {barcodeError}
                                                                    </p>
                                                                )}
                                                                {verifiedBarcode && (
                                                                    <p className="text-xs font-bold text-emerald-700">
                                                                        Verified: {studentName} ({studentIdentifier})
                                                                    </p>
                                                                )}
                                                            </div>
                                                        )}

                                                        <div className="grid sm:grid-cols-2 gap-3">
                                                            <div>
                                                                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                                                                    Select Student
                                                                </label>
                                                                <select
                                                                    value={selectedStudentId}
                                                                    onChange={(e) => {
                                                                        const st = (selectedExam.students || []).find(
                                                                            (s) => s.id === e.target.value
                                                                        );
                                                                        setSelectedStudentId(e.target.value);
                                                                        if (st) {
                                                                            setStudentIdentifier(st.admissionNumber);
                                                                            setStudentName(st.fullName);
                                                                            if (st.sheetBarcode) {
                                                                                setSheetBarcodeInput(st.sheetBarcode);
                                                                                setVerifiedBarcode(st.sheetBarcode);
                                                                            }
                                                                        }
                                                                    }}
                                                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                                                                >
                                                                    <option value="">-- Select Student --</option>
                                                                    {(selectedExam.students || []).map((s) => (
                                                                        <option key={s.id} value={s.id}>
                                                                            {s.fullName} ({s.admissionNumber})
                                                                        </option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                            <div>
                                                                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                                                                    Admission ID
                                                                </label>
                                                                <input
                                                                    value={studentIdentifier}
                                                                    onChange={(e) => setStudentIdentifier(e.target.value)}
                                                                    placeholder="Enter Admission Number"
                                                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono font-bold"
                                                                />
                                                            </div>
                                                        </div>

                                                        <div className="max-h-60 overflow-y-auto space-y-1.5 border border-slate-200 rounded-xl p-2.5">
                                                            {Array.from(
                                                                { length: selectedExam.totalQuestions },
                                                                (_, i) => i + 1
                                                            ).map((qNum) => {
                                                                const cur = bubbleAnswers[String(qNum)] || [];
                                                                const opts = Array.from(
                                                                    { length: selectedExam.optionsCount || 4 },
                                                                    (_, i) => String.fromCharCode(65 + i)
                                                                );
                                                                return (
                                                                    <div
                                                                        key={qNum}
                                                                        className="flex items-center justify-between gap-2 py-1"
                                                                    >
                                                                        <span className="font-mono text-xs font-bold text-slate-600 w-9">
                                                                            Q{qNum}
                                                                        </span>
                                                                        <div className="flex items-center gap-1.5">
                                                                            {opts.map((opt) => (
                                                                                <button
                                                                                    key={opt}
                                                                                    type="button"
                                                                                    onClick={() =>
                                                                                        setBubbleAnswers((prev) => {
                                                                                            const list =
                                                                                                prev[String(qNum)] || [];
                                                                                            return {
                                                                                                ...prev,
                                                                                                [String(qNum)]: list.includes(
                                                                                                    opt
                                                                                                )
                                                                                                    ? list.filter(
                                                                                                        (x) => x !== opt
                                                                                                    )
                                                                                                    : [...list, opt],
                                                                                            };
                                                                                        })
                                                                                    }
                                                                                    className={`h-7 w-7 rounded-full text-[11px] font-black ${cur.includes(opt)
                                                                                        ? "bg-primary text-white"
                                                                                        : "bg-slate-100 text-slate-600"
                                                                                        }`}
                                                                                >
                                                                                    {opt}
                                                                                </button>
                                                                            ))}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>

                                                        <button
                                                            type="button"
                                                            onClick={handleSaveManualFallback}
                                                            className="w-full h-11 rounded-xl bg-primary text-white text-xs font-black uppercase tracking-wider"
                                                        >
                                                            Save Manual Entry Score
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Result Preview Underneath Scan Section */}
                                        {lastGradedSheet && lastGradedSheet.examId === selectedExam.id && (
                                            <div className="lg:col-span-12 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className="text-[10px] font-black uppercase tracking-wider text-primary">
                                                            Last Scanned Sheet Preview
                                                        </div>
                                                        <h3 className="text-sm sm:text-base font-black text-slate-900 truncate">
                                                            {lastGradedSheet.studentName} (
                                                            {lastGradedSheet.studentIdentifier})
                                                        </h3>
                                                        <div className="text-xs font-bold text-slate-600 mt-0.5">
                                                            Score:{" "}
                                                            <span className="text-slate-950 font-black">
                                                                {lastGradedSheet.rawScore}/
                                                                {lastGradedSheet.totalMarks}
                                                            </span>{" "}
                                                            ({lastGradedSheet.percentage}% • Grade{" "}
                                                            {lastGradedSheet.grade || "-"})
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setLastGradedSheet(null)}
                                                        aria-label="Dismiss last graded breakdown"
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                                                    >
                                                        <X className="h-4 w-4" />
                                                    </button>
                                                </div>

                                                <QuestionAnalysisGrid
                                                    answers={lastGradedSheet.answers}
                                                    exam={selectedExam}
                                                    correctCount={lastGradedSheet.correctCount}
                                                    wrongCount={lastGradedSheet.wrongCount}
                                                    blankCount={lastGradedSheet.blankCount}
                                                    invalidCount={lastGradedSheet.invalidCount}
                                                />
                                            </div>
                                        )}
                                    </div>
                                )}
                            </>
                        )}

                        {/* TAB 3: QUEUE & SYNC HISTORY */}
                        {activeTab === "queue" && (
                            <>
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 flex-wrap">
                                        {(
                                            [
                                                ["PENDING", `Pending (${pendingSheets.length})`],
                                                ["SYNCED", `Uploaded (${syncedSheets.length})`],
                                                ["REJECTED", `Re-Scan (${rejectedSheets.length})`],
                                                ["CLOUD", `History (${cloudHistory.length})`],
                                            ] as const
                                        ).map(([k, label]) => (
                                            <button
                                                key={k}
                                                type="button"
                                                onClick={() => {
                                                    setQueueFilter(k);
                                                    if (k === "REJECTED") setRejectedAlertCount(0);
                                                }}
                                                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${queueFilter === k
                                                    ? k === "REJECTED"
                                                        ? "bg-rose-600 text-white"
                                                        : "bg-primary text-white"
                                                    : k === "REJECTED" && rejectedSheets.length > 0
                                                        ? "text-rose-700 bg-rose-50 hover:bg-rose-100"
                                                        : "text-slate-600 hover:bg-slate-100"
                                                    }`}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>

                                    {pendingSheets.length > 0 && (
                                        <button
                                            type="button"
                                            disabled={isSyncing}
                                            onClick={handleSyncCloud}
                                            className="h-9 px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-black flex items-center gap-1.5"
                                        >
                                            <CloudUpload className="h-3.5 w-3.5" />
                                            Upload {pendingSheets.length} Pending
                                        </button>
                                    )}
                                </div>

                                {queueFilter === "REJECTED" ? (
                                    rejectedSheets.length === 0 ? (
                                        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                                            No answer sheets need re-scanning right now. Tap Sync when online to check for updates.
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                                            {rejectedSheets.map((r) => {
                                                const matchingExam = exams.find(
                                                    (e) => e.id === r.examId
                                                );
                                                const isExpanded = expandedRejectedId === r.id;
                                                return (
                                                    <div
                                                        key={r.id}
                                                        className="bg-white rounded-2xl border border-rose-200 p-4 space-y-2.5 shadow-xs"
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div>
                                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black uppercase">
                                                                        Rejected • Re-Grade Required
                                                                    </span>
                                                                    <span className="text-[11px] font-mono font-bold text-primary">
                                                                        {r.examCode}
                                                                    </span>
                                                                </div>
                                                                <div className="text-xs font-black text-slate-900 mt-1">
                                                                    {r.studentName}
                                                                </div>
                                                                <div className="text-[11px] font-mono text-slate-500">
                                                                    {r.studentIdentifier}
                                                                    {r.sheetBarcode
                                                                        ? ` • ${r.sheetBarcode}`
                                                                        : ""}
                                                                </div>
                                                            </div>

                                                            <div className="text-right shrink-0">
                                                                <div className="text-sm font-black text-slate-900">
                                                                    {r.rawScore}/{r.totalMarks} (
                                                                    {r.percentage}%)
                                                                </div>
                                                                <div className="text-[10px] font-mono text-slate-500">
                                                                    {r.correctCount}C / {r.wrongCount}W /{" "}
                                                                    {r.blankCount}B • {r.grade || "-"}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-900">
                                                            <div className="font-black text-[10px] uppercase tracking-wider text-rose-700 mb-0.5">
                                                                Admin Rejection Note
                                                                {r.rejectedByName
                                                                    ? ` • ${r.rejectedByName}`
                                                                    : ""}
                                                            </div>
                                                            <p className="font-semibold leading-snug">
                                                                {r.rejectionReason ||
                                                                    "Please re-scan and verify this candidate sheet."}
                                                            </p>
                                                        </div>

                                                        <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                                                            {matchingExam ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setExpandedRejectedId(
                                                                            isExpanded ? null : r.id
                                                                        )
                                                                    }
                                                                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase"
                                                                >
                                                                    {isExpanded
                                                                        ? "Hide Previous Q&A"
                                                                        : "Inspect Previous Q&A"}
                                                                </button>
                                                            ) : (
                                                                <span className="text-[10px] text-slate-400 font-semibold">
                                                                    Sync exam package to inspect answers
                                                                </span>
                                                            )}

                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    handleRegradeRejectedScript(r)
                                                                }
                                                                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase flex items-center gap-1.5 shadow-xs"
                                                            >
                                                                <RotateCcw className="h-3.5 w-3.5" />
                                                                Re-Grade Script Now
                                                            </button>
                                                        </div>

                                                        {isExpanded && matchingExam && (
                                                            <div className="pt-2 border-t border-rose-100">
                                                                <QuestionAnalysisGrid
                                                                    answers={r.answers}
                                                                    exam={matchingExam}
                                                                    correctCount={r.correctCount}
                                                                    wrongCount={r.wrongCount}
                                                                    blankCount={r.blankCount}
                                                                    invalidCount={r.invalidCount}
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )
                                ) : queueFilter === "CLOUD" ? (
                                    cloudHistory.length === 0 ? (
                                        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                                            Tap Sync when online to see your past uploads.
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
                                            {cloudHistory.map((pkg) => (
                                                <div
                                                    key={pkg.id}
                                                    className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3"
                                                >
                                                    <div>
                                                        <div className="text-xs font-black text-slate-900">
                                                            {pkg.examTitle} ({pkg.examCode})
                                                        </div>
                                                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                                                            <Clock className="h-3 w-3" />
                                                            {new Date(pkg.uploadedAt).toLocaleString()}
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <div className="text-xs font-black text-slate-900">
                                                            {pkg.processedSheets} / {pkg.totalSheets} sheets
                                                        </div>
                                                        <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase">
                                                            {pkg.status}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )
                                ) : (
                                    (() => {
                                        const list =
                                            queueFilter === "PENDING" ? pendingSheets : syncedSheets;
                                        if (list.length === 0) {
                                            return (
                                                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                                                    {queueFilter === "PENDING"
                                                        ? "All scanned sheets have been uploaded to your school portal."
                                                        : "No uploaded sheets saved on this device yet."}
                                                </div>
                                            );
                                        }
                                        return (
                                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
                                                {list.map((s) => {
                                                    const matchingExam = exams.find(
                                                        (e) => e.id === s.examId
                                                    );
                                                    const isExpanded = expandedSheetId === s.id;
                                                    return (
                                                        <div
                                                            key={s.id}
                                                            className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2"
                                                        >
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div>
                                                                    <div className="text-xs font-black text-slate-900">
                                                                        {s.studentName}
                                                                    </div>
                                                                    <div className="text-[11px] font-mono text-slate-500">
                                                                        {s.studentIdentifier} •{" "}
                                                                        {s.examCode}
                                                                        {s.sheetBarcode
                                                                            ? ` • ${s.sheetBarcode}`
                                                                            : ""}
                                                                    </div>
                                                                </div>
                                                                <div className="text-right">
                                                                    <div className="text-sm font-black text-primary">
                                                                        {s.rawScore}/{s.totalMarks} (
                                                                        {s.percentage}%)
                                                                    </div>
                                                                    <div className="text-[10px] font-mono text-slate-500">
                                                                        {s.correctCount}C /{" "}
                                                                        {s.wrongCount}W /{" "}
                                                                        {s.blankCount}B •{" "}
                                                                        {s.grade || "-"}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                                    {s.synced ? (
                                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase">
                                                                            <CheckCircle2 className="h-3 w-3" />{" "}
                                                                            Synced
                                                                        </span>
                                                                    ) : (
                                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-black uppercase">
                                                                            <AlertTriangle className="h-3 w-3" />{" "}
                                                                            Pending Upload
                                                                        </span>
                                                                    )}
                                                                    {s.conflictFlagged && (
                                                                        <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-black uppercase">
                                                                            Duplicate Flag
                                                                        </span>
                                                                    )}
                                                                    {s.syncError && !s.synced && (
                                                                        <span className="text-[10px] text-rose-600 font-semibold">
                                                                            {s.syncError}
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                <div className="flex items-center gap-1.5 shrink-0">
                                                                    {matchingExam && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setExpandedSheetId(
                                                                                    isExpanded
                                                                                        ? null
                                                                                        : s.id
                                                                                )
                                                                            }
                                                                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase"
                                                                        >
                                                                            {isExpanded
                                                                                ? "Hide Answers"
                                                                                : "View Answers"}
                                                                        </button>
                                                                    )}

                                                                    <button
                                                                        type="button"
                                                                        onClick={async () => {
                                                                            const updated =
                                                                                await deleteLocalGradedSheet(
                                                                                    examiner.schoolId,
                                                                                    s.id
                                                                                );
                                                                            setSheets(updated);
                                                                        }}
                                                                        aria-label="Remove local record"
                                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                                                    >
                                                                        <Trash2 className="h-3.5 w-3.5" />
                                                                    </button>
                                                                </div>
                                                            </div>

                                                            {isExpanded && matchingExam && (
                                                                <div className="pt-2 border-t border-slate-100">
                                                                    <QuestionAnalysisGrid
                                                                        answers={s.answers}
                                                                        exam={matchingExam}
                                                                        correctCount={s.correctCount}
                                                                        wrongCount={s.wrongCount}
                                                                        blankCount={s.blankCount}
                                                                        invalidCount={s.invalidCount}
                                                                    />
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        );
                                    })()
                                )}
                            </>
                        )}

                        {/* TAB 4: SETTINGS */}
                        {activeTab === "profile" && (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                                <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4">
                                    <div className="flex items-center gap-3.5">
                                        <div className="h-12 w-12 rounded-2xl bg-primary text-white flex items-center justify-center font-black text-lg shrink-0">
                                            {examiner.name?.slice(0, 1).toUpperCase() || "E"}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-sm font-black text-slate-900 truncate">
                                                {examiner.name}
                                            </div>
                                            <div className="text-xs font-mono font-bold text-primary">
                                                {examiner.examinerCode}
                                            </div>
                                            <div className="text-[11px] text-slate-500 truncate">
                                                {examiner.email}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100 text-xs">
                                        <div className="bg-slate-50 p-3 rounded-xl">
                                            <div className="text-[10px] font-bold text-slate-400 uppercase">
                                                School
                                            </div>
                                            <div className="font-bold text-slate-800 mt-0.5 truncate">
                                                {examiner.campusName
                                                    ? examiner.campusName
                                                    : examiner.schoolName}
                                            </div>
                                        </div>
                                        <div className="bg-slate-50 p-3 rounded-xl">
                                            <div className="text-[10px] font-bold text-slate-400 uppercase">
                                                App Version
                                            </div>
                                            <div className="font-mono font-bold text-slate-800 mt-0.5 truncate">
                                                {isDesktopRuntime
                                                    ? `${runtimePlatform === "windows" ? "Windows" : "Desktop"} • v${runtimeVersion}`
                                                    : `Mobile • v${runtimeVersion}`}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    {/* Theme Mode Switcher */}
                                    <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3">
                                        <div>
                                            <div className="text-xs font-black uppercase tracking-wider text-slate-700">
                                                Appearance
                                            </div>
                                            <p className="text-xs text-slate-500 mt-0.5">
                                                Choose Light, Dark, or follow your device&apos;s system setting.
                                            </p>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1.5 rounded-2xl">
                                            {(
                                                [
                                                    { id: "light", label: "Light", icon: Sun },
                                                    { id: "dark", label: "Dark", icon: Moon },
                                                    { id: "system", label: "System", icon: Monitor },
                                                ] as const
                                            ).map((opt) => {
                                                const Icon = opt.icon;
                                                const active = themeMode === opt.id;
                                                return (
                                                    <button
                                                        key={opt.id}
                                                        type="button"
                                                        onClick={() => handleSelectTheme(opt.id)}
                                                        className={`h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${active
                                                            ? "bg-primary text-white shadow-xs"
                                                            : "text-slate-600 hover:bg-white/60"
                                                            }`}
                                                    >
                                                        <Icon className="h-3.5 w-3.5" />
                                                        <span>{opt.label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {IS_DEV_BUILD && (
                                        <DevServerConfig
                                            onServerChanged={() => {
                                                setBannerMsg({
                                                    text: "Server address updated — tap Sync to test.",
                                                    tone: "info",
                                                });
                                            }}
                                        />
                                    )}

                                    <div className="grid sm:grid-cols-2 gap-3">
                                        <button
                                            type="button"
                                            onClick={() => triggerAppUpdateCheck()}
                                            className="h-11 rounded-2xl border border-slate-300 bg-white text-slate-800 text-xs font-bold flex items-center justify-center gap-2"
                                        >
                                            <RefreshCw className="h-4 w-4 text-primary" />
                                            Check for Updates
                                        </button>

                                        <button
                                            type="button"
                                            onClick={onSignOut}
                                            className="h-11 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-black flex items-center justify-center gap-2"
                                        >
                                            <LogOut className="h-4 w-4" />
                                            Sign Out
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </main>
            </div>

            {/* Mobile-First Bottom Navigation Bar */}
            <nav className="lg:hidden bg-white border-t border-slate-200 px-1.5 pt-1.5 grid grid-cols-5 gap-0.5 shrink-0 safe-area-pb">
                {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => setActiveTab(item.id)}
                            className={`relative py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors min-w-0 ${active
                                ? "text-primary bg-slate-100 font-black"
                                : "text-slate-500 font-semibold hover:bg-slate-50"
                                }`}
                        >
                            <div className="relative">
                                <Icon className="h-5 w-5" />
                                {item.badge > 0 && (
                                    <span
                                        className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-black flex items-center justify-center ${item.id === "queue"
                                            ? rejectedSheets.length > 0
                                                ? "bg-rose-600 text-white"
                                                : "bg-amber-400 text-slate-950"
                                            : "bg-primary text-white"
                                            }`}
                                    >
                                        {item.badge}
                                    </span>
                                )}
                            </div>
                            <span className="text-[10px] leading-none truncate max-w-full">
                                {"mobileLabel" in item ? item.mobileLabel : item.label}
                            </span>
                        </button>
                    );
                })}
                <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(true)}
                    className={`relative py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors min-w-0 ${mobileDrawerOpen
                        ? "text-primary bg-slate-100 font-black"
                        : "text-slate-500 font-semibold hover:bg-slate-50"
                        }`}
                >
                    <Menu className="h-5 w-5" />
                    <span className="text-[10px] leading-none truncate max-w-full">Menu</span>
                </button>
            </nav>

            {/* Mobile & Tablet Push-In / Push-Out Menu Dashboard Drawer (matches Admin & Director) */}
            <div
                className={`fixed inset-0 z-50 lg:hidden flex transition-opacity duration-300 ${mobileDrawerOpen
                    ? "opacity-100 pointer-events-auto"
                    : "opacity-0 pointer-events-none"
                    }`}
            >
                <div
                    className="fixed inset-0 bg-slate-950/60"
                    onClick={() => setMobileDrawerOpen(false)}
                />
                <div
                    style={{
                        backgroundColor: primaryHex,
                        color: sidebarInk,
                        borderRight: isDarkTheme ? `1px solid ${borderTone}` : undefined,
                    }}
                    className={`relative z-10 w-64 max-w-[82vw] h-full flex flex-col shadow-2xl transition-transform duration-300 ease-out safe-area-pt safe-area-pb ${mobileDrawerOpen ? "translate-x-0" : "-translate-x-full"
                        }`}
                >
                    <div
                        style={{ borderColor: borderTone }}
                        className="flex h-14 items-center justify-between border-b px-4 shrink-0"
                    >
                        <div className="flex items-center gap-2 min-w-0">
                            <div className="h-7 w-7 omr-brand-badge bg-white rounded-lg p-0.5 flex items-center justify-center shrink-0">
                                <img
                                    src={resolvedSchoolLogo || "/icon.png"}
                                    alt={examiner.schoolName}
                                    className="w-full h-full object-contain"
                                />
                            </div>
                            <span className="text-sm font-black truncate">GenAlpha OMR</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setMobileDrawerOpen(false)}
                            style={{ backgroundColor: surfaceHoverTone }}
                            className="p-1.5 rounded-lg shrink-0"
                            aria-label="Close menu"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-3 space-y-3">
                        <div
                            style={{ borderColor: borderTone }}
                            className="pb-3 px-1 border-b space-y-1.5"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-black uppercase tracking-widest opacity-70">
                                    Examiner Workspace
                                </span>
                                <span
                                    style={{
                                        backgroundColor: surfaceHoverTone,
                                        color: accentTextHex,
                                    }}
                                    className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase"
                                >
                                    {isOnline ? "Online" : "Offline"}
                                </span>
                            </div>
                            <div className="text-xs font-black truncate">
                                {examiner.campusName || examiner.schoolName}
                            </div>
                            <div className="text-[11px] font-semibold opacity-85 truncate">
                                {examiner.name} •{" "}
                                <span style={{ color: accentTextHex }} className="font-mono font-bold">
                                    {examiner.examinerCode}
                                </span>
                            </div>
                        </div>

                        {renderSidebarNavContent(false, () => setMobileDrawerOpen(false))}
                    </div>

                    {renderSidebarFooterActions(false, () => setMobileDrawerOpen(false))}
                </div>
            </div>

            {/* Live Camera Scanner Modal (mobile viewports or explicit desktop fullscreen) */}
            {showCamera &&
                selectedExam &&
                !selectedExamLifecycle?.closed &&
                !showEmbeddedDesktopScanner && (
                    <ScannerCamera
                        isDesktop={isDesktopRuntime || isWideDesktop}
                        expectedExam={buildExpectedExam(selectedExam)}
                        onScanComplete={(res) => {
                            setShowCamera(false);
                            setPendingReviewScan(res);
                        }}
                        onGalleryFiles={(files) => {
                            setShowCamera(false);
                            setGalleryFiles(files);
                        }}
                        onClose={() => setShowCamera(false)}
                    />
                )}

            {/* Gallery Upload (one photo or many) */}
            {galleryFiles && selectedExam && (
                <GalleryBatchScanner
                    files={galleryFiles}
                    exam={selectedExam}
                    expectedExam={buildExpectedExam(selectedExam)}
                    existingSheets={sheets}
                    rejectedSheets={rejectedSheets}
                    onSaveSheet={(params, scan) => saveSheetRecord(params, scan, false)}
                    onClose={handleGalleryClosed}
                />
            )}

            {/* Scan Verification & Edit Modal */}
            {pendingReviewScan && selectedExam && (
                <ScanReviewModal
                    exam={selectedExam}
                    scanResult={pendingReviewScan}
                    existingSheets={sheets}
                    onConfirmSave={handleConfirmReviewSave}
                    onRetake={() => {
                        setPendingReviewScan(null);
                        if (!isWideDesktop) {
                            setShowCamera(true);
                        }
                    }}
                    onCancel={() => setPendingReviewScan(null)}
                />
            )}

            <InAppDocumentViewer document={pdfPreview} onClose={() => setPdfPreview(null)} />
        </div>
    );
}
