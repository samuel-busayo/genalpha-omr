import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    BookOpen,
    Building2,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    Download,
    Eye,
    EyeOff,
    KeyRound,
    LayoutDashboard,
    Loader2,
    Pencil,
    Plus,
    QrCode,
    ScanLine,
    Search,
    Settings,
    Trash2,
    Upload,
    UserCheck,
    Users,
    X,
} from "lucide-react";
import type { AppUserSession } from "../../lib/auth";
import { saveDocumentInSuite } from "../../lib/inAppBrowser";
import { portalFetch } from "../../lib/portalApi";
import { useAppVersion } from "../../lib/useAppVersion";
import {
    buildPortalCacheKey,
    getCachedPortalData,
    setCachedPortalData,
} from "../../lib/portalCache";
import { InAppDocumentViewer, type InAppPdfPreviewPayload } from "../InAppDocumentViewer";
import { triggerAppUpdateCheck } from "../UpdateChecker";
import { UnifiedShellLayout, type ShellNavItem } from "../portal/UnifiedShellLayout";
import { CurriculumSubjectsPanel } from "./CurriculumSubjectsPanel";
import { ExamStudioPanel } from "./ExamStudioPanel";
import {
    OmrExamFormModal,
    type AppExamEditableSource,
    type AppExamFormSubmitPayload,
} from "./OmrExamFormModal";
import { ResultsReviewPanel } from "./ResultsReviewPanel";

interface AdminDashboardProps {
    user: AppUserSession;
    token: string;
    campusOverrideId?: string | null;
    hideTopSafeArea?: boolean;
    onUserUpdated?: (patch: Partial<AppUserSession>) => void;
    onSignOut: () => void;
}

type AdminTab = "overview" | "exams" | "results" | "students" | "academics" | "staff" | "settings";

interface AdminBootstrapPayload {
    overview?: any;
    exams?: any;
    results?: any;
    students?: any;
    academics?: any;
    staff?: any;
}

export function AdminDashboard({
    user,
    token,
    campusOverrideId = null,
    hideTopSafeArea = false,
    onUserUpdated,
    onSignOut,
}: AdminDashboardProps) {
    const campusId = campusOverrideId || user.activeCampusId || user.schoolId;
    const bootstrapCacheKey = buildPortalCacheKey("admin", campusId, "bootstrap");

    const [cachedSeed] = useState<AdminBootstrapPayload | null>(() =>
        getCachedPortalData<AdminBootstrapPayload>(bootstrapCacheKey)
    );

    const [activeTab, setActiveTab] = useState<AdminTab>("overview");
    const [isOnline, setIsOnline] = useState(
        typeof navigator !== "undefined" ? navigator.onLine : true
    );
    const [isSyncing, setIsSyncing] = useState(false);
    const [savingAction, setSavingAction] = useState(false);
    const [banner, setBanner] = useState<{
        text: string;
        tone: "info" | "success" | "warn" | "error";
    } | null>(null);

    const [overview, setOverview] = useState<any>(() => cachedSeed?.overview || null);
    const appVersion = useAppVersion();
    const [examsData, setExamsData] = useState<any>(() => cachedSeed?.exams || null);
    const [resultsData, setResultsData] = useState<any>(() => cachedSeed?.results || null);
    const [studentsData, setStudentsData] = useState<any>(() => cachedSeed?.students || null);
    const [academicsData, setAcademicsData] = useState<any>(() => cachedSeed?.academics || null);
    const [staffData, setStaffData] = useState<any>(() => cachedSeed?.staff || null);

    const [selectedExamDetail, setSelectedExamDetail] = useState<any>(null);
    const [pdfPreview, setPdfPreview] = useState<InAppPdfPreviewPayload | null>(null);

    const [examSearch, setExamSearch] = useState("");
    const [resultsExamFilter, setResultsExamFilter] = useState("");
    const [rejectTarget, setRejectTarget] = useState<{ id: string; studentName: string } | null>(null);
    const [rejectReason, setRejectReason] = useState("");

    const [studentSearch, setStudentSearch] = useState("");
    const [studentClassFilter, setStudentClassFilter] = useState("");
    const csvImportRef = useRef<HTMLInputElement | null>(null);

    const [examModalState, setExamModalState] = useState<{
        open: boolean;
        mode: "create" | "edit" | "duplicate";
        sourceExam?: AppExamEditableSource | null;
    }>({ open: false, mode: "create", sourceExam: null });
    const [examModalError, setExamModalError] = useState<string | null>(null);
    const [studioTabOverride, setStudioTabOverride] = useState<{
        examId: string;
        tab: "answer-key" | "sheet-preview";
        seq: number;
    } | null>(null);

    const [showStudentModal, setShowStudentModal] = useState(false);
    const [studentForm, setStudentForm] = useState({
        id: "",
        fullName: "",
        sex: "Male",
        classId: "",
        classArmId: "",
        admissionNumber: "",
    });

    const [showCreateExaminer, setShowCreateExaminer] = useState(false);
    const [examinerForm, setExaminerForm] = useState({
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        gender: "Male",
        examinerCode: "",
        password: "",
    });
    const [visibleExaminerPasswords, setVisibleExaminerPasswords] = useState<Record<string, boolean>>({});
    const [copiedStaffKey, setCopiedStaffKey] = useState<string | null>(null);
    const [createdExaminerCreds, setCreatedExaminerCreds] = useState<{
        name: string;
        email: string;
        examinerCode: string;
        password: string;
    } | null>(null);

    const [academicSubTab, setAcademicSubTab] = useState<"classes" | "subjects" | "sessions">(
        "classes"
    );
    const [sessionName, setSessionName] = useState("");
    const [termName, setTermName] = useState("");
    const [termSessionId, setTermSessionId] = useState("");
    const [classNameInput, setClassNameInput] = useState("");
    const [classArmsInput, setClassArmsInput] = useState("A, B");

    const [settingsForm, setSettingsForm] = useState(() => ({
        name: cachedSeed?.overview?.school?.name || user.schoolName || "",
        campusName: cachedSeed?.overview?.school?.campusName || user.campusName || "",
        email: cachedSeed?.overview?.school?.email || "",
        phone: cachedSeed?.overview?.school?.phone || "",
        address: cachedSeed?.overview?.school?.address || "",
        slogan: cachedSeed?.overview?.school?.slogan || "",
        themePrimary:
            cachedSeed?.overview?.school?.themePrimary || user.themePrimary || "#141f52",
        themeSecondary:
            cachedSeed?.overview?.school?.themeSecondary || user.themeSecondary || "#FFD700",
        logoUrl: cachedSeed?.overview?.school?.logoUrl || user.schoolLogoUrl || "",
    }));

    const onUserUpdatedRef = useRef(onUserUpdated);
    onUserUpdatedRef.current = onUserUpdated;

    useEffect(() => {
        const up = () => setIsOnline(true);
        const down = () => setIsOnline(false);
        window.addEventListener("online", up);
        window.addEventListener("offline", down);
        return () => {
            window.removeEventListener("online", up);
            window.removeEventListener("offline", down);
        };
    }, []);

    const applyOverviewSnapshot = useCallback(
        (ov: any) => {
            if (!ov) return;
            setOverview(ov);
            if (ov?.school) {
                setSettingsForm({
                    name: ov.school.name || user.schoolName,
                    campusName: ov.school.campusName || "",
                    email: ov.school.email || "",
                    phone: ov.school.phone || "",
                    address: ov.school.address || "",
                    slogan: ov.school.slogan || "",
                    themePrimary: ov.school.themePrimary || "#141f52",
                    themeSecondary: ov.school.themeSecondary || "#FFD700",
                    logoUrl: ov.school.logoUrl || "",
                });
                onUserUpdatedRef.current?.({
                    schoolName: ov.school.name,
                    schoolLogoUrl: ov.school.logoUrl,
                    themePrimary: ov.school.themePrimary,
                    themeSecondary: ov.school.themeSecondary,
                });
            }
        },
        [user.schoolName]
    );

    const persistBootstrapSection = useCallback(
        (patch: Partial<AdminBootstrapPayload>) => {
            const current = getCachedPortalData<AdminBootstrapPayload>(bootstrapCacheKey) || {};
            setCachedPortalData(bootstrapCacheKey, { ...current, ...patch });
        },
        [bootstrapCacheKey]
    );

    /**
     * Single-roundtrip bootstrap fetch (replaces 6 separate serverless + auth DB calls).
     */
    const loadBootstrap = useCallback(
        async (showSpinner = false) => {
            if (showSpinner || !getCachedPortalData(bootstrapCacheKey)) {
                setIsSyncing(true);
            }
            try {
                const res = await portalFetch<AdminBootstrapPayload & { success: boolean }>(
                    "/admin/bootstrap",
                    { token, campusId }
                );
                if (res.overview) applyOverviewSnapshot(res.overview);
                if (res.exams) setExamsData(res.exams);
                if (res.results) setResultsData(res.results);
                if (res.students) setStudentsData(res.students);
                if (res.academics) setAcademicsData(res.academics);
                if (res.staff) setStaffData(res.staff);
                setCachedPortalData(bootstrapCacheKey, {
                    overview: res.overview,
                    exams: res.exams,
                    results: res.results,
                    students: res.students,
                    academics: res.academics,
                    staff: res.staff,
                });
            } catch (err: any) {
                setBanner({
                    text: err?.message || "Could not refresh campus portal data.",
                    tone: "error",
                });
            } finally {
                setIsSyncing(false);
            }
        },
        [token, campusId, bootstrapCacheKey, applyOverviewSnapshot]
    );

    useEffect(() => {
        const cached = getCachedPortalData<AdminBootstrapPayload>(bootstrapCacheKey);
        if (cached) {
            if (cached.overview) applyOverviewSnapshot(cached.overview);
            if (cached.exams) setExamsData(cached.exams);
            if (cached.results) setResultsData(cached.results);
            if (cached.students) setStudentsData(cached.students);
            if (cached.academics) setAcademicsData(cached.academics);
            if (cached.staff) setStaffData(cached.staff);
        }
        loadBootstrap(false);
    }, [bootstrapCacheKey, applyOverviewSnapshot, loadBootstrap]);

    const refreshOverviewOnly = useCallback(async () => {
        const ov = await portalFetch("/admin/overview", { token, campusId });
        applyOverviewSnapshot(ov);
        persistBootstrapSection({ overview: ov });
    }, [token, campusId, applyOverviewSnapshot, persistBootstrapSection]);

    const refreshExamsAndOverview = useCallback(async () => {
        const [ex, ov] = await Promise.all([
            portalFetch("/admin/exams", { token, campusId }),
            portalFetch("/admin/overview", { token, campusId }),
        ]);
        setExamsData(ex);
        applyOverviewSnapshot(ov);
        persistBootstrapSection({ exams: ex, overview: ov });
    }, [token, campusId, applyOverviewSnapshot, persistBootstrapSection]);

    const refreshResultsAndOverview = useCallback(
        async (examIdFilter = resultsExamFilter) => {
            const path = `/admin/results${
                examIdFilter ? `?examId=${encodeURIComponent(examIdFilter)}` : ""
            }`;
            const [res, ov] = await Promise.all([
                portalFetch(path, { token, campusId }),
                portalFetch("/admin/overview", { token, campusId }),
            ]);
            setResultsData(res);
            applyOverviewSnapshot(ov);
            if (!examIdFilter) persistBootstrapSection({ results: res, overview: ov });
            else persistBootstrapSection({ overview: ov });
        },
        [token, campusId, resultsExamFilter, applyOverviewSnapshot, persistBootstrapSection]
    );

    const refreshStudentsAndOverview = useCallback(
        async (qStr = studentSearch, classFilter = studentClassFilter) => {
            const params = new URLSearchParams();
            if (qStr) params.set("q", qStr);
            if (classFilter) params.set("classId", classFilter);
            const path = `/admin/students${params.toString() ? `?${params.toString()}` : ""}`;
            const [stu, ov] = await Promise.all([
                portalFetch(path, { token, campusId }),
                portalFetch("/admin/overview", { token, campusId }),
            ]);
            setStudentsData(stu);
            applyOverviewSnapshot(ov);
            if (!qStr && !classFilter) persistBootstrapSection({ students: stu, overview: ov });
        },
        [token, campusId, studentSearch, studentClassFilter, applyOverviewSnapshot, persistBootstrapSection]
    );

    const refreshAcademicsAndOverview = useCallback(async () => {
        const [aca, ex, ov] = await Promise.all([
            portalFetch("/admin/academics", { token, campusId }),
            portalFetch("/admin/exams", { token, campusId }),
            portalFetch("/admin/overview", { token, campusId }),
        ]);
        setAcademicsData(aca);
        setExamsData(ex);
        applyOverviewSnapshot(ov);
        persistBootstrapSection({ academics: aca, exams: ex, overview: ov });
    }, [token, campusId, applyOverviewSnapshot, persistBootstrapSection]);

    const refreshStaffAndOverview = useCallback(async () => {
        const [stf, ov] = await Promise.all([
            portalFetch("/admin/staff", { token, campusId }),
            portalFetch("/admin/overview", { token, campusId }),
        ]);
        setStaffData(stf);
        applyOverviewSnapshot(ov);
        persistBootstrapSection({ staff: stf, overview: ov });
    }, [token, campusId, applyOverviewSnapshot, persistBootstrapSection]);

    const openExamDetail = useCallback(
        async (examId: string) => {
            const detailCacheKey = buildPortalCacheKey(
                "admin",
                campusId,
                `exam-detail:${examId}`
            );
            const cachedDetail = getCachedPortalData(detailCacheKey);
            if (cachedDetail) {
                setSelectedExamDetail(cachedDetail);
            } else {
                setSavingAction(true);
            }
            try {
                const detail = await portalFetch(`/admin/exams/${encodeURIComponent(examId)}`, {
                    token,
                    campusId,
                });
                setSelectedExamDetail(detail);
                setCachedPortalData(detailCacheKey, detail);
            } catch (err: any) {
                if (!cachedDetail) {
                    setBanner({
                        text: err?.message || "Failed to load exam details.",
                        tone: "error",
                    });
                }
            } finally {
                setSavingAction(false);
            }
        },
        [token, campusId]
    );

    const handleExamModalSubmit = async (payload: AppExamFormSubmitPayload) => {
        setSavingAction(true);
        setExamModalError(null);
        try {
            if (payload.mode === "create") {
                if (!payload.subjectId) {
                    setExamModalError("Please select a subject for the selected class.");
                    setSavingAction(false);
                    return;
                }
                const res = await portalFetch<any>("/admin/exams", {
                    method: "POST",
                    token,
                    campusId,
                    body: payload,
                });
                setExamModalState({ open: false, mode: "create", sourceExam: null });
                setBanner({ text: "New OMR exam created in draft mode.", tone: "success" });
                await refreshExamsAndOverview();
                if (res?.exam?.id) await openExamDetail(res.exam.id);
                return;
            }

            if (payload.mode === "duplicate" && payload.sourceExamId) {
                const res = await portalFetch<any>(
                    `/admin/exams/${encodeURIComponent(payload.sourceExamId)}/duplicate`,
                    {
                        method: "POST",
                        token,
                        campusId,
                        body: payload,
                    }
                );
                setExamModalState({ open: false, mode: "create", sourceExam: null });
                setBanner({
                    text: res?.subjectAutoCreated
                        ? `Duplicated exam cleanly & created "${res.targetSubjectName}" in ${res.targetClassName}. Previewing printable sheet now.`
                        : `Duplicated exam "${res?.exam?.title || payload.title}" cleanly. Ready to print OMR sheets.`,
                    tone: "success",
                });
                if (res?.subjectAutoCreated) {
                    await refreshAcademicsAndOverview();
                } else {
                    await refreshExamsAndOverview();
                }
                if (res?.exam?.id) {
                    setStudioTabOverride({
                        examId: res.exam.id,
                        tab: "sheet-preview",
                        seq: Date.now(),
                    });
                    await openExamDetail(res.exam.id);
                }
                return;
            }

            if (payload.mode === "edit" && payload.sourceExamId) {
                const res = await portalFetch<any>(
                    `/admin/exams/${encodeURIComponent(payload.sourceExamId)}`,
                    {
                        method: "PATCH",
                        token,
                        campusId,
                        body: { action: "update_details", ...payload },
                    }
                );
                setExamModalState({ open: false, mode: "create", sourceExam: null });
                setBanner({
                    text: res?.movedToDraftReason
                        ? `Exam updated. ${res.movedToDraftReason}`
                        : res?.reprintRecommended
                          ? "Exam info & class updated! Switched to Printable Sheet Preview so you can print the updated copy."
                          : "Exam info & settings updated cleanly.",
                    tone: res?.movedToDraftReason ? "warn" : "success",
                });
                if (res?.subjectAutoCreated) {
                    await refreshAcademicsAndOverview();
                } else {
                    await refreshExamsAndOverview();
                }
                if (selectedExamDetail?.exam?.id === payload.sourceExamId) {
                    if (res?.reprintRecommended) {
                        setStudioTabOverride({
                            examId: payload.sourceExamId,
                            tab: "sheet-preview",
                            seq: Date.now(),
                        });
                    }
                    await openExamDetail(payload.sourceExamId);
                }
            }
        } catch (err: any) {
            setExamModalError(err?.message || "Failed to save exam changes.");
        } finally {
            setSavingAction(false);
        }
    };

    const handleDeleteExam = async (examId: string, title: string) => {
        setSavingAction(true);
        try {
            await portalFetch(`/admin/exams/${encodeURIComponent(examId)}`, {
                method: "DELETE",
                token,
                campusId,
            });
            setBanner({ text: `Deleted exam "${title}".`, tone: "success" });
            await refreshExamsAndOverview();
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to delete exam.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handleResultAction = async (body: Record<string, any>, successMsg: string) => {
        setSavingAction(true);
        try {
            await portalFetch("/admin/results", { method: "POST", token, campusId, body });
            setBanner({ text: successMsg, tone: "success" });
            setRejectTarget(null);
            setRejectReason("");
            await refreshResultsAndOverview();
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to update result.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handleExportResultsCsv = async (itemsToExport: any[]) => {
        const lines = [
            "AdmissionNumber,StudentName,ExamCode,ExamTitle,Score,MaxScore,Percentage,Grade,Status",
            ...itemsToExport.map((r: any) =>
                [
                    r.admissionNumber,
                    `"${String(r.studentName || "").replace(/"/g, '""')}"`,
                    r.examCode,
                    `"${String(r.examTitle || "").replace(/"/g, '""')}"`,
                    r.rawScore,
                    r.maxScore,
                    r.percentage,
                    r.grade,
                    r.status,
                ].join(",")
            ),
        ];
        const saved = await saveDocumentInSuite({
            filename: `${user.subdomain || "school"}-omr-results.csv`,
            mimeType: "text/csv",
            text: lines.join("\n"),
        });
        setBanner({ text: `Exported CSV to ${saved.path}`, tone: "success" });
    };

    const handleSaveStudent = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingAction(true);
        try {
            await portalFetch("/admin/students", {
                method: "POST",
                token,
                campusId,
                body: {
                    action: studentForm.id ? "update" : "create",
                    ...studentForm,
                },
            });
            setShowStudentModal(false);
            setStudentForm({
                id: "",
                fullName: "",
                sex: "Male",
                classId: "",
                classArmId: "",
                admissionNumber: "",
            });
            setBanner({ text: "Candidate saved cleanly.", tone: "success" });
            await refreshStudentsAndOverview("", "");
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to save candidate.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handleImportStudentsCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setSavingAction(true);
        try {
            const text = await file.text();
            const rawLines = text
                .replace(/\r\n/g, "\n")
                .replace(/\r/g, "\n")
                .split("\n")
                .map((l) => l.trim())
                .filter(Boolean);
            const fallbackClassId =
                studentClassFilter || studentsData?.classes?.[0]?.id || "";
            const rows: any[] = [];
            rawLines.forEach((line, idx) => {
                const cols = line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
                if (idx === 0 && /full.?name|student/i.test(cols.join(" "))) return;
                if (!cols[0]) return;
                // Format supported: FullName, AdmissionNumber?, Sex?, ClassName?, ArmName?
                rows.push({
                    fullName: cols[0],
                    admissionNumber: cols[1] || undefined,
                    sex: cols[2] || "Male",
                    className: cols[3] || undefined,
                    armName: cols[4] || undefined,
                    ...(cols[3] ? {} : { classId: fallbackClassId }),
                });
            });
            if (rows.length === 0) {
                throw new Error(
                    "No valid student rows found. Expected CSV columns: FullName, AdmissionNumber, Sex, Class, Arm."
                );
            }
            const res = await portalFetch<any>("/admin/students", {
                method: "POST",
                token,
                campusId,
                body: { action: "bulk_create", rows },
            });
            setBanner({
                text: `Imported ${res.countSucceeded || 0} candidate(s)${
                    res.countFailed ? ` (${res.countFailed} skipped)` : ""
                }.`,
                tone: res.countFailed ? "warn" : "success",
            });
            await refreshStudentsAndOverview("", "");
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to import students CSV.", tone: "error" });
        } finally {
            setSavingAction(false);
            if (csvImportRef.current) csvImportRef.current.value = "";
        }
    };

    const handleExportStudentsCsv = async (list: any[]) => {
        const lines = [
            "AdmissionNumber,FullName,Sex,Class,Arm,Status",
            ...list.map((s: any) =>
                [
                    s.admissionNumber,
                    `"${String(s.fullName || "").replace(/"/g, '""')}"`,
                    s.sex,
                    `"${s.className || ""}"`,
                    `"${s.classArmName || ""}"`,
                    s.status,
                ].join(",")
            ),
        ];
        const saved = await saveDocumentInSuite({
            filename: `${user.subdomain || "school"}-candidates.csv`,
            mimeType: "text/csv",
            text: lines.join("\n"),
        });
        setBanner({ text: `Saved candidate roster to ${saved.path}`, tone: "success" });
    };

    const handleAcademicAction = async (body: Record<string, any>, msg: string) => {
        setSavingAction(true);
        try {
            await portalFetch("/admin/academics", { method: "POST", token, campusId, body });
            setBanner({ text: msg, tone: "success" });
            setSessionName("");
            setTermName("");
            setClassNameInput("");
            await refreshAcademicsAndOverview();
        } catch (err: any) {
            setBanner({ text: err?.message || "Academic update failed.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const copyStaffValue = (value: string, key: string) => {
        navigator.clipboard?.writeText(value).catch(() => {});
        setCopiedStaffKey(key);
        setTimeout(() => setCopiedStaffKey((prev) => (prev === key ? null : prev)), 2000);
    };

    const handleCreateExaminer = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingAction(true);
        try {
            const res = await portalFetch<any>("/admin/staff", {
                method: "POST",
                token,
                campusId,
                body: { action: "create_examiner", ...examinerForm },
            });
            setExaminerForm({
                firstName: "",
                lastName: "",
                email: "",
                phone: "",
                gender: "Male",
                examinerCode: "",
                password: "",
            });
            if (res.examiner) {
                setCreatedExaminerCreds({
                    name: res.examiner.name,
                    email: res.examiner.email,
                    examinerCode: res.examiner.examinerCode,
                    password: res.examiner.generatedPassword,
                });
            } else {
                setShowCreateExaminer(false);
            }
            setBanner({
                text: `Examiner ${res.examiner?.examinerCode} created! Temp Password: ${res.examiner?.generatedPassword}`,
                tone: "success",
            });
            await refreshStaffAndOverview();
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to create examiner.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const filteredStudents = useMemo(() => {
        const list: any[] = studentsData?.students || [];
        const q = studentSearch.trim().toLowerCase();
        return list.filter((s) => {
            if (studentClassFilter && s.classId !== studentClassFilter) return false;
            if (q) {
                return (
                    String(s.fullName || "").toLowerCase().includes(q) ||
                    String(s.admissionNumber || "").toLowerCase().includes(q)
                );
            }
            return true;
        });
    }, [studentsData?.students, studentSearch, studentClassFilter]);

    const filteredExams = useMemo(() => {
        const list: any[] = examsData?.exams || [];
        const q = examSearch.trim().toLowerCase();
        if (!q) return list;
        return list.filter((e) =>
            `${e.title} ${e.examCode} ${e.subjectName} ${e.className}`
                .toLowerCase()
                .includes(q)
        );
    }, [examsData?.exams, examSearch]);

    const navItems: ShellNavItem[] = useMemo(
        () => [
            { id: "overview", label: "Dashboard", shortLabel: "Home", icon: LayoutDashboard },
            {
                id: "group-personnel",
                label: "School Personnel",
                shortLabel: "Students",
                icon: Users,
                children: [
                    { id: "students", label: "Students Registry" },
                    { id: "staff", label: "Examiners & Admins" },
                ],
            },
            {
                id: "group-omr",
                label: "OMR Examination Hub",
                shortLabel: "Exams",
                icon: ScanLine,
                badge:
                    (overview?.kpis?.flaggedResultsCount || 0) +
                    (overview?.kpis?.openConflictsCount || 0),
                children: [
                    { id: "exams", label: "OMR Exams & Sheets" },
                    {
                        id: "results",
                        label: "Exam Results & Review",
                        badge:
                            (overview?.kpis?.flaggedResultsCount || 0) +
                            (overview?.kpis?.openConflictsCount || 0),
                    },
                ],
            },
            {
                id: "group-academics",
                label: "Academic Structure",
                shortLabel: "Academics",
                icon: BookOpen,
                children: [{ id: "academics", label: "Classes, Subjects & Terms" }],
            },
            {
                id: "group-config",
                label: "School Config",
                shortLabel: "Settings",
                icon: Settings,
                children: [{ id: "settings", label: "School Info & Branding" }],
            },
        ],
        [overview?.kpis?.flaggedResultsCount, overview?.kpis?.openConflictsCount]
    );

    const kpis = overview?.kpis || {
        studentsCount: 0,
        examinersCount: 0,
        classesCount: 0,
        subjectsCount: 0,
        examsCount: 0,
        publishedExamsCount: 0,
        openConflictsCount: 0,
        flaggedResultsCount: 0,
        rejectedResultsCount: 0,
    };

    return (
        <UnifiedShellLayout
            user={user}
            roleLabel="Campus Admin"
            navItems={navItems}
            activeTab={activeTab}
            onSelectTab={(t) => {
                setActiveTab(t as AdminTab);
                if (t !== "exams") setSelectedExamDetail(null);
            }}
            isOnline={isOnline}
            isSyncing={isSyncing}
            onRefresh={() => loadBootstrap(true)}
            onSignOut={onSignOut}
            banner={banner}
            onDismissBanner={() => setBanner(null)}
            hideTopSafeArea={hideTopSafeArea}
        >
            {/* OVERVIEW */}
            {activeTab === "overview" && (
                <div className="space-y-6">
                    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <LayoutDashboard className="h-3 w-3" /> Campus Operations
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                                Welcome back, {user.name}
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-500 font-medium">
                                Manage examinations, answer keys, OMR answer sheets, and campus records in one place.
                            </p>
                        </div>
                        {overview?.activeSession && (
                            <span className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold shrink-0 self-start sm:self-center">
                                {overview.activeSession.name} •{" "}
                                {overview.activeSession.activeTerm?.name || "No Active Term"}
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                        {[
                            {
                                label: "Total Candidates",
                                value: kpis.studentsCount,
                                sub: `${kpis.classesCount} active classes`,
                            },
                            {
                                label: "OMR Examiners",
                                value: kpis.examinersCount,
                                sub: "Authorized Scanners",
                            },
                            {
                                label: "OMR Exams",
                                value: kpis.examsCount,
                                sub: `${kpis.publishedExamsCount} published`,
                            },
                            {
                                label: "Needs Review",
                                value: kpis.flaggedResultsCount + kpis.openConflictsCount,
                                sub: `${kpis.rejectedResultsCount} sent for re-scan`,
                            },
                        ].map((card) => (
                            <div
                                key={card.label}
                                className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs"
                            >
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                    {card.label}
                                </p>
                                <p className="text-2xl font-black text-slate-900 mt-1">
                                    {card.value}
                                </p>
                                <p className="text-[11px] text-slate-500 mt-0.5">{card.sub}</p>
                            </div>
                        ))}
                    </div>

                    <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-xs space-y-3">
                        <h3 className="text-sm font-black text-slate-900">
                            Campus Readiness Checklist
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                            {[
                                {
                                    label: "1. Configure Academics",
                                    ok: overview?.checklist?.hasAcademicSetup,
                                    tab: "academics" as AdminTab,
                                },
                                {
                                    label: "2. Enroll Candidates",
                                    ok: overview?.checklist?.hasStudents,
                                    tab: "students" as AdminTab,
                                },
                                {
                                    label: "3. Add Examiners",
                                    ok: overview?.checklist?.hasExaminers,
                                    tab: "staff" as AdminTab,
                                },
                                {
                                    label: "4. Publish OMR Exam",
                                    ok: overview?.checklist?.hasPublishedExam,
                                    tab: "exams" as AdminTab,
                                },
                            ].map((step) => (
                                <button
                                    key={step.label}
                                    type="button"
                                    onClick={() => setActiveTab(step.tab)}
                                    className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 text-left text-xs font-bold transition ${
                                        step.ok
                                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                                            : "bg-slate-50 border-slate-200 text-slate-700 hover:border-primary"
                                    }`}
                                >
                                    <span>{step.label}</span>
                                    <CheckCircle2
                                        className={`h-4 w-4 shrink-0 ${
                                            step.ok ? "text-emerald-600" : "text-slate-300"
                                        }`}
                                    />
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-black text-slate-900">Recent OMR Exams</h3>
                            <button
                                type="button"
                                onClick={() => setActiveTab("exams")}
                                className="text-xs font-bold text-primary hover:underline"
                            >
                                View All Exams
                            </button>
                        </div>
                        {(overview?.recentExams || []).length === 0 ? (
                            <p className="text-xs text-slate-500 py-4 text-center">
                                No examinations created yet.
                            </p>
                        ) : (
                            <div className="divide-y divide-slate-100">
                                {(overview?.recentExams || []).slice(0, 5).map((ex: any) => (
                                    <div
                                        key={ex.id}
                                        className="py-3 flex items-center justify-between gap-3"
                                    >
                                        <div className="min-w-0">
                                            <p className="text-xs font-extrabold text-slate-900 truncate">
                                                {ex.title}
                                            </p>
                                            <p className="text-[11px] text-slate-500">
                                                {ex.examCode} • {ex.className} {ex.subjectName} •{" "}
                                                {ex.totalQuestions}Q
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setActiveTab("exams");
                                                openExamDetail(ex.id);
                                            }}
                                            className="rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-800 shrink-0"
                                        >
                                            Open Studio
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* OMR EXAMS & STUDIO */}
            {activeTab === "exams" &&
                (selectedExamDetail?.exam ? (
                    <ExamStudioPanel
                        detail={selectedExamDetail}
                        schoolNameFallback={user.schoolName}
                        token={token}
                        campusId={campusId}
                        savingAction={savingAction}
                        otherExams={examsData?.exams || []}
                        studioTabOverride={studioTabOverride}
                        onEditExam={(ex) => {
                            setExamModalError(null);
                            setExamModalState({
                                open: true,
                                mode: "edit",
                                sourceExam: ex,
                            });
                        }}
                        onDuplicateExam={(ex) => {
                            setExamModalError(null);
                            setExamModalState({
                                open: true,
                                mode: "duplicate",
                                sourceExam: ex,
                            });
                        }}
                        onBack={() => setSelectedExamDetail(null)}
                        onDetailChange={setSelectedExamDetail}
                        onRefreshExam={openExamDetail}
                        onRefreshAfterMutation={refreshExamsAndOverview}
                        onOpenPdfViewer={setPdfPreview}
                        onBanner={setBanner}
                    />
                ) : (
                    <div className="space-y-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                            <div className="space-y-1">
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    <ScanLine className="h-3 w-3" /> Exam Creation &amp; Sheets
                                </div>
                                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                                    OMR Examinations
                                </h2>
                                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                                    Create or duplicate exams across classes, upload bulk answer keys, preview printable OMR sheets, and publish packages for Examiners.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setExamModalError(null);
                                    setExamModalState({
                                        open: true,
                                        mode: "create",
                                        sourceExam: null,
                                    });
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 h-10 text-xs font-black text-white shadow-xs shrink-0 self-start sm:self-center"
                            >
                                <Plus className="h-4 w-4" /> Create OMR Exam
                            </button>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="relative flex-1 max-w-md">
                                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    placeholder="Search by exam title, code, subject, or class..."
                                    value={examSearch}
                                    onChange={(e) => setExamSearch(e.target.value)}
                                    className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                                />
                            </div>
                            <span className="text-xs font-bold text-slate-500">
                                Total Exams:{" "}
                                <strong className="text-slate-900">{filteredExams.length}</strong>
                            </span>
                        </div>

                        {filteredExams.length === 0 ? (
                            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-2.5 shadow-xs">
                                <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                                    <ScanLine className="h-6 w-6" />
                                </div>
                                <h3 className="text-sm font-black text-slate-900">
                                    No OMR Examinations Found
                                </h3>
                                <p className="text-xs text-slate-500 max-w-md mx-auto">
                                    Create an OMR examination to configure its answer key, preview printable bubble sheets, and publish it for scanning.
                                </p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {filteredExams.map((e: any) => (
                                    <div
                                        key={e.id}
                                        className="rounded-3xl bg-white border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between"
                                    >
                                        <div className="p-5 bg-slate-50/50 border-b border-slate-100 space-y-2">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                        {e.examCode}
                                                    </span>
                                                    <span
                                                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase inline-flex items-center gap-1 ${
                                                            e.status === "PUBLISHED" ||
                                                            e.status === "COMPLETED"
                                                                ? "bg-emerald-100 text-emerald-800"
                                                                : "bg-amber-100 text-amber-800"
                                                        }`}
                                                    >
                                                        {e.status === "PUBLISHED" ||
                                                        e.status === "COMPLETED" ? (
                                                            <CheckCircle2 className="h-3 w-3" />
                                                        ) : (
                                                            <Clock className="h-3 w-3" />
                                                        )}
                                                        {e.status}
                                                    </span>
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200 inline-flex items-center gap-1">
                                                        <QrCode className="h-2.5 w-2.5" />
                                                        {e.markingMode}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setExamModalError(null);
                                                            setExamModalState({
                                                                open: true,
                                                                mode: "duplicate",
                                                                sourceExam: e,
                                                            });
                                                        }}
                                                        className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50"
                                                        title="Duplicate Exam for Another Class / Batch"
                                                    >
                                                        <Copy className="h-4 w-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setExamModalError(null);
                                                            setExamModalState({
                                                                open: true,
                                                                mode: "edit",
                                                                sourceExam: e,
                                                            });
                                                        }}
                                                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
                                                        title="Edit Exam Info & Class"
                                                    >
                                                        <Pencil className="h-4 w-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteExam(e.id, e.title)}
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                                        title="Delete Exam"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                </div>
                                            </div>

                                            <h3 className="text-base font-black text-slate-900">
                                                {e.title}
                                            </h3>
                                            <p className="text-xs text-slate-600 font-medium">
                                                {e.subjectName} • {e.className}{" "}
                                                {e.classArmName ? `(${e.classArmName})` : ""}
                                            </p>
                                            <p className="text-[11px] text-slate-500">
                                                Answer Key: {e.answerKeyConfiguredCount}/
                                                {e.totalQuestions} • Graded Sheets: {e.resultsCount}
                                            </p>
                                        </div>

                                        <div className="p-4 flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setExamModalError(null);
                                                    setExamModalState({
                                                        open: true,
                                                        mode: "duplicate",
                                                        sourceExam: e,
                                                    });
                                                }}
                                                className="rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 h-10 px-3 text-xs font-black inline-flex items-center gap-1 shrink-0"
                                            >
                                                <Copy className="h-3.5 w-3.5" /> Duplicate
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openExamDetail(e.id)}
                                                className="flex-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white h-10 text-xs font-black"
                                            >
                                                Open Studio &amp; Sheets
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ))}

            {/* RESULTS */}
            {activeTab === "results" && (
                <ResultsReviewPanel
                    resultsData={resultsData}
                    examFilter={resultsExamFilter}
                    onExamFilterChange={(exId) => {
                        setResultsExamFilter(exId);
                        refreshResultsAndOverview(exId).catch(() => {});
                    }}
                    savingAction={savingAction}
                    onExportCsv={handleExportResultsCsv}
                    onResultAction={handleResultAction}
                    onRejectRequest={setRejectTarget}
                />
            )}

            {/* STUDENTS REGISTRY */}
            {activeTab === "students" && (
                <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <Users className="h-3 w-3" /> Candidate Directory
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                                Students Registry ({filteredStudents.length})
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-500 font-medium">
                                Enroll students individually or bulk-import via CSV for automatic OMR sheet personalization.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <input
                                ref={csvImportRef}
                                type="file"
                                accept=".csv,.txt"
                                onChange={handleImportStudentsCsv}
                                className="hidden"
                            />
                            <button
                                type="button"
                                onClick={() => csvImportRef.current?.click()}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 h-10 text-xs font-bold text-slate-700"
                            >
                                <Upload className="h-3.5 w-3.5 text-primary" /> Import CSV
                            </button>
                            <button
                                type="button"
                                disabled={filteredStudents.length === 0}
                                onClick={() => handleExportStudentsCsv(filteredStudents)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 px-3.5 h-10 text-xs font-bold text-slate-700"
                            >
                                <Download className="h-3.5 w-3.5 text-primary" /> Export CSV
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setStudentForm({
                                        id: "",
                                        fullName: "",
                                        sex: "Male",
                                        classId: studentsData?.classes?.[0]?.id || "",
                                        classArmId: "",
                                        admissionNumber: "",
                                    });
                                    setShowStudentModal(true);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 h-10 text-xs font-black text-white shadow-xs"
                            >
                                <Plus className="h-4 w-4" /> Add Candidate
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-7 relative">
                            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={studentSearch}
                                onChange={(e) => setStudentSearch(e.target.value)}
                                placeholder="Search by candidate name or admission number..."
                                className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                            />
                        </div>
                        <div className="sm:col-span-5">
                            <select
                                value={studentClassFilter}
                                onChange={(e) => setStudentClassFilter(e.target.value)}
                                className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
                            >
                                <option value="">All Classes</option>
                                {(studentsData?.classes || []).map((c: any) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {filteredStudents.length === 0 ? (
                        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-2.5 shadow-xs">
                            <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                                <Users className="h-6 w-6" />
                            </div>
                            <h3 className="text-sm font-black text-slate-900">No Candidates Found</h3>
                            <p className="text-xs text-slate-500 max-w-md mx-auto">
                                Add students individually or upload a CSV file (`FullName, AdmissionNumber, Sex`) to populate your roster.
                            </p>
                        </div>
                    ) : (
                        <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-xs">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                                        <tr>
                                            <th className="px-5 py-3">Candidate ID</th>
                                            <th className="px-4 py-3">Full Name</th>
                                            <th className="px-4 py-3">Class / Arm</th>
                                            <th className="px-4 py-3">Sex</th>
                                            <th className="px-5 py-3 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredStudents.map((s: any) => (
                                            <tr key={s.id} className="hover:bg-slate-50/70">
                                                <td className="px-5 py-3 font-mono font-bold text-primary">
                                                    {s.admissionNumber}
                                                </td>
                                                <td className="px-4 py-3 font-extrabold text-slate-900">
                                                    {s.fullName}
                                                </td>
                                                <td className="px-4 py-3 text-slate-600">
                                                    {s.className} {s.classArmName || ""}
                                                </td>
                                                <td className="px-4 py-3">{s.sex}</td>
                                                <td className="px-5 py-3 text-right">
                                                    <div className="inline-flex items-center gap-2.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setStudentForm({
                                                                    id: s.id,
                                                                    fullName: s.fullName,
                                                                    sex: s.sex,
                                                                    classId: s.classId,
                                                                    classArmId: s.classArmId || "",
                                                                    admissionNumber: s.admissionNumber,
                                                                });
                                                                setShowStudentModal(true);
                                                            }}
                                                            className="text-xs font-bold text-primary hover:underline"
                                                        >
                                                            Edit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                portalFetch("/admin/students", {
                                                                    method: "POST",
                                                                    token,
                                                                    campusId,
                                                                    body: { action: "delete", id: s.id },
                                                                }).then(() =>
                                                                    refreshStudentsAndOverview()
                                                                )
                                                            }
                                                            className="text-rose-600 hover:text-rose-800"
                                                            aria-label="Delete candidate"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ACADEMICS (CLASSES, SUBJECTS, SESSIONS) */}
            {activeTab === "academics" && (
                <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <BookOpen className="h-3 w-3" /> Academic Setup
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                                Classes, Subjects &amp; Sessions
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-500 font-medium">
                                Organize classes and arms, batch-configure curriculum subjects, and control active sessions &amp; terms.
                            </p>
                        </div>

                        <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200 shrink-0 self-start sm:self-center">
                            {(
                                [
                                    ["classes", "Classes & Arms"],
                                    ["subjects", "Subjects"],
                                    ["sessions", "Sessions & Terms"],
                                ] as const
                            ).map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    onClick={() => setAcademicSubTab(key)}
                                    className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all ${
                                        academicSubTab === key
                                            ? "bg-primary text-white shadow-xs"
                                            : "text-slate-600 hover:text-slate-900"
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {academicSubTab === "classes" && (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 h-fit shadow-xs">
                                <h3 className="text-xs font-black uppercase text-slate-700">
                                    Add Class &amp; Arms
                                </h3>
                                <input
                                    type="text"
                                    placeholder="Class Name (e.g. SS 3)"
                                    value={classNameInput}
                                    onChange={(e) => setClassNameInput(e.target.value)}
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                                <input
                                    type="text"
                                    placeholder="Arms comma-separated (e.g. A, B)"
                                    value={classArmsInput}
                                    onChange={(e) => setClassArmsInput(e.target.value)}
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                                <button
                                    type="button"
                                    disabled={savingAction || !classNameInput.trim()}
                                    onClick={() =>
                                        handleAcademicAction(
                                            {
                                                action: "create_class",
                                                name: classNameInput,
                                                arms: classArmsInput
                                                    .split(",")
                                                    .map((s) => s.trim())
                                                    .filter(Boolean),
                                            },
                                            "Class created."
                                        )
                                    }
                                    className="w-full h-10 rounded-xl bg-primary text-white text-xs font-black disabled:opacity-50"
                                >
                                    Save Class
                                </button>
                            </div>
                            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {(academicsData?.classes || []).length === 0 ? (
                                    <div className="sm:col-span-2 bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
                                        No classes configured yet. Add your first class on the left.
                                    </div>
                                ) : (
                                    (academicsData?.classes || []).map((c: any) => (
                                        <div
                                            key={c.id}
                                            className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2 shadow-xs"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <h4 className="text-sm font-black text-slate-900">
                                                    {c.name}
                                                </h4>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[11px] font-bold text-slate-500">
                                                        {c.studentsCount} students
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleAcademicAction(
                                                                { action: "delete_class", id: c.id },
                                                                `Deleted class ${c.name}.`
                                                            )
                                                        }
                                                        className="text-slate-400 hover:text-rose-600"
                                                        aria-label="Delete class"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {(c.arms || []).map((a: any) => (
                                                    <span
                                                        key={a.id}
                                                        className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[10px] font-bold"
                                                    >
                                                        Arm {a.name}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {academicSubTab === "subjects" && (
                        <CurriculumSubjectsPanel
                            subjects={academicsData?.subjects || []}
                            classes={academicsData?.classes || []}
                            token={token}
                            campusId={campusId}
                            onRefreshAcademics={refreshAcademicsAndOverview}
                            onBanner={setBanner}
                        />
                    )}

                    {academicSubTab === "sessions" && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-xs">
                                <h3 className="text-xs font-black uppercase text-slate-700">
                                    New Academic Session
                                </h3>
                                <input
                                    type="text"
                                    placeholder="e.g. 2026/2027"
                                    value={sessionName}
                                    onChange={(e) => setSessionName(e.target.value)}
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                                <button
                                    type="button"
                                    disabled={savingAction || !sessionName.trim()}
                                    onClick={() =>
                                        handleAcademicAction(
                                            {
                                                action: "create_session",
                                                name: sessionName,
                                                isActive: true,
                                            },
                                            "Session created and activated."
                                        )
                                    }
                                    className="w-full h-10 rounded-xl bg-primary text-white text-xs font-black disabled:opacity-50"
                                >
                                    Create &amp; Set Active Session
                                </button>
                                <div className="pt-2 space-y-2">
                                    {(academicsData?.sessions || []).map((ses: any) => (
                                        <div
                                            key={ses.id}
                                            className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2"
                                        >
                                            <div>
                                                <p className="text-xs font-black">{ses.name}</p>
                                                <p className="text-[10px] text-slate-500">
                                                    Terms:{" "}
                                                    {(ses.terms || [])
                                                        .map(
                                                            (t: any) =>
                                                                `${t.name}${
                                                                    t.isActive ? " (Active)" : ""
                                                                }`
                                                        )
                                                        .join(", ") || "None"}
                                                </p>
                                            </div>
                                            {!ses.isActive && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleAcademicAction(
                                                            {
                                                                action: "activate_session",
                                                                id: ses.id,
                                                            },
                                                            "Active session switched."
                                                        )
                                                    }
                                                    className="text-xs font-bold text-primary hover:underline"
                                                >
                                                    Activate
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 h-fit shadow-xs">
                                <h3 className="text-xs font-black uppercase text-slate-700">
                                    Add Academic Term
                                </h3>
                                <select
                                    value={termSessionId || academicsData?.sessions?.[0]?.id || ""}
                                    onChange={(e) => setTermSessionId(e.target.value)}
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                                >
                                    {(academicsData?.sessions || []).map((ses: any) => (
                                        <option key={ses.id} value={ses.id}>
                                            {ses.name}
                                        </option>
                                    ))}
                                </select>
                                <input
                                    type="text"
                                    placeholder="Term Name (e.g. Second Term)"
                                    value={termName}
                                    onChange={(e) => setTermName(e.target.value)}
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                                <button
                                    type="button"
                                    disabled={savingAction || !termName.trim()}
                                    onClick={() =>
                                        handleAcademicAction(
                                            {
                                                action: "create_term",
                                                name: termName,
                                                sessionId:
                                                    termSessionId ||
                                                    academicsData?.sessions?.[0]?.id,
                                                isActive: true,
                                            },
                                            "Term created & set active."
                                        )
                                    }
                                    className="w-full h-10 rounded-xl bg-slate-900 text-white text-xs font-black disabled:opacity-50"
                                >
                                    Add &amp; Activate Term
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* STAFF / EXAMINERS */}
            {activeTab === "staff" && (
                <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <UserCheck className="h-3 w-3" /> Authorized Scanners
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                                OMR Examiners ({staffData?.examiners?.length || 0})
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-500 font-medium">
                                Provision examiner access codes, reset temporary passwords, and manage active credentials.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowCreateExaminer(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 h-10 text-xs font-black text-white shadow-xs shrink-0 self-start sm:self-center"
                        >
                            <Plus className="h-4 w-4" /> Enroll Examiner
                        </button>
                    </div>

                    {(staffData?.examiners || []).length === 0 ? (
                        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-2.5 shadow-xs">
                            <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                                <UserCheck className="h-6 w-6" />
                            </div>
                            <h3 className="text-sm font-black text-slate-900">
                                No Examiners Enrolled Yet
                            </h3>
                            <p className="text-xs text-slate-500 max-w-md mx-auto">
                                Enroll your invigilators or examiners so they can sign in and scan printed OMR answer sheets.
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                            {(staffData?.examiners || []).map((ex: any) => {
                                const isPwdVisible = Boolean(visibleExaminerPasswords[ex.id]);
                                return (
                                    <div
                                        key={ex.id}
                                        className="rounded-3xl bg-white border border-slate-200 p-5 space-y-3 shadow-xs"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-sm font-black text-slate-900 truncate">
                                                    {ex.name}
                                                </p>
                                                <p className="text-xs text-slate-500 truncate">
                                                    {ex.email}
                                                </p>
                                                {ex.phone && (
                                                    <p className="text-[11px] text-slate-400 truncate">
                                                        {ex.phone}
                                                    </p>
                                                )}
                                            </div>
                                            <span
                                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                                                    ex.isActive
                                                        ? "bg-emerald-100 text-emerald-800"
                                                        : "bg-slate-200 text-slate-600"
                                                }`}
                                            >
                                                {ex.isActive ? "Active" : "Inactive"}
                                            </span>
                                        </div>

                                        <div className="space-y-2 rounded-2xl bg-slate-50 border border-slate-100 p-3 text-xs">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                                    App ID
                                                </span>
                                                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono font-bold text-[11px]">
                                                    <span>{ex.examinerCode}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            copyStaffValue(ex.examinerCode, `code-${ex.id}`)
                                                        }
                                                        className="text-indigo-500 hover:text-indigo-800"
                                                        title="Copy Examiner Code"
                                                    >
                                                        {copiedStaffKey === `code-${ex.id}` ? (
                                                            <Check className="h-3 w-3 text-emerald-600" />
                                                        ) : (
                                                            <Copy className="h-3 w-3" />
                                                        )}
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                                    App Password
                                                </span>
                                                {ex.revealedPassword ? (
                                                    <div className="inline-flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-slate-200 font-mono text-[11px] font-bold text-slate-800">
                                                        <span>
                                                            {isPwdVisible
                                                                ? ex.revealedPassword
                                                                : "••••••••••"}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setVisibleExaminerPasswords((prev) => ({
                                                                    ...prev,
                                                                    [ex.id]: !prev[ex.id],
                                                                }))
                                                            }
                                                            className="text-slate-500 hover:text-slate-900"
                                                            title={isPwdVisible ? "Hide Password" : "Reveal Password"}
                                                        >
                                                            {isPwdVisible ? (
                                                                <EyeOff className="h-3.5 w-3.5" />
                                                            ) : (
                                                                <Eye className="h-3.5 w-3.5" />
                                                            )}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                copyStaffValue(
                                                                    ex.revealedPassword,
                                                                    `pwd-${ex.id}`
                                                                )
                                                            }
                                                            className="text-slate-500 hover:text-slate-900"
                                                            title="Copy Password"
                                                        >
                                                            {copiedStaffKey === `pwd-${ex.id}` ? (
                                                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                            ) : (
                                                                <Copy className="h-3.5 w-3.5" />
                                                            )}
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <span className="text-[11px] text-slate-400 italic">
                                                        Encrypted (Reset to reveal)
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={savingAction}
                                                    onClick={() =>
                                                        portalFetch("/admin/staff", {
                                                            method: "POST",
                                                            token,
                                                            campusId,
                                                            body: {
                                                                action: "toggle_active",
                                                                userId: ex.userId,
                                                            },
                                                        }).then(refreshStaffAndOverview)
                                                    }
                                                    className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold hover:bg-slate-50"
                                                >
                                                    {ex.isActive ? "Deactivate" : "Activate"}
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={savingAction}
                                                    onClick={async () => {
                                                        setSavingAction(true);
                                                        try {
                                                            const r = await portalFetch<any>(
                                                                "/admin/staff",
                                                                {
                                                                    method: "POST",
                                                                    token,
                                                                    campusId,
                                                                    body: {
                                                                        action: "reset_password",
                                                                        userId: ex.userId,
                                                                    },
                                                                }
                                                            );
                                                            setVisibleExaminerPasswords((prev) => ({
                                                                ...prev,
                                                                [ex.id]: true,
                                                            }));
                                                            setBanner({
                                                                text: `New password for ${ex.name}: ${r.newPassword}`,
                                                                tone: "success",
                                                            });
                                                            await refreshStaffAndOverview();
                                                        } catch (err: any) {
                                                            setBanner({
                                                                text:
                                                                    err?.message ||
                                                                    "Failed to reset password.",
                                                                tone: "error",
                                                            });
                                                        } finally {
                                                            setSavingAction(false);
                                                        }
                                                    }}
                                                    className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-800"
                                                >
                                                    <KeyRound className="h-3 w-3" /> Reset Key
                                                </button>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={savingAction}
                                                onClick={async () => {
                                                    if (!confirm(`Remove examiner "${ex.name}"?`)) return;
                                                    setSavingAction(true);
                                                    try {
                                                        await portalFetch("/admin/staff", {
                                                            method: "POST",
                                                            token,
                                                            campusId,
                                                            body: {
                                                                action: "delete_examiner",
                                                                userId: ex.userId,
                                                            },
                                                        });
                                                        setBanner({
                                                            text: `Removed examiner ${ex.name}.`,
                                                            tone: "success",
                                                        });
                                                        await refreshStaffAndOverview();
                                                    } catch (err: any) {
                                                        setBanner({
                                                            text:
                                                                err?.message ||
                                                                "Failed to remove examiner.",
                                                            tone: "error",
                                                        });
                                                    } finally {
                                                        setSavingAction(false);
                                                    }
                                                }}
                                                title="Remove Examiner"
                                                className="rounded-xl p-1.5 text-rose-600 hover:bg-rose-50"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* SCHOOL SETTINGS & BRANDING */}
            {activeTab === "settings" && (
                <div className="space-y-5">
                    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                            <Building2 className="h-3 w-3" /> School Profile
                        </div>
                        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
                            School Information &amp; Sheet Branding
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
                            Details configured here personalize your portal sidebar and printed A4 OMR answer sheets.
                        </p>
                    </div>

                    <form
                        onSubmit={async (e) => {
                            e.preventDefault();
                            setSavingAction(true);
                            try {
                                await portalFetch("/admin/settings", {
                                    method: "PATCH",
                                    token,
                                    campusId,
                                    body: settingsForm,
                                });
                                setBanner({ text: "School settings saved cleanly.", tone: "success" });
                                await refreshOverviewOnly();
                            } catch (err: any) {
                                setBanner({
                                    text: err?.message || "Failed to save settings.",
                                    tone: "error",
                                });
                            } finally {
                                setSavingAction(false);
                            }
                        }}
                        className="rounded-3xl bg-white border border-slate-200 p-6 shadow-xs space-y-4 max-w-3xl"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                    School Name
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.name}
                                    onChange={(e) =>
                                        setSettingsForm((p) => ({ ...p, name: e.target.value }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                    Official Email
                                </label>
                                <input
                                    type="email"
                                    value={settingsForm.email}
                                    onChange={(e) =>
                                        setSettingsForm((p) => ({ ...p, email: e.target.value }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                    Contact Phone
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.phone}
                                    onChange={(e) =>
                                        setSettingsForm((p) => ({ ...p, phone: e.target.value }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                    School Motto / Slogan
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.slogan}
                                    onChange={(e) =>
                                        setSettingsForm((p) => ({ ...p, slogan: e.target.value }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                    Campus Address
                                </label>
                                <input
                                    type="text"
                                    value={settingsForm.address}
                                    onChange={(e) =>
                                        setSettingsForm((p) => ({ ...p, address: e.target.value }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                    Primary Color
                                </label>
                                <input
                                    type="color"
                                    value={settingsForm.themePrimary || "#141f52"}
                                    onChange={(e) =>
                                        setSettingsForm((p) => ({
                                            ...p,
                                            themePrimary: e.target.value,
                                        }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 cursor-pointer"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                    Accent Color
                                </label>
                                <input
                                    type="color"
                                    value={settingsForm.themeSecondary || "#FFD700"}
                                    onChange={(e) =>
                                        setSettingsForm((p) => ({
                                            ...p,
                                            themeSecondary: e.target.value,
                                        }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 cursor-pointer"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                    School Logo Upload (Optional)
                                </label>
                                <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        if (file.size > 1.8 * 1024 * 1024) {
                                            setBanner({
                                                text: "Logo file must be under 1.8 MB.",
                                                tone: "warn",
                                            });
                                            return;
                                        }
                                        const reader = new FileReader();
                                        reader.onload = () => {
                                            if (typeof reader.result === "string") {
                                                setSettingsForm((p) => ({
                                                    ...p,
                                                    logoUrl: reader.result as string,
                                                }));
                                            }
                                        };
                                        reader.readAsDataURL(file);
                                    }}
                                    className="block w-full text-xs text-slate-600"
                                />
                            </div>
                        </div>
                        <button
                            type="submit"
                            disabled={savingAction}
                            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-black text-white shadow-xs disabled:opacity-60"
                        >
                            {savingAction && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            Save School Info &amp; Branding
                        </button>
                    </form>

                    <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 max-w-3xl">
                        <div className="space-y-1">
                            <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                                Application Version
                            </p>
                            <p className="text-sm font-black text-slate-900">
                                GenAlpha OMR v{appVersion}
                            </p>
                            <p className="text-xs text-slate-500 font-medium">
                                Check for newer desktop or Android releases directly without signing out.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => triggerAppUpdateCheck()}
                            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 text-xs font-black text-slate-800 shrink-0"
                        >
                            <Download className="h-3.5 w-3.5 text-primary" />
                            Check for Updates
                        </button>
                    </div>
                </div>
            )}

            {/* Create / Edit / Duplicate Exam Modal */}
            <OmrExamFormModal
                open={examModalState.open}
                mode={examModalState.mode}
                sourceExam={examModalState.sourceExam}
                lookups={{
                    classes: examsData?.lookups?.classes || [],
                    subjects: examsData?.lookups?.subjects || [],
                    examiners: examsData?.lookups?.examiners || [],
                    sessions: examsData?.lookups?.sessions || [],
                }}
                submitting={savingAction}
                error={examModalError}
                onClose={() => {
                    setExamModalError(null);
                    setExamModalState((p) => ({ ...p, open: false }));
                }}
                onSwitchToDuplicate={() => {
                    setExamModalError(null);
                    setExamModalState((p) => ({ ...p, mode: "duplicate" }));
                }}
                onSubmit={handleExamModalSubmit}
            />

            {/* Add / Edit Student Modal */}
            {showStudentModal && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
                    <form
                        onSubmit={handleSaveStudent}
                        className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">
                                {studentForm.id ? "Edit Candidate" : "Add Candidate"}
                            </h3>
                            <button type="button" onClick={() => setShowStudentModal(false)}>
                                <X className="h-4 w-4 text-slate-500" />
                            </button>
                        </div>
                        <input
                            type="text"
                            required
                            placeholder="Candidate Full Name"
                            value={studentForm.fullName}
                            onChange={(e) =>
                                setStudentForm((p) => ({ ...p, fullName: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <select
                                value={studentForm.sex}
                                onChange={(e) =>
                                    setStudentForm((p) => ({ ...p, sex: e.target.value }))
                                }
                                className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                            >
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                            </select>
                            <select
                                required
                                value={studentForm.classId}
                                onChange={(e) =>
                                    setStudentForm((p) => ({ ...p, classId: e.target.value }))
                                }
                                className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                            >
                                {(studentsData?.classes || []).map((c: any) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        {!studentForm.id && (
                            <input
                                type="text"
                                placeholder="Admission / Candidate No. (leave blank to auto-generate)"
                                value={studentForm.admissionNumber}
                                onChange={(e) =>
                                    setStudentForm((p) => ({
                                        ...p,
                                        admissionNumber: e.target.value,
                                    }))
                                }
                                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                            />
                        )}
                        <button
                            type="submit"
                            disabled={savingAction}
                            className="w-full h-10 rounded-xl bg-primary text-white text-xs font-black"
                        >
                            {savingAction ? "Saving..." : "Save Candidate"}
                        </button>
                    </form>
                </div>
            )}

            {/* Add Examiner Modal */}
            {showCreateExaminer && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">
                                {createdExaminerCreds
                                    ? "Examiner Enrolled"
                                    : "Create Examiner Account"}
                            </h3>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowCreateExaminer(false);
                                    setCreatedExaminerCreds(null);
                                }}
                            >
                                <X className="h-4 w-4 text-slate-500" />
                            </button>
                        </div>

                        {createdExaminerCreds ? (
                            <div className="space-y-3">
                                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2 text-xs">
                                    <p className="font-black text-emerald-900">
                                        {createdExaminerCreds.name} is ready to sign in!
                                    </p>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-600">Examiner Code:</span>
                                        <span className="font-mono font-black text-slate-900">
                                            {createdExaminerCreds.examinerCode}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-600">Email:</span>
                                        <span className="font-semibold text-slate-900">
                                            {createdExaminerCreds.email}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-600">App Password:</span>
                                        <span className="font-mono font-black text-emerald-800">
                                            {createdExaminerCreds.password}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            copyStaffValue(
                                                `ID: ${createdExaminerCreds.examinerCode} | Email: ${createdExaminerCreds.email} | Password: ${createdExaminerCreds.password}`,
                                                "created-creds"
                                            )
                                        }
                                        className="flex-1 h-10 rounded-xl border border-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50"
                                    >
                                        {copiedStaffKey === "created-creds" ? (
                                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                                        ) : (
                                            <Copy className="h-3.5 w-3.5" />
                                        )}
                                        Copy Login Details
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowCreateExaminer(false);
                                            setCreatedExaminerCreds(null);
                                        }}
                                        className="flex-1 h-10 rounded-xl bg-primary text-white text-xs font-black"
                                    >
                                        Done
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleCreateExaminer} className="space-y-3">
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        required
                                        placeholder="First Name"
                                        value={examinerForm.firstName}
                                        onChange={(e) =>
                                            setExaminerForm((p) => ({
                                                ...p,
                                                firstName: e.target.value,
                                            }))
                                        }
                                        className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                    />
                                    <input
                                        type="text"
                                        required
                                        placeholder="Last Name"
                                        value={examinerForm.lastName}
                                        onChange={(e) =>
                                            setExaminerForm((p) => ({
                                                ...p,
                                                lastName: e.target.value,
                                            }))
                                        }
                                        className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                    />
                                </div>
                                <input
                                    type="email"
                                    required
                                    placeholder="Examiner Email"
                                    value={examinerForm.email}
                                    onChange={(e) =>
                                        setExaminerForm((p) => ({ ...p, email: e.target.value }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                                <input
                                    type="text"
                                    placeholder="Phone Number (Optional)"
                                    value={examinerForm.phone}
                                    onChange={(e) =>
                                        setExaminerForm((p) => ({ ...p, phone: e.target.value }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        placeholder="Examiner Code (Auto)"
                                        value={examinerForm.examinerCode}
                                        onChange={(e) =>
                                            setExaminerForm((p) => ({
                                                ...p,
                                                examinerCode: e.target.value,
                                            }))
                                        }
                                        className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono font-semibold"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Password (Auto)"
                                        value={examinerForm.password}
                                        onChange={(e) =>
                                            setExaminerForm((p) => ({
                                                ...p,
                                                password: e.target.value,
                                            }))
                                        }
                                        className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono font-semibold"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={savingAction}
                                    className="w-full h-10 rounded-xl bg-primary text-white text-xs font-black"
                                >
                                    {savingAction ? "Provisioning..." : "Create Examiner"}
                                </button>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* Reject Script Modal */}
            {rejectTarget && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
                        <h3 className="text-base font-black text-slate-900">
                            Reject Script for Re-Scanning
                        </h3>
                        <p className="text-xs text-slate-600">
                            Rejecting <strong>{rejectTarget.studentName}</strong> re-opens the exam
                            on the Examiner device with your note.
                        </p>
                        <textarea
                            rows={3}
                            required
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Enter rejection reason (e.g. Blurry capture or mismatched admission ID)"
                            className="w-full rounded-xl border border-slate-200 p-3 text-xs font-medium"
                        />
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setRejectTarget(null)}
                                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={!rejectReason.trim() || savingAction}
                                onClick={() =>
                                    handleResultAction(
                                        { action: "reject", itemId: rejectTarget.id, reason: rejectReason },
                                        `Script rejected for ${rejectTarget.studentName}.`
                                    )
                                }
                                className="rounded-xl bg-rose-600 text-white px-4 py-2 text-xs font-black disabled:opacity-50"
                            >
                                Confirm Reject
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <InAppDocumentViewer document={pdfPreview} onClose={() => setPdfPreview(null)} />
        </UnifiedShellLayout>
    );
}
