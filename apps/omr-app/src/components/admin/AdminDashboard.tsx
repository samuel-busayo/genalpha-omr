import React, { useCallback, useEffect, useState } from "react";
import {
    AlertTriangle,
    BookOpen,
    CheckCircle2,
    Download,
    Globe,
    LayoutDashboard,
    Loader2,
    PackageCheck,
    Plus,
    ScanLine,
    Settings,
    Trash2,
    Users,
    X,
} from "lucide-react";
import type { AppUserSession } from "../../lib/auth";
import { openPortalInAppBrowser, saveDocumentInSuite } from "../../lib/inAppBrowser";
import { generateOmrSheetPdfBlob } from "../../lib/omrPdfExport";
import { portalFetch } from "../../lib/portalApi";
import { InAppDocumentViewer, type InAppPdfPreviewPayload } from "../InAppDocumentViewer";
import { UnifiedShellLayout, type ShellNavItem } from "../portal/UnifiedShellLayout";

interface AdminDashboardProps {
    user: AppUserSession;
    token: string;
    campusOverrideId?: string | null;
    onUserUpdated?: (patch: Partial<AppUserSession>) => void;
    onSignOut: () => void;
}

type AdminTab = "overview" | "exams" | "results" | "students" | "academics" | "staff" | "settings";

export function AdminDashboard({
    user,
    token,
    campusOverrideId = null,
    onUserUpdated,
    onSignOut,
}: AdminDashboardProps) {
    const campusId = campusOverrideId || user.activeCampusId || user.schoolId;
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

    const [overview, setOverview] = useState<any>(null);
    const [examsData, setExamsData] = useState<any>(null);
    const [selectedExamDetail, setSelectedExamDetail] = useState<any>(null);
    const [answerKeyDraft, setAnswerKeyDraft] = useState<Record<string, string[]>>({});
    const [pdfPreview, setPdfPreview] = useState<InAppPdfPreviewPayload | null>(null);

    const [resultsData, setResultsData] = useState<any>(null);
    const [resultsExamFilter, setResultsExamFilter] = useState("");
    const [rejectTarget, setRejectTarget] = useState<{ id: string; studentName: string } | null>(null);
    const [rejectReason, setRejectReason] = useState("");

    const [studentsData, setStudentsData] = useState<any>(null);
    const [studentSearch, setStudentSearch] = useState("");
    const [studentClassFilter, setStudentClassFilter] = useState("");

    const [academicsData, setAcademicsData] = useState<any>(null);
    const [staffData, setStaffData] = useState<any>(null);

    // Modals & Forms
    const [showCreateExam, setShowCreateExam] = useState(false);
    const [examForm, setExamForm] = useState({
        title: "",
        examCode: "",
        classId: "",
        classArmId: "",
        subjectId: "",
        examinerId: "",
        totalQuestions: 50,
        optionsCount: 4,
        totalMarks: 100,
        passingScore: 50,
        durationMinutes: 60,
        markingMode: "AUTOMATIC",
    });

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
    });

    const [academicSubTab, setAcademicSubTab] = useState<"sessions" | "classes" | "subjects">("classes");
    const [sessionName, setSessionName] = useState("");
    const [termName, setTermName] = useState("");
    const [termSessionId, setTermSessionId] = useState("");
    const [classNameInput, setClassNameInput] = useState("");
    const [classArmsInput, setClassArmsInput] = useState("A, B");
    const [subjectNameInput, setSubjectNameInput] = useState("");
    const [subjectCodeInput, setSubjectCodeInput] = useState("");
    const [subjectClassId, setSubjectClassId] = useState("");

    const [settingsForm, setSettingsForm] = useState({
        name: user.schoolName || "",
        campusName: user.campusName || "",
        email: "",
        phone: "",
        address: "",
        slogan: "",
        themePrimary: user.themePrimary || "#141f52",
        themeSecondary: user.themeSecondary || "#FFD700",
        logoUrl: user.schoolLogoUrl || "",
    });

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

    const loadAllData = useCallback(async () => {
        setIsSyncing(true);
        try {
            const studentParams = new URLSearchParams();
            if (studentSearch) studentParams.set("q", studentSearch);
            if (studentClassFilter) studentParams.set("classId", studentClassFilter);

            const [ov, ex, res, stu, aca, stf] = await Promise.all([
                portalFetch("/admin/overview", { token, campusId }),
                portalFetch("/admin/exams", { token, campusId }),
                portalFetch(
                    `/admin/results${resultsExamFilter ? `?examId=${encodeURIComponent(resultsExamFilter)}` : ""}`,
                    { token, campusId }
                ),
                portalFetch(
                    `/admin/students${studentParams.toString() ? `?${studentParams.toString()}` : ""}`,
                    { token, campusId }
                ),
                portalFetch("/admin/academics", { token, campusId }),
                portalFetch("/admin/staff", { token, campusId }),
            ]);
            setOverview(ov);
            setExamsData(ex);
            setResultsData(res);
            setStudentsData(stu);
            setAcademicsData(aca);
            setStaffData(stf);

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
                onUserUpdated?.({
                    schoolName: ov.school.name,
                    schoolLogoUrl: ov.school.logoUrl,
                    themePrimary: ov.school.themePrimary,
                    themeSecondary: ov.school.themeSecondary,
                });
            }
        } catch (err: any) {
            setBanner({
                text: err?.message || "Could not refresh campus portal data.",
                tone: "error",
            });
        } finally {
            setIsSyncing(false);
        }
    }, [token, campusId, resultsExamFilter, studentSearch, studentClassFilter]);

    useEffect(() => {
        loadAllData();
    }, [loadAllData]);

    const openExamDetail = async (examId: string) => {
        setSavingAction(true);
        try {
            const detail = await portalFetch(`/admin/exams/${encodeURIComponent(examId)}`, {
                token,
                campusId,
            });
            setSelectedExamDetail(detail);
            setAnswerKeyDraft(detail?.exam?.answerKey || {});
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to load exam details.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handleSaveAnswerKeyAndSettings = async () => {
        if (!selectedExamDetail?.exam?.id) return;
        setSavingAction(true);
        try {
            await portalFetch(`/admin/exams/${encodeURIComponent(selectedExamDetail.exam.id)}`, {
                method: "PATCH",
                token,
                campusId,
                body: {
                    answerKey: answerKeyDraft,
                    markingMode: selectedExamDetail.exam.markingMode,
                    examinerId: selectedExamDetail.exam.examinerId,
                },
            });
            setBanner({ text: "Answer key and exam settings saved.", tone: "success" });
            await openExamDetail(selectedExamDetail.exam.id);
            await loadAllData();
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to update answer key.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handlePublishToggle = async (publish: boolean) => {
        if (!selectedExamDetail?.exam?.id) return;
        setSavingAction(true);
        try {
            const res = await portalFetch<any>(
                `/admin/exams/${encodeURIComponent(selectedExamDetail.exam.id)}`,
                {
                    method: "PATCH",
                    token,
                    campusId,
                    body: { action: publish ? "publish" : "unpublish" },
                }
            );
            setBanner({
                text: publish
                    ? `Exam published & package v${res?.version || 1} signed cleanly!`
                    : "Exam unpublished.",
                tone: "success",
            });
            await openExamDetail(selectedExamDetail.exam.id);
            await loadAllData();
        } catch (err: any) {
            setBanner({ text: err?.message || "Could not update publish status.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handlePreviewSheetPdf = async (batchStudents: boolean) => {
        if (!selectedExamDetail?.exam) return;
        setSavingAction(true);
        try {
            const { exam, candidates, schoolInfo } = selectedExamDetail;
            const { blob, fileName } = await generateOmrSheetPdfBlob(
                {
                    exam,
                    schoolName: schoolInfo?.name || user.schoolName,
                    schoolInfo: schoolInfo || {},
                },
                batchStudents ? candidates : null
            );
            setPdfPreview({
                title: batchStudents
                    ? `${exam.examCode} — Automatic Candidate Sheets (${candidates?.length || 0})`
                    : `${exam.examCode} — Blank Master OMR Sheet`,
                subtitle: `${exam.title} • ${exam.subject?.name || ""} (${exam.class?.name || ""})`,
                filename: fileName,
                pdfBlob: blob,
                summaryRows: [
                    { label: "Exam Code", value: exam.examCode },
                    { label: "Questions", value: `${exam.totalQuestions} (${exam.optionsCount} opts)` },
                    { label: "Mode", value: batchStudents ? "AUTOMATIC QR" : "MANUAL" },
                    {
                        label: "Candidates",
                        value: batchStudents ? String(candidates?.length || 0) : "Master Blank",
                    },
                ],
            });
        } catch (err: any) {
            setBanner({ text: err?.message || "Could not generate OMR PDF sheet.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handleCreateExam = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingAction(true);
        try {
            const res = await portalFetch<any>("/admin/exams", {
                method: "POST",
                token,
                campusId,
                body: examForm,
            });
            setShowCreateExam(false);
            setBanner({ text: "New OMR exam created in draft mode.", tone: "success" });
            await loadAllData();
            if (res?.exam?.id) await openExamDetail(res.exam.id);
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to create OMR exam.", tone: "error" });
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
            await loadAllData();
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to update result.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handleExportResultsCsv = async () => {
        const items = resultsData?.resultItems || [];
        const lines = [
            "AdmissionNumber,StudentName,ExamCode,ExamTitle,Score,MaxScore,Percentage,Grade,Status",
            ...items.map((r: any) =>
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
        setBanner({ text: `Exported results CSV to ${saved.path}`, tone: "success" });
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
            setStudentForm({ id: "", fullName: "", sex: "Male", classId: "", classArmId: "", admissionNumber: "" });
            setBanner({ text: "Candidate saved.", tone: "success" });
            await loadAllData();
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to save candidate.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handleExportStudentsCsv = async () => {
        const list = studentsData?.students || [];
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
            setSubjectNameInput("");
            setSubjectCodeInput("");
            await loadAllData();
        } catch (err: any) {
            setBanner({ text: err?.message || "Academic update failed.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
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
            setShowCreateExaminer(false);
            setExaminerForm({ firstName: "", lastName: "", email: "", phone: "", gender: "Male" });
            setBanner({
                text: `Examiner ${res.examiner?.examinerCode} created! Temp Password: ${res.examiner?.generatedPassword}`,
                tone: "success",
            });
            await loadAllData();
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to create examiner.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const openAdminWeb = (nextPath = "/admin") =>
        openPortalInAppBrowser({
            token,
            nextPath,
            campusId,
            subdomain: user.subdomain,
            title: `${user.schoolName} — Admin Web Portal`,
        });

    const navItems: ShellNavItem[] = [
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
            badge: (overview?.kpis?.flaggedResultsCount || 0) + (overview?.kpis?.openConflictsCount || 0),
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
            children: [{ id: "academics", label: "Sessions, Classes & Subjects" }],
        },
        {
            id: "group-management",
            label: "Management",
            shortLabel: "Settings",
            icon: Settings,
            children: [{ id: "settings", label: "School Info & Portal Settings" }],
        },
    ];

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
            onSelectTab={(t) => setActiveTab(t as AdminTab)}
            isOnline={isOnline}
            isSyncing={isSyncing}
            onRefresh={loadAllData}
            onOpenInAppBrowser={() => openAdminWeb("/admin")}
            onSignOut={onSignOut}
            banner={banner}
            onDismissBanner={() => setBanner(null)}
        >
            {activeTab === "overview" && (
                <div className="space-y-5">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        {[
                            { label: "Total Students", value: kpis.studentsCount, sub: `${kpis.classesCount} active classes` },
                            { label: "Examiners", value: kpis.examinersCount, sub: "Authorized Scanners" },
                            { label: "OMR Exams", value: kpis.examsCount, sub: `${kpis.publishedExamsCount} published` },
                            {
                                label: "Needs Review",
                                value: kpis.flaggedResultsCount + kpis.openConflictsCount,
                                sub: `${kpis.rejectedResultsCount} rejected`,
                            },
                        ].map((card) => (
                            <div
                                key={card.label}
                                className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm"
                            >
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                    {card.label}
                                </p>
                                <p className="text-2xl font-black text-slate-900 mt-1">{card.value}</p>
                                <p className="text-[11px] text-slate-500 mt-0.5">{card.sub}</p>
                            </div>
                        ))}
                    </div>

                    {/* Onboarding Setup Checklist */}
                    <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-black text-slate-900">
                                Campus Readiness Checklist
                            </h2>
                            {overview?.activeSession && (
                                <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 text-[11px] font-bold">
                                    {overview.activeSession.name} •{" "}
                                    {overview.activeSession.activeTerm?.name || "No Term"}
                                </span>
                            )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                            {[
                                { label: "1. Configure Academics", ok: overview?.checklist?.hasAcademicSetup, tab: "academics" as AdminTab },
                                { label: "2. Enroll Candidates", ok: overview?.checklist?.hasStudents, tab: "students" as AdminTab },
                                { label: "3. Add Examiners", ok: overview?.checklist?.hasExaminers, tab: "staff" as AdminTab },
                                { label: "4. Publish OMR Exam", ok: overview?.checklist?.hasPublishedExam, tab: "exams" as AdminTab },
                            ].map((step) => (
                                <button
                                    key={step.label}
                                    type="button"
                                    onClick={() => setActiveTab(step.tab)}
                                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left text-xs font-bold transition ${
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

                    {/* Recent OMR Exams */}
                    <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-black text-slate-900">Recent OMR Exams</h2>
                            <button
                                type="button"
                                onClick={() => setActiveTab("exams")}
                                className="text-xs font-bold text-primary hover:underline"
                            >
                                Manage All Exams
                            </button>
                        </div>
                        <div className="divide-y divide-slate-100">
                            {(overview?.recentExams || []).slice(0, 5).map((ex: any) => (
                                <div
                                    key={ex.id}
                                    className="py-2.5 flex items-center justify-between gap-3"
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
                                        className="rounded-lg bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-800 shrink-0"
                                    >
                                        Open Studio
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {activeTab === "exams" && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-600 font-semibold">
                            Create exams, configure answer keys, generate signed Examiner packages,
                            and download A4 OMR PDF sheets in-suite.
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                const firstClass = examsData?.lookups?.classes?.[0];
                                const classSubs = (examsData?.lookups?.subjects || []).filter(
                                    (s: any) => s.classId === firstClass?.id
                                );
                                setExamForm((prev) => ({
                                    ...prev,
                                    classId: prev.classId || firstClass?.id || "",
                                    subjectId: prev.subjectId || classSubs[0]?.id || "",
                                }));
                                setShowCreateExam(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-black text-white shadow-sm"
                        >
                            <Plus className="h-3.5 w-3.5" /> Create OMR Exam
                        </button>
                    </div>

                    {selectedExamDetail?.exam ? (
                        /* Exam Answer Key & PDF Sheet Studio */
                        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-5">
                            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                                <div>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedExamDetail(null)}
                                        className="text-xs font-bold text-primary hover:underline mb-1"
                                    >
                                        &larr; Back to Exams List
                                    </button>
                                    <h2 className="text-lg font-black text-slate-900">
                                        {selectedExamDetail.exam.title}
                                    </h2>
                                    <p className="text-xs text-slate-500 font-mono">
                                        {selectedExamDetail.exam.examCode} •{" "}
                                        {selectedExamDetail.exam.subject?.name} •{" "}
                                        {selectedExamDetail.exam.class?.name} •{" "}
                                        {selectedExamDetail.exam.totalQuestions} Questions (
                                        {selectedExamDetail.exam.optionsCount} options) •{" "}
                                        {selectedExamDetail.exam.markingMode}
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        disabled={savingAction}
                                        onClick={() => handlePreviewSheetPdf(false)}
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800"
                                    >
                                        <Download className="h-3.5 w-3.5 text-primary" /> Master OMR PDF
                                    </button>
                                    {selectedExamDetail.candidates?.length > 0 && (
                                        <button
                                            type="button"
                                            disabled={savingAction}
                                            onClick={() => handlePreviewSheetPdf(true)}
                                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3 py-2 text-xs font-bold text-indigo-800"
                                        >
                                            <Download className="h-3.5 w-3.5" /> Student Batch PDF (
                                            {selectedExamDetail.candidates.length})
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        disabled={savingAction}
                                        onClick={() =>
                                            handlePublishToggle(
                                                selectedExamDetail.exam.status !== "PUBLISHED" &&
                                                    selectedExamDetail.exam.status !== "COMPLETED"
                                            )
                                        }
                                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black text-white ${
                                            selectedExamDetail.exam.status === "PUBLISHED" ||
                                            selectedExamDetail.exam.status === "COMPLETED"
                                                ? "bg-amber-600"
                                                : "bg-emerald-600"
                                        }`}
                                    >
                                        <PackageCheck className="h-3.5 w-3.5" />
                                        {selectedExamDetail.exam.status === "PUBLISHED" ||
                                        selectedExamDetail.exam.status === "COMPLETED"
                                            ? "Unpublish Exam"
                                            : "Publish & Sign Package"}
                                    </button>
                                </div>
                            </div>

                            {/* Assigned Examiner & Mode */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-extrabold uppercase text-slate-500 mb-1">
                                        Marking Mode
                                    </label>
                                    <select
                                        value={selectedExamDetail.exam.markingMode}
                                        onChange={(e) =>
                                            setSelectedExamDetail((prev: any) => ({
                                                ...prev,
                                                exam: { ...prev.exam, markingMode: e.target.value },
                                            }))
                                        }
                                        className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                                    >
                                        <option value="AUTOMATIC">
                                            AUTOMATIC (Pre-printed Student QR Barcodes)
                                        </option>
                                        <option value="MANUAL">
                                            MANUAL (Examiner Selects Student During Scan)
                                        </option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[11px] font-extrabold uppercase text-slate-500 mb-1">
                                        Assigned Examiner
                                    </label>
                                    <select
                                        value={selectedExamDetail.exam.examinerId || ""}
                                        onChange={(e) =>
                                            setSelectedExamDetail((prev: any) => ({
                                                ...prev,
                                                exam: {
                                                    ...prev.exam,
                                                    examinerId: e.target.value || null,
                                                },
                                            }))
                                        }
                                        className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                                    >
                                        <option value="">Open to Any Campus Examiner</option>
                                        {(selectedExamDetail.examiners || []).map((ex: any) => (
                                            <option key={ex.id} value={ex.id}>
                                                {ex.name} ({ex.examinerCode})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Interactive Answer Key Editor Grid */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                                        Answer Key Grid ({Object.keys(answerKeyDraft).length} /{" "}
                                        {selectedExamDetail.exam.totalQuestions} Set)
                                    </h3>
                                    <button
                                        type="button"
                                        disabled={savingAction}
                                        onClick={handleSaveAnswerKeyAndSettings}
                                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-black text-white shadow-sm"
                                    >
                                        {savingAction ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                        )}
                                        Save Answer Key & Settings
                                    </button>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 max-h-[340px] overflow-y-auto p-1">
                                    {Array.from(
                                        { length: selectedExamDetail.exam.totalQuestions },
                                        (_, i) => i + 1
                                    ).map((qNum) => {
                                        const opts =
                                            selectedExamDetail.exam.optionsCount === 5
                                                ? ["A", "B", "C", "D", "E"]
                                                : ["A", "B", "C", "D"];
                                        const selected = answerKeyDraft[String(qNum)] || [];
                                        return (
                                            <div
                                                key={qNum}
                                                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 flex items-center justify-between gap-1.5"
                                            >
                                                <span className="text-[11px] font-mono font-black text-slate-700 w-7">
                                                    Q{qNum}
                                                </span>
                                                <div className="flex items-center gap-1">
                                                    {opts.map((opt) => {
                                                        const active = selected.includes(opt);
                                                        return (
                                                            <button
                                                                key={opt}
                                                                type="button"
                                                                onClick={() =>
                                                                    setAnswerKeyDraft((prev) => ({
                                                                        ...prev,
                                                                        [String(qNum)]: [opt],
                                                                    }))
                                                                }
                                                                className={`h-6 w-6 rounded-full text-[10px] font-black transition ${
                                                                    active
                                                                        ? "bg-primary text-white shadow-sm"
                                                                        : "bg-white border border-slate-300 text-slate-700 hover:border-primary"
                                                                }`}
                                                            >
                                                                {opt}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {(examsData?.exams || []).map((e: any) => (
                                <div
                                    key={e.id}
                                    className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm flex flex-col justify-between space-y-3"
                                >
                                    <div className="space-y-1">
                                        <div className="flex items-start justify-between gap-2">
                                            <h3 className="text-sm font-black text-slate-900">
                                                {e.title}
                                            </h3>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                                    e.status === "PUBLISHED" ||
                                                    e.status === "COMPLETED"
                                                        ? "bg-emerald-100 text-emerald-800"
                                                        : "bg-slate-100 text-slate-700"
                                                }`}
                                            >
                                                {e.status}
                                            </span>
                                        </div>
                                        <p className="text-[11px] font-mono text-slate-500">
                                            {e.examCode} • {e.className} {e.classArmName || ""} •{" "}
                                            {e.subjectName}
                                        </p>
                                        <p className="text-[11px] text-slate-600">
                                            Keys: {e.answerKeyConfiguredCount}/{e.totalQuestions} •
                                            Graded: {e.resultsCount} • Mode: {e.markingMode}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                        <button
                                            type="button"
                                            onClick={() => openExamDetail(e.id)}
                                            className="flex-1 rounded-xl bg-slate-900 text-white py-2 text-xs font-black hover:bg-slate-800"
                                        >
                                            Open Answer Key &amp; PDF Sheets
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {activeTab === "results" && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                            value={resultsExamFilter}
                            onChange={(e) => setResultsExamFilter(e.target.value)}
                            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold"
                        >
                            <option value="">All Exams</option>
                            {(resultsData?.exams || []).map((ex: any) => (
                                <option key={ex.id} value={ex.id}>
                                    {ex.title} ({ex.examCode})
                                </option>
                            ))}
                        </select>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={handleExportResultsCsv}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-black text-white"
                            >
                                <Download className="h-3.5 w-3.5" /> Export CSV in Suite
                            </button>
                            <button
                                type="button"
                                onClick={() => openAdminWeb("/admin/results")}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700"
                            >
                                <Globe className="h-3.5 w-3.5 text-primary" /> Web View
                            </button>
                        </div>
                    </div>

                    {(resultsData?.conflicts || []).filter((c: any) => c.status === "OPEN").length >
                        0 && (
                        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2.5">
                            <h3 className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                                <AlertTriangle className="h-4 w-4" /> Open Scan Conflicts
                            </h3>
                            {(resultsData.conflicts || [])
                                .filter((c: any) => c.status === "OPEN")
                                .map((c: any) => (
                                    <div
                                        key={c.id}
                                        className="rounded-xl bg-white border border-amber-200 p-3 flex flex-wrap items-center justify-between gap-2"
                                    >
                                        <div>
                                            <p className="text-xs font-extrabold text-slate-900">
                                                {c.studentName} ({c.studentIdentifier}) — {c.examCode}
                                            </p>
                                            <p className="text-[11px] text-slate-500">
                                                {c.conflictType} • Incoming score:{" "}
                                                {c.conflictingScore ?? "N/A"}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                disabled={savingAction}
                                                onClick={() =>
                                                    handleResultAction(
                                                        {
                                                            action: "resolve_conflict",
                                                            conflictId: c.id,
                                                            resolution: "ACCEPT_EXISTING",
                                                        },
                                                        "Conflict resolved keeping existing score."
                                                    )
                                                }
                                                className="rounded-lg bg-slate-900 text-white px-3 py-1.5 text-[11px] font-bold"
                                            >
                                                Keep Existing
                                            </button>
                                            <button
                                                type="button"
                                                disabled={savingAction}
                                                onClick={() =>
                                                    handleResultAction(
                                                        {
                                                            action: "resolve_conflict",
                                                            conflictId: c.id,
                                                            resolution: "ACCEPT_INCOMING",
                                                        },
                                                        "Conflict resolved accepting incoming script."
                                                    )
                                                }
                                                className="rounded-lg bg-amber-600 text-white px-3 py-1.5 text-[11px] font-bold"
                                            >
                                                Use Incoming
                                            </button>
                                        </div>
                                    </div>
                                ))}
                        </div>
                    )}

                    <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-sm">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3">Candidate</th>
                                        <th className="px-4 py-3">Exam</th>
                                        <th className="px-4 py-3">Score</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(resultsData?.resultItems || []).map((ri: any) => (
                                        <tr key={ri.id} className="hover:bg-slate-50">
                                            <td className="px-4 py-3">
                                                <p className="font-extrabold text-slate-900">
                                                    {ri.studentName}
                                                </p>
                                                <p className="text-[10px] font-mono text-slate-500">
                                                    {ri.admissionNumber}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3">
                                                <p className="font-semibold text-slate-800">
                                                    {ri.examTitle}
                                                </p>
                                                <p className="text-[10px] font-mono text-slate-400">
                                                    {ri.examCode}
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 font-black">
                                                {ri.rawScore}/{ri.maxScore} ({ri.percentage}%) •{" "}
                                                {ri.grade}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                                        ri.status === "REJECTED"
                                                            ? "bg-rose-100 text-rose-800"
                                                            : ri.status === "VERIFIED"
                                                              ? "bg-emerald-100 text-emerald-800"
                                                              : "bg-amber-100 text-amber-800"
                                                    }`}
                                                >
                                                    {ri.status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-1.5">
                                                    {ri.status !== "VERIFIED" && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleResultAction(
                                                                    { action: "verify", itemId: ri.id },
                                                                    "Script verified."
                                                                )
                                                            }
                                                            className="rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[10px] font-black"
                                                        >
                                                            Verify
                                                        </button>
                                                    )}
                                                    {ri.status !== "REJECTED" && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setRejectTarget({
                                                                    id: ri.id,
                                                                    studentName: ri.studentName,
                                                                })
                                                            }
                                                            className="rounded-lg bg-rose-100 text-rose-800 px-2.5 py-1 text-[10px] font-bold"
                                                        >
                                                            Reject
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === "students" && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                type="text"
                                value={studentSearch}
                                onChange={(e) => setStudentSearch(e.target.value)}
                                placeholder="Search student name or ID..."
                                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold w-56"
                            />
                            <select
                                value={studentClassFilter}
                                onChange={(e) => setStudentClassFilter(e.target.value)}
                                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold"
                            >
                                <option value="">All Classes</option>
                                {(studentsData?.classes || []).map((c: any) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={handleExportStudentsCsv}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700"
                            >
                                <Download className="h-3.5 w-3.5 text-primary" /> Export CSV
                            </button>
                            <button
                                type="button"
                                onClick={() => openAdminWeb("/admin/students")}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700"
                            >
                                <Globe className="h-3.5 w-3.5 text-primary" /> Bulk Import (Browser)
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
                                className="inline-flex items-center gap-1 rounded-xl bg-primary px-3.5 py-2 text-xs font-black text-white"
                            >
                                <Plus className="h-3.5 w-3.5" /> Add Student
                            </button>
                        </div>
                    </div>

                    <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-sm">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3">Candidate ID</th>
                                        <th className="px-4 py-3">Full Name</th>
                                        <th className="px-4 py-3">Class / Arm</th>
                                        <th className="px-4 py-3">Sex</th>
                                        <th className="px-4 py-3">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(studentsData?.students || []).map((s: any) => (
                                        <tr key={s.id} className="hover:bg-slate-50">
                                            <td className="px-4 py-3 font-mono font-bold text-primary">
                                                {s.admissionNumber}
                                            </td>
                                            <td className="px-4 py-3 font-extrabold text-slate-900">
                                                {s.fullName}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600">
                                                {s.className} {s.classArmName || ""}
                                            </td>
                                            <td className="px-4 py-3">{s.sex}</td>
                                            <td className="px-4 py-3 flex items-center gap-2">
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
                                                        }).then(loadAllData)
                                                    }
                                                    className="text-rose-600 hover:text-rose-800"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === "academics" && (
                <div className="space-y-4">
                    <div className="flex gap-2">
                        {(["classes", "subjects", "sessions"] as const).map((sub) => (
                            <button
                                key={sub}
                                type="button"
                                onClick={() => setAcademicSubTab(sub)}
                                className={`px-3.5 py-2 rounded-xl text-xs font-black capitalize ${
                                    academicSubTab === sub
                                        ? "bg-primary text-white"
                                        : "bg-white border border-slate-200 text-slate-700"
                                }`}
                            >
                                {sub}
                            </button>
                        ))}
                    </div>

                    {academicSubTab === "classes" && (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 h-fit">
                                <h3 className="text-xs font-black uppercase text-slate-700">
                                    Add Class & Arms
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
                                    className="w-full h-10 rounded-xl bg-primary text-white text-xs font-black"
                                >
                                    Save Class
                                </button>
                            </div>
                            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {(academicsData?.classes || []).map((c: any) => (
                                    <div
                                        key={c.id}
                                        className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2"
                                    >
                                        <div className="flex items-center justify-between">
                                            <h4 className="text-sm font-black text-slate-900">
                                                {c.name}
                                            </h4>
                                            <span className="text-[11px] font-bold text-slate-500">
                                                {c.studentsCount} students
                                            </span>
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
                                ))}
                            </div>
                        </div>
                    )}

                    {academicSubTab === "subjects" && (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 h-fit">
                                <h3 className="text-xs font-black uppercase text-slate-700">
                                    Add Subject
                                </h3>
                                <select
                                    value={subjectClassId || academicsData?.classes?.[0]?.id || ""}
                                    onChange={(e) => setSubjectClassId(e.target.value)}
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                                >
                                    {(academicsData?.classes || []).map((c: any) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                                <input
                                    type="text"
                                    placeholder="Subject Name (e.g. Mathematics)"
                                    value={subjectNameInput}
                                    onChange={(e) => setSubjectNameInput(e.target.value)}
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                                <input
                                    type="text"
                                    placeholder="Subject Code (e.g. MTH)"
                                    value={subjectCodeInput}
                                    onChange={(e) => setSubjectCodeInput(e.target.value)}
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                />
                                <button
                                    type="button"
                                    disabled={savingAction || !subjectNameInput.trim()}
                                    onClick={() =>
                                        handleAcademicAction(
                                            {
                                                action: "create_subject",
                                                classId:
                                                    subjectClassId ||
                                                    academicsData?.classes?.[0]?.id,
                                                name: subjectNameInput,
                                                code: subjectCodeInput,
                                            },
                                            "Subject added."
                                        )
                                    }
                                    className="w-full h-10 rounded-xl bg-primary text-white text-xs font-black"
                                >
                                    Add Subject
                                </button>
                            </div>
                            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {(academicsData?.subjects || []).map((sub: any) => (
                                    <div
                                        key={sub.id}
                                        className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between"
                                    >
                                        <div>
                                            <p className="text-sm font-black text-slate-900">
                                                {sub.name} {sub.code ? `(${sub.code})` : ""}
                                            </p>
                                            <p className="text-[11px] text-slate-500">
                                                Class: {sub.className}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {academicSubTab === "sessions" && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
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
                                    className="w-full h-10 rounded-xl bg-primary text-white text-xs font-black"
                                >
                                    Create &amp; Set Active Session
                                </button>
                                <div className="pt-2 space-y-2">
                                    {(academicsData?.sessions || []).map((ses: any) => (
                                        <div
                                            key={ses.id}
                                            className="rounded-xl border border-slate-200 p-3 flex items-center justify-between"
                                        >
                                            <div>
                                                <p className="text-xs font-black">{ses.name}</p>
                                                <p className="text-[10px] text-slate-500">
                                                    Terms:{" "}
                                                    {(ses.terms || [])
                                                        .map((t: any) => `${t.name}${t.isActive ? " (Active)" : ""}`)
                                                        .join(", ") || "None"}
                                                </p>
                                            </div>
                                            {!ses.isActive && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleAcademicAction(
                                                            { action: "activate_session", id: ses.id },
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

                            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 h-fit">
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
                                    className="w-full h-10 rounded-xl bg-slate-900 text-white text-xs font-black"
                                >
                                    Add &amp; Activate Term
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {activeTab === "staff" && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-black text-slate-900">
                            OMR Examiners ({staffData?.examiners?.length || 0})
                        </h2>
                        <button
                            type="button"
                            onClick={() => setShowCreateExaminer(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-black text-white"
                        >
                            <Plus className="h-3.5 w-3.5" /> Add Examiner
                        </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        {(staffData?.examiners || []).map((ex: any) => (
                            <div
                                key={ex.id}
                                className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2 shadow-sm"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-sm font-black text-slate-900 truncate">
                                            {ex.name}
                                        </p>
                                        <p className="text-[11px] font-mono font-bold text-primary">
                                            {ex.examinerCode}
                                        </p>
                                    </div>
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                            ex.isActive
                                                ? "bg-emerald-100 text-emerald-800"
                                                : "bg-slate-200 text-slate-600"
                                        }`}
                                    >
                                        {ex.isActive ? "Active" : "Inactive"}
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-500 truncate">{ex.email}</p>
                                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            portalFetch("/admin/staff", {
                                                method: "POST",
                                                token,
                                                campusId,
                                                body: { action: "toggle_active", userId: ex.userId },
                                            }).then(loadAllData)
                                        }
                                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold"
                                    >
                                        {ex.isActive ? "Deactivate" : "Activate"}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            portalFetch<any>("/admin/staff", {
                                                method: "POST",
                                                token,
                                                campusId,
                                                body: { action: "reset_password", userId: ex.userId },
                                            }).then((r) =>
                                                setBanner({
                                                    text: `New password for ${ex.name}: ${r.newPassword}`,
                                                    tone: "success",
                                                })
                                            )
                                        }
                                        className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold"
                                    >
                                        Reset Password
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {activeTab === "settings" && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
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
                                setBanner({ text: "School settings saved!", tone: "success" });
                                await loadAllData();
                            } catch (err: any) {
                                setBanner({ text: err?.message || "Failed to save settings.", tone: "error" });
                            } finally {
                                setSavingAction(false);
                            }
                        }}
                        className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-3"
                    >
                        <h3 className="text-sm font-black text-slate-900">
                            School Profile &amp; Branding
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                                type="text"
                                required
                                placeholder="School Name"
                                value={settingsForm.name}
                                onChange={(e) => setSettingsForm((p) => ({ ...p, name: e.target.value }))}
                                className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                            />
                            <input
                                type="email"
                                placeholder="Official Email"
                                value={settingsForm.email}
                                onChange={(e) => setSettingsForm((p) => ({ ...p, email: e.target.value }))}
                                className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                            />
                            <input
                                type="text"
                                placeholder="Phone"
                                value={settingsForm.phone}
                                onChange={(e) => setSettingsForm((p) => ({ ...p, phone: e.target.value }))}
                                className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                            />
                            <input
                                type="text"
                                placeholder="School Motto / Slogan"
                                value={settingsForm.slogan}
                                onChange={(e) => setSettingsForm((p) => ({ ...p, slogan: e.target.value }))}
                                className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                            />
                            <input
                                type="text"
                                placeholder="School Address"
                                value={settingsForm.address}
                                onChange={(e) => setSettingsForm((p) => ({ ...p, address: e.target.value }))}
                                className="sm:col-span-2 h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={savingAction}
                            className="rounded-xl bg-primary px-5 py-2.5 text-xs font-black text-white"
                        >
                            {savingAction ? "Saving..." : "Save Branding & Info"}
                        </button>
                    </form>

                    <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-2.5 h-fit">
                        <h3 className="text-sm font-black text-slate-900">
                            Built-In Browser Shortcuts
                        </h3>
                        <p className="text-[11px] text-slate-500">
                            Open full web modules seamlessly inside GenAlpha OMR without leaving the app.
                        </p>
                        {[
                            { label: "Offline Packages Vault", path: "/admin/packages" },
                            { label: "Academic Reports & Broadsheets", path: "/admin/reports" },
                            { label: "Student CSV Importer", path: "/admin/students" },
                        ].map((link) => (
                            <button
                                key={link.path}
                                type="button"
                                onClick={() => openAdminWeb(link.path)}
                                className="w-full flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
                            >
                                <span>{link.label}</span>
                                <Globe className="h-3.5 w-3.5 text-primary" />
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Create Exam Modal */}
            {showCreateExam && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
                    <form
                        onSubmit={handleCreateExam}
                        className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">Create OMR Exam</h3>
                            <button type="button" onClick={() => setShowCreateExam(false)}>
                                <X className="h-4 w-4 text-slate-500" />
                            </button>
                        </div>
                        <input
                            type="text"
                            required
                            placeholder="Exam Title (e.g. First Term Mock Mathematics)"
                            value={examForm.title}
                            onChange={(e) => setExamForm((p) => ({ ...p, title: e.target.value }))}
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <select
                                required
                                value={examForm.classId}
                                onChange={(e) => setExamForm((p) => ({ ...p, classId: e.target.value }))}
                                className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                            >
                                {(examsData?.lookups?.classes || []).map((c: any) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                            <select
                                required
                                value={examForm.subjectId}
                                onChange={(e) => setExamForm((p) => ({ ...p, subjectId: e.target.value }))}
                                className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                            >
                                {(examsData?.lookups?.subjects || [])
                                    .filter((s: any) => !examForm.classId || s.classId === examForm.classId)
                                    .map((s: any) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name}
                                        </option>
                                    ))}
                            </select>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <div>
                                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                    Questions
                                </label>
                                <input
                                    type="number"
                                    min={5}
                                    max={100}
                                    value={examForm.totalQuestions}
                                    onChange={(e) =>
                                        setExamForm((p) => ({
                                            ...p,
                                            totalQuestions: Number(e.target.value),
                                        }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                                />
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                    Options
                                </label>
                                <select
                                    value={examForm.optionsCount}
                                    onChange={(e) =>
                                        setExamForm((p) => ({
                                            ...p,
                                            optionsCount: Number(e.target.value),
                                        }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-2 text-xs font-bold"
                                >
                                    <option value={4}>4 (A-D)</option>
                                    <option value={5}>5 (A-E)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                    Marks
                                </label>
                                <input
                                    type="number"
                                    value={examForm.totalMarks}
                                    onChange={(e) =>
                                        setExamForm((p) => ({
                                            ...p,
                                            totalMarks: Number(e.target.value),
                                        }))
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                                />
                            </div>
                        </div>
                        <button
                            type="submit"
                            disabled={savingAction}
                            className="w-full h-10 rounded-xl bg-primary text-white text-xs font-black"
                        >
                            {savingAction ? "Creating..." : "Create Exam & Open Answer Key"}
                        </button>
                    </form>
                </div>
            )}

            {/* Add / Edit Student Modal */}
            {showStudentModal && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
                    <form
                        onSubmit={handleSaveStudent}
                        className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl"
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
                            onChange={(e) => setStudentForm((p) => ({ ...p, fullName: e.target.value }))}
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <select
                                value={studentForm.sex}
                                onChange={(e) => setStudentForm((p) => ({ ...p, sex: e.target.value }))}
                                className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                            >
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                            </select>
                            <select
                                required
                                value={studentForm.classId}
                                onChange={(e) => setStudentForm((p) => ({ ...p, classId: e.target.value }))}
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
                <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
                    <form
                        onSubmit={handleCreateExaminer}
                        className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">
                                Create Examiner Account
                            </h3>
                            <button type="button" onClick={() => setShowCreateExaminer(false)}>
                                <X className="h-4 w-4 text-slate-500" />
                            </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="text"
                                required
                                placeholder="First Name"
                                value={examinerForm.firstName}
                                onChange={(e) =>
                                    setExaminerForm((p) => ({ ...p, firstName: e.target.value }))
                                }
                                className="h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                            />
                            <input
                                type="text"
                                required
                                placeholder="Last Name"
                                value={examinerForm.lastName}
                                onChange={(e) =>
                                    setExaminerForm((p) => ({ ...p, lastName: e.target.value }))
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
                        <button
                            type="submit"
                            disabled={savingAction}
                            className="w-full h-10 rounded-xl bg-primary text-white text-xs font-black"
                        >
                            {savingAction ? "Provisioning..." : "Create Examiner"}
                        </button>
                    </form>
                </div>
            )}

            {/* Reject Script Modal */}
            {rejectTarget && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
                        <h3 className="text-base font-black text-slate-900">
                            Reject Script for Re-Grading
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
