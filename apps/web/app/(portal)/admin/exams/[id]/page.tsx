"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
    ChevronLeft,
    ChevronRight,
    Copy,
    Pencil,
    Save,
    PackageCheck,
    Loader2,
    QrCode,
    Upload,
    Download,
    FileSpreadsheet,
    FileText,
    RotateCcw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import QRCode from "qrcode";
import {
    buildStandardSheetGeometry,
    encodeOmrUnifiedQrPayload,
    normalizeMarkingMode,
} from "@repo/omr-core";
import {
    getOmrExamDetail,
    updateOmrAnswerKey,
    updateOmrExamMarkingMode,
    updateOmrExamDetails,
    duplicateOmrExam,
    copyOmrExamAnswerKey,
    toggleOmrExamPublishStatus,
    generateOmrAnswerKeySample,
    uploadOmrAnswerKeyFile,
} from "@/app/actions/omr";
import {
    OmrExamFormModal,
    type OmrExamFormLookups,
    type OmrExamFormSubmitPayload,
} from "@/components/omr/OmrExamFormModal";
import {
    exportOmrSheetPdf,
    exportOmrBatchStudentSheetsPdf,
    formatOmrDuration,
    type OmrSheetCandidate,
} from "@/lib/omr-sheet-pdf";
import { getHtmlOmrGridVisualSpec } from "@/lib/omr-grid-layout";

function normalizeHexColor(value: string | undefined | null, fallback: string): string {
    const clean = (value || "").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean;
    if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
        return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
    }
    return fallback;
}

function getContrastTextColor(hex: string): string {
    const clean = normalizeHexColor(hex, "#141f52").slice(1);
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.62 ? "#0F172A" : "#FFFFFF";
}

function hexWithAlpha(hex: string, alphaHex: string): string {
    return `${normalizeHexColor(hex, "#141f52")}${alphaHex}`;
}

export default function OmrExamDetailPage() {
    const params = useParams();
    const router = useRouter();
    const examId = params?.id as string;
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const [loading, setLoading] = useState(true);
    const [isPending, startTransition] = useTransition();
    const [uploadingKey, setUploadingKey] = useState(false);
    const [downloadingFormat, setDownloadingFormat] = useState<string | null>(null);
    const [exportingPdf, setExportingPdf] = useState(false);
    const [exportingBatchPdf, setExportingBatchPdf] = useState(false);
    const [updatingMode, setUpdatingMode] = useState(false);

    const [exam, setExam] = useState<any>(null);
    const [students, setStudents] = useState<any[]>([]);
    const [studentSheets, setStudentSheets] = useState<any[]>([]);
    const [lookups, setLookups] = useState<OmrExamFormLookups>({
        classes: [],
        subjects: [],
        examiners: [],
        sessions: [],
    });
    const [answerKeySources, setAnswerKeySources] = useState<any[]>([]);
    const [copySourceExamId, setCopySourceExamId] = useState("");
    const [modalState, setModalState] = useState<{
        open: boolean;
        mode: "edit" | "duplicate";
    }>({ open: false, mode: "edit" });
    const [modalError, setModalError] = useState<string | null>(null);
    const [previewStudentIndex, setPreviewStudentIndex] = useState(0);
    const [schoolName, setSchoolName] = useState("GenAlpha OMR School");
    const [schoolInfo, setSchoolInfo] = useState<{
        address?: string;
        email?: string;
        phone?: string;
        slogan?: string;
        logoUrl?: string;
        themePrimary?: string;
        themeSecondary?: string;
    }>({});
    const [answerKey, setAnswerKey] = useState<Record<string, string[]>>({});
    const [activeTab, setActiveTab] = useState<"answer-key" | "sheet-preview">("answer-key");
    const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    const loadDetail = async () => {
        setLoading(true);
        const res = await getOmrExamDetail(examId);
        if (res.success && res.exam) {
            setExam(res.exam);
            setStudents(res.students || []);
            setStudentSheets(res.studentSheets || []);
            if ((res as any).lookups) setLookups((res as any).lookups);
            setAnswerKeySources((res as any).answerKeySources || []);
            if (res.schoolName) setSchoolName(res.schoolName);
            if (res.schoolInfo) setSchoolInfo(res.schoolInfo);
            setAnswerKey(res.exam.answerKey || {});
        }
        setLoading(false);
    };

    useEffect(() => {
        if (typeof window !== "undefined") {
            const tab = new URLSearchParams(window.location.search).get("tab");
            if (tab === "sheet-preview") {
                setActiveTab("sheet-preview");
            }
        }
    }, [examId]);

    useEffect(() => {
        if (examId) loadDetail();
    }, [examId]);

    if (loading) {
        return (
            <div className="p-16 flex items-center justify-center text-slate-500 font-bold">
                <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading exam details...
            </div>
        );
    }

    if (!exam) {
        return (
            <div className="p-12 bg-white rounded-3xl border border-slate-200 text-center space-y-3">
                <div className="text-base font-black text-slate-900">Exam Not Found</div>
                <Button asChild variant="outline" size="sm">
                    <Link href="/admin/exams">Back to OMR Exams</Link>
                </Button>
            </div>
        );
    }

    const options = exam.optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
    const questions = Array.from({ length: exam.totalQuestions }, (_, idx) => idx + 1);
    const htmlGrid = getHtmlOmrGridVisualSpec(exam.totalQuestions);
    const configuredQuestionsCount = questions.filter(
        (q) => (answerKey[String(q)]?.length || 0) > 0
    ).length;

    const sheetPrimary = normalizeHexColor(schoolInfo.themePrimary, "#141f52");
    const sheetSecondary = normalizeHexColor(schoolInfo.themeSecondary, "#FFD700");
    const sheetPrimaryFg = getContrastTextColor(sheetPrimary);
    const sheetSecondaryFg = getContrastTextColor(sheetSecondary);
    const schoolInitials = (schoolName || "OMR")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || "")
        .join("");

    const isAutomaticMode = exam.markingMode === "AUTOMATIC";
    const sheetByStudentId = new Map<string, any>(
        (studentSheets || []).map((sh: any) => [sh.studentId, sh])
    );
    const automaticCandidates: Array<
        OmrSheetCandidate & { studentId: string; status: string; gradedAt: string | null }
    > = students.map((st: any) => {
        const sh = sheetByStudentId.get(st.id);
        const fullName = sh?.studentName || st.fullName || st.admissionNumber;
        return {
            studentId: st.id,
            fullName,
            admissionNumber: st.admissionNumber,
            barcode: sh?.barcode || "",
            status: sh?.status || "ISSUED",
            gradedAt: sh?.gradedAt || null,
        };
    });
    const safePreviewIdx =
        automaticCandidates.length > 0
            ? Math.min(previewStudentIndex, automaticCandidates.length - 1)
            : 0;
    const previewCandidate =
        isAutomaticMode && automaticCandidates.length > 0
            ? automaticCandidates[safePreviewIdx]
            : null;
    const unifiedPreviewQr = (() => {
        if (!exam?.examCode) return null;
        try {
            const geo = buildStandardSheetGeometry({
                headerHeightMm: 27,
                totalQuestions: exam.totalQuestions,
                optionsCount: options.length,
            });
            const payload = encodeOmrUnifiedQrPayload({
                examId: exam.id,
                examCode: exam.examCode,
                markingMode: previewCandidate
                    ? "AUTOMATIC"
                    : normalizeMarkingMode(exam.markingMode),
                totalQuestions: exam.totalQuestions,
                optionsCount: options.length,
                gridStartYPage1Mm: geo.gridStartYPage1Mm,
                studentBarcode: previewCandidate?.barcode,
                studentIdentifier: previewCandidate?.admissionNumber,
            });
            const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
            return { size: qr.modules.size, data: qr.modules.data };
        } catch {
            return null;
        }
    })();

    const classLabel = `${exam.class?.name || ""}${exam.classArm?.name ? ` ${exam.classArm.name}` : ""}`.trim();
    const examTitleMeta = classLabel ? `${exam.title} (${classLabel})` : exam.title;

    const toggleOption = (qNum: number, opt: string) => {
        const key = String(qNum);
        setAnswerKey((prev) => {
            const current = prev[key] || [];
            const next = current.includes(opt) ? current.filter((x) => x !== opt) : [opt];
            return { ...prev, [key]: next };
        });
    };

    const handleSaveAnswerKey = () => {
        setStatusMessage(null);
        startTransition(async () => {
            const res = await updateOmrAnswerKey(exam.id, answerKey);
            if (res.success) {
                setStatusMessage({ type: "success", text: "Correct answers saved." });
                await loadDetail();
            } else {
                setStatusMessage({ type: "error", text: res.error || "Could not save answers." });
            }
        });
    };

    const handleDownloadSample = async (format: "xlsx" | "txt" | "docx") => {
        setStatusMessage(null);
        setDownloadingFormat(format);
        try {
            const res = await generateOmrAnswerKeySample(exam.id, format);
            if (!res.success || !res.base64 || !res.fileName) {
                setStatusMessage({
                    type: "error",
                    text: res.error || "Could not download the sample file.",
                });
                return;
            }
            const binaryStr = window.atob(res.base64);
            const bytes = new Uint8Array(binaryStr.length);
            for (let i = 0; i < binaryStr.length; i++) {
                bytes[i] = binaryStr.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: res.mimeType });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = res.fileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        } catch (err: any) {
            setStatusMessage({
                type: "error",
                text: err?.message || "Could not download sample file.",
            });
        } finally {
            setDownloadingFormat(null);
        }
    };

    const handleToggleMarkingMode = async (nextMode: "MANUAL" | "AUTOMATIC") => {
        if (!exam || updatingMode || exam.markingMode === nextMode) return;
        setUpdatingMode(true);
        setStatusMessage(null);
        try {
            const res = await updateOmrExamMarkingMode(exam.id, nextMode);
            if (!res.success) {
                setStatusMessage({
                    type: "error",
                    text: res.error || "Could not change answer sheet mode.",
                });
                return;
            }
            setStatusMessage({
                type: "success",
                text:
                    nextMode === "AUTOMATIC"
                        ? `Switched to Automatic Mode (${res.sheetsCount} personalized student sheets ready to print).`
                        : "Switched to Manual Mode (blank student details on printed sheets).",
            });
            await loadDetail();
        } catch (err: any) {
            setStatusMessage({
                type: "error",
                text: err?.message || "Could not switch answer sheet mode.",
            });
        } finally {
            setUpdatingMode(false);
        }
    };

    const handleExportSheetPdf = async () => {
        if (!exam || exportingPdf) return;
        setExportingPdf(true);
        setStatusMessage(null);
        try {
            const fileName = await exportOmrSheetPdf({
                exam,
                schoolName,
                schoolInfo,
                candidate:
                    isAutomaticMode && previewCandidate
                        ? {
                            fullName: previewCandidate.fullName,
                            admissionNumber: previewCandidate.admissionNumber,
                            barcode: previewCandidate.barcode,
                        }
                        : undefined,
            });
            setStatusMessage({
                type: "success",
                text: `Downloaded OMR Answer Sheet (${fileName}).`,
            });
        } catch (err: any) {
            setStatusMessage({
                type: "error",
                text: err?.message || "Could not download OMR sheet PDF.",
            });
        } finally {
            setExportingPdf(false);
        }
    };

    const handleExportBatchPdf = async () => {
        if (!exam || exportingBatchPdf || automaticCandidates.length === 0) return;
        setExportingBatchPdf(true);
        setStatusMessage(null);
        try {
            const candidatesPayload: OmrSheetCandidate[] = automaticCandidates.map((c) => ({
                fullName: c.fullName,
                admissionNumber: c.admissionNumber,
                barcode: c.barcode,
            }));
            const fileName = await exportOmrBatchStudentSheetsPdf(
                {
                    exam,
                    schoolName,
                    schoolInfo,
                },
                candidatesPayload
            );
            setStatusMessage({
                type: "success",
                text: `Downloaded all ${candidatesPayload.length} student answer sheets (${fileName}).`,
            });
        } catch (err: any) {
            setStatusMessage({
                type: "error",
                text: err?.message || "Could not download student answer sheets.",
            });
        } finally {
            setExportingBatchPdf(false);
        }
    };

    const handleBulkFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setStatusMessage(null);
        setUploadingKey(true);
        try {
            const formData = new FormData();
            formData.append("examId", exam.id);
            formData.append("file", file);

            const res = await uploadOmrAnswerKeyFile(formData);
            if (!res.success || !res.answerKey) {
                setStatusMessage({
                    type: "error",
                    text: res.error || "Could not read answers from the uploaded file.",
                });
                return;
            }

            setAnswerKey(res.answerKey);
            const missingNote =
                res.missingQuestions && res.missingQuestions.length > 0
                    ? ` (Missing questions: ${res.missingQuestions.slice(0, 10).join(", ")}${res.missingQuestions.length > 10 ? "..." : ""
                    })`
                    : "";
            setStatusMessage({
                type: "success",
                text: `Saved ${res.matchedCount} of ${res.totalQuestions} answers from "${file.name}".${missingNote}`,
            });
        } catch (err: any) {
            setStatusMessage({
                type: "error",
                text: err?.message || "Error uploading answer file.",
            });
        } finally {
            setUploadingKey(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        }
    };

    const handleTogglePublish = (nextPublished: boolean) => {
        setStatusMessage(null);
        startTransition(async () => {
            if (nextPublished) {
                await updateOmrAnswerKey(exam.id, answerKey);
            }
            const res = await toggleOmrExamPublishStatus(exam.id, nextPublished);
            if (res.success) {
                setStatusMessage({
                    type: "success",
                    text: nextPublished
                        ? `Exam published! Examiners can now download and mark this exam in the mobile app (Pack v${(res as any).version}).`
                        : "Exam unpublished. It is now hidden from examiners until you publish it again.",
                });
                await loadDetail();
            } else {
                setStatusMessage({
                    type: "error",
                    text: res.error || "Could not update exam publish status.",
                });
            }
        });
    };

    const handleExamModalSubmit = (payload: OmrExamFormSubmitPayload) => {
        setModalError(null);
        setStatusMessage(null);
        startTransition(async () => {
            if (payload.mode === "duplicate") {
                const res = await duplicateOmrExam(exam.id, {
                    title: payload.title,
                    examCode: payload.examCode,
                    sessionId: payload.sessionId,
                    termId: payload.termId,
                    termName: payload.termName,
                    classId: payload.classId,
                    classArmId: payload.classArmId,
                    subjectId: payload.subjectId,
                    autoCreateSubject: payload.autoCreateSubject,
                    examinerId: payload.examinerId,
                    totalQuestions: payload.totalQuestions,
                    optionsCount: payload.optionsCount,
                    totalMarks: payload.totalMarks,
                    passingScore: payload.passingScore,
                    durationMinutes: payload.durationMinutes,
                    negativeMarkValue: payload.negativeMarkValue,
                    multipleBubbleRule: payload.multipleBubbleRule,
                    markingMode: payload.markingMode,
                    copyAnswerKey: payload.copyAnswerKey,
                    publishImmediately: payload.publishImmediately,
                });
                if (!res.success || !res.examId) {
                    setModalError(res.error || "Could not duplicate OMR exam.");
                    return;
                }
                setModalState({ open: false, mode: "duplicate" });
                router.push(`/admin/exams/${res.examId}?tab=sheet-preview`);
                return;
            }

            const res = await updateOmrExamDetails(exam.id, {
                title: payload.title,
                examCode: payload.examCode,
                sessionId: payload.sessionId,
                termId: payload.termId,
                termName: payload.termName,
                classId: payload.classId,
                classArmId: payload.classArmId || null,
                subjectId: payload.subjectId,
                autoCreateSubject: payload.autoCreateSubject,
                examinerId: payload.examinerId || null,
                totalQuestions: payload.totalQuestions,
                optionsCount: payload.optionsCount,
                totalMarks: payload.totalMarks,
                passingScore: payload.passingScore,
                durationMinutes: payload.durationMinutes,
                negativeMarkValue: payload.negativeMarkValue,
                multipleBubbleRule: payload.multipleBubbleRule,
                markingMode: payload.markingMode,
            });
            if (!res.success) {
                setModalError(res.error || "Could not save exam updates.");
                return;
            }
            setModalState({ open: false, mode: "edit" });
            setStatusMessage({
                type: "success",
                text: res.movedToDraftReason
                    ? `Exam updated. ${res.movedToDraftReason}`
                    : res.reprintRecommended
                      ? "Exam info & class updated cleanly! Switched to Printable Answer Sheet so you can print the updated copy."
                      : "Exam info & settings updated.",
            });
            if (res.reprintRecommended) {
                setActiveTab("sheet-preview");
            }
            await loadDetail();
        });
    };

    const handleCopyKeyFromExam = () => {
        if (!copySourceExamId) return;
        setStatusMessage(null);
        startTransition(async () => {
            const res = await copyOmrExamAnswerKey(exam.id, copySourceExamId);
            if (!res.success) {
                setStatusMessage({
                    type: "error",
                    text: res.error || "Could not copy answer key from selected exam.",
                });
                return;
            }
            if (res.answerKey) setAnswerKey(res.answerKey);
            setStatusMessage({
                type: "success",
                text: `Copied ${res.copiedCount} of ${res.totalQuestions} answers from "${res.sourceTitle}" (${res.sourceExamCode}).`,
            });
            setCopySourceExamId("");
            await loadDetail();
        });
    };

    return (
        <div className="space-y-6 pb-12">
            {/* Top Navigation & Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs print:hidden">
                <div className="space-y-1.5">
                    <Link
                        href="/admin/exams"
                        className="inline-flex items-center text-xs font-bold text-slate-500 hover:text-slate-900"
                    >
                        <ChevronLeft className="h-4 w-4 mr-1" /> Back to OMR Examinations
                    </Link>
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <h1 className="text-2xl font-black text-slate-900 tracking-tight">{exam.title}</h1>
                        <span className="text-xs font-mono font-black px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {exam.examCode}
                        </span>
                        <span
                            className={`text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full ${exam.status === "PUBLISHED"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                        >
                            {exam.status === "PUBLISHED" ? "Published" : "Draft"}
                        </span>
                        <div
                            className="inline-flex items-center p-0.5 rounded-full bg-slate-100 border border-slate-200"
                            role="group"
                            aria-label="Answer Sheet Mode"
                        >
                            <button
                                type="button"
                                disabled={updatingMode}
                                onClick={() => handleToggleMarkingMode("MANUAL")}
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide transition-all ${!isAutomaticMode
                                        ? "bg-slate-900 text-white shadow-xs"
                                        : "text-slate-600 hover:text-slate-900"
                                    }`}
                            >
                                Manual Mode
                            </button>
                            <button
                                type="button"
                                disabled={updatingMode}
                                onClick={() => handleToggleMarkingMode("AUTOMATIC")}
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide transition-all inline-flex items-center gap-1 ${isAutomaticMode
                                        ? "bg-indigo-600 text-white shadow-xs"
                                        : "text-slate-600 hover:text-indigo-700"
                                    }`}
                            >
                                {updatingMode && isAutomaticMode === false ? (
                                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                ) : (
                                    <QrCode className="h-2.5 w-2.5" />
                                )}
                                Automatic Mode
                            </button>
                        </div>
                    </div>
                    <p className="text-xs text-slate-500 font-medium">
                        {exam.subject?.name} • {exam.class?.name}
                        {exam.classArm?.name ? ` (${exam.classArm.name})` : ""} •{" "}
                        {exam.sessionName || exam.session?.name || "Current Session"} •{" "}
                        {exam.termName || "First Term"} • Time Allowed: {formatOmrDuration(exam.durationMinutes)} •{" "}
                        {exam.totalQuestions} Questions ({exam.optionsCount} Choices) • {students.length} Students in Class
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            setModalError(null);
                            setModalState({ open: true, mode: "edit" });
                        }}
                        disabled={isPending}
                        className="rounded-xl font-bold text-xs h-10 px-3.5"
                    >
                        <Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit Info &amp; Class
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            setModalError(null);
                            setModalState({ open: true, mode: "duplicate" });
                        }}
                        disabled={isPending}
                        className="rounded-xl font-bold text-xs h-10 px-3.5 border-indigo-200 text-indigo-800 hover:bg-indigo-50"
                    >
                        <Copy className="h-3.5 w-3.5 mr-1.5" /> Duplicate
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleSaveAnswerKey}
                        disabled={isPending}
                        className="rounded-xl font-bold text-xs h-10 px-4"
                    >
                        <Save className="h-4 w-4 mr-1.5" /> Save Answers
                    </Button>
                    {exam.status === "PUBLISHED" ? (
                        <>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleTogglePublish(false)}
                                disabled={isPending}
                                className="rounded-xl font-bold text-xs h-10 px-4 border-amber-300 text-amber-800 hover:bg-amber-50"
                            >
                                Unpublish Exam
                            </Button>
                            <Button
                                size="sm"
                                onClick={() => handleTogglePublish(true)}
                                disabled={isPending}
                                className="rounded-xl font-bold text-xs h-10 px-4 bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                                {isPending ? (
                                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                                ) : (
                                    <PackageCheck className="h-4 w-4 mr-1.5" />
                                )}
                                Update Published Exam
                            </Button>
                        </>
                    ) : (
                        <Button
                            size="sm"
                            onClick={() => handleTogglePublish(true)}
                            disabled={isPending}
                            className="rounded-xl font-bold text-xs h-10 px-5 bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                            {isPending ? (
                                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                            ) : (
                                <PackageCheck className="h-4 w-4 mr-1.5" />
                            )}
                            Publish Exam for Marking
                        </Button>
                    )}
                </div>
            </div>

            {statusMessage && (
                <div
                    className={`p-4 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-between print:hidden ${statusMessage.type === "success"
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-rose-50 border-rose-200 text-rose-800"
                        }`}
                >
                    <span>{statusMessage.text}</span>
                    <button
                        type="button"
                        onClick={() => setStatusMessage(null)}
                        className="text-xs font-black ml-4"
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Tabs (2 Sub-sections) */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 print:hidden">
                <button
                    type="button"
                    onClick={() => setActiveTab("answer-key")}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${activeTab === "answer-key"
                            ? "bg-primary text-white shadow-xs"
                            : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                        }`}
                >
                    1. Answer Key ({configuredQuestionsCount}/{exam.totalQuestions} Set)
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab("sheet-preview")}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${activeTab === "sheet-preview"
                            ? "bg-primary text-white shadow-xs"
                            : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                        }`}
                >
                    2. Printable Answer Sheet
                </button>
            </div>

            {/* TAB 1: ANSWER KEY GRID & FILE UPLOAD */}
            {activeTab === "answer-key" && (
                <div className="space-y-4">
                    {/* Upload Answers from File Card */}
                    <Card className="rounded-3xl border-slate-200 bg-white shadow-xs">
                        <CardHeader className="border-b border-slate-100 bg-slate-50/50 px-6 py-4">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                <div>
                                    <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                                        <Upload className="h-4 w-4 text-indigo-600" />
                                        Upload Answers from a File (Excel, Word, or Text)
                                    </CardTitle>
                                    <CardDescription className="text-xs mt-0.5">
                                        Download a sample file for this {exam.totalQuestions}-question exam, fill in the correct answers, and upload it here.
                                    </CardDescription>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[11px] font-bold text-slate-500 mr-1">
                                        Download Sample:
                                    </span>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={downloadingFormat !== null}
                                        onClick={() => handleDownloadSample("xlsx")}
                                        className="rounded-xl text-xs font-bold h-8 px-3"
                                    >
                                        {downloadingFormat === "xlsx" ? (
                                            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                                        ) : (
                                            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                                        )}
                                        Excel Sample
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={downloadingFormat !== null}
                                        onClick={() => handleDownloadSample("txt")}
                                        className="rounded-xl text-xs font-bold h-8 px-3"
                                    >
                                        {downloadingFormat === "txt" ? (
                                            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                                        ) : (
                                            <FileText className="h-3.5 w-3.5 mr-1 text-slate-600" />
                                        )}
                                        Text Sample
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={downloadingFormat !== null}
                                        onClick={() => handleDownloadSample("docx")}
                                        className="rounded-xl text-xs font-bold h-8 px-3"
                                    >
                                        {downloadingFormat === "docx" ? (
                                            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                                        ) : (
                                            <Download className="h-3.5 w-3.5 mr-1 text-blue-600" />
                                        )}
                                        Word Sample
                                    </Button>

                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept=".txt,.csv,.xlsx,.xls,.doc,.docx"
                                        onChange={handleBulkFileUpload}
                                        className="hidden"
                                    />
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={uploadingKey}
                                        onClick={() => fileInputRef.current?.click()}
                                        className="rounded-xl text-xs font-bold h-8 px-4 bg-indigo-600 hover:bg-indigo-700 text-white"
                                    >
                                        {uploadingKey ? (
                                            <>
                                                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                                                Uploading...
                                            </>
                                        ) : (
                                            <>
                                                <Upload className="h-3.5 w-3.5 mr-1.5" />
                                                Upload Answer File
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </div>
                        </CardHeader>
                    </Card>

                    {/* Answer Key Interactive Grid */}
                    <Card className="rounded-3xl border-slate-200 bg-white shadow-xs">
                        <CardHeader className="border-b border-slate-100 bg-slate-50/50 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <CardTitle className="text-base font-black text-slate-900">
                                    Correct Answers ({configuredQuestionsCount} of {exam.totalQuestions} Set)
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Click the correct answer choice for each question, then click &ldquo;Save Answers&rdquo; or &ldquo;Publish Exam for Marking&rdquo; above.
                                </CardDescription>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                {answerKeySources.length > 0 && (
                                    <div className="flex items-center gap-1.5">
                                        <select
                                            value={copySourceExamId}
                                            onChange={(e) => setCopySourceExamId(e.target.value)}
                                            className="h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold max-w-[200px]"
                                        >
                                            <option value="">Copy Key from Exam...</option>
                                            {answerKeySources.map((src) => (
                                                <option key={src.id} value={src.id}>
                                                    {src.examCode} • {src.title} ({src.configuredCount}Q)
                                                </option>
                                            ))}
                                        </select>
                                        <button
                                            type="button"
                                            disabled={!copySourceExamId || isPending}
                                            onClick={handleCopyKeyFromExam}
                                            className="px-3 h-8 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-xs font-bold text-indigo-800 inline-flex items-center gap-1"
                                        >
                                            <Copy className="h-3 w-3" /> Pull Key
                                        </button>
                                    </div>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setAnswerKey({})}
                                    className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 inline-flex items-center gap-1"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Clear All Answers
                                </button>
                            </div>
                        </CardHeader>
                        <CardContent className="p-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                                {questions.map((qNum) => {
                                    const selected = answerKey[String(qNum)] || [];
                                    return (
                                        <div
                                            key={qNum}
                                            className={`flex items-center justify-between p-2.5 rounded-xl border ${selected.length > 0
                                                    ? "border-slate-300 bg-slate-50/80"
                                                    : "border-dashed border-slate-200 bg-white"
                                                }`}
                                        >
                                            <span className="text-xs font-black text-slate-700 w-7">
                                                {qNum}.
                                            </span>
                                            <div className="flex items-center gap-1.5">
                                                {options.map((opt) => {
                                                    const active = selected.includes(opt);
                                                    return (
                                                        <button
                                                            key={opt}
                                                            type="button"
                                                            onClick={() => toggleOption(qNum, opt)}
                                                            className={`h-7 w-7 rounded-full text-xs font-black transition-all flex items-center justify-center border ${active
                                                                    ? "bg-slate-900 text-white border-slate-900 scale-105 shadow-xs"
                                                                    : "bg-white text-slate-600 border-slate-300 hover:border-slate-500"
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
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* TAB 2: PRINTABLE OMR ANSWER SHEET PREVIEW */}
            {activeTab === "sheet-preview" && (
                <div className="space-y-4">
                    <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3 print:hidden">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1.5">
                                <div className="text-xs font-medium text-slate-600">
                                    Ready-to-print A4 answer sheet with your school logo, school colors, exam verification code, and clear shading circles.
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600">
                                    <span className="inline-flex items-center gap-1.5">
                                        <span
                                            className="h-3.5 w-3.5 rounded-full border border-slate-300 inline-block"
                                            style={{ backgroundColor: sheetPrimary }}
                                        />
                                        Main Color
                                    </span>
                                    <span className="inline-flex items-center gap-1.5">
                                        <span
                                            className="h-3.5 w-3.5 rounded-full border border-slate-300 inline-block"
                                            style={{ backgroundColor: sheetSecondary }}
                                        />
                                        Accent Color
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                        {schoolInfo.logoUrl ? "School Logo Added" : "No School Logo Uploaded"}
                                    </span>
                                    {isAutomaticMode && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                                            <QrCode className="h-3 w-3" /> Personalized Student Sheets ({automaticCandidates.length})
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {isAutomaticMode && (
                                    <Button
                                        type="button"
                                        onClick={handleExportBatchPdf}
                                        disabled={exportingBatchPdf || automaticCandidates.length === 0}
                                        variant="outline"
                                        className="rounded-xl font-bold text-xs h-9 px-4 border-indigo-300 text-indigo-800 hover:bg-indigo-50"
                                    >
                                        {exportingBatchPdf ? (
                                            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                                        ) : (
                                            <Download className="h-4 w-4 mr-1.5" />
                                        )}
                                        {exportingBatchPdf
                                            ? "Preparing PDF..."
                                            : `Download All Students' Sheets (${automaticCandidates.length} Pages)`}
                                    </Button>
                                )}
                                <Button
                                    type="button"
                                    onClick={handleExportSheetPdf}
                                    disabled={exportingPdf || (isAutomaticMode && !previewCandidate)}
                                    style={{ backgroundColor: sheetPrimary, color: sheetPrimaryFg }}
                                    className="rounded-xl font-bold text-xs h-9 px-4 shrink-0 hover:opacity-90"
                                >
                                    {exportingPdf ? (
                                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                                    ) : (
                                        <Download className="h-4 w-4 mr-1.5" />
                                    )}
                                    {exportingPdf
                                        ? "Preparing PDF..."
                                        : isAutomaticMode && previewCandidate
                                            ? "Download Selected Student Sheet (PDF)"
                                            : "Download Blank Answer Sheet (PDF)"}
                                </Button>
                            </div>
                        </div>

                        {isAutomaticMode && (
                            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                {automaticCandidates.length > 0 ? (
                                    <>
                                        <div className="flex items-center gap-2 flex-1">
                                            <span className="text-[11px] font-black uppercase text-slate-500 shrink-0">
                                                Preview Student:
                                            </span>
                                            <select
                                                value={safePreviewIdx}
                                                onChange={(e) => setPreviewStudentIndex(Number(e.target.value))}
                                                className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 max-w-md w-full"
                                            >
                                                {automaticCandidates.map((cand, idx) => (
                                                    <option key={cand.studentId} value={idx}>
                                                        {cand.fullName} ({cand.admissionNumber}) &bull; [{cand.barcode}]
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                disabled={safePreviewIdx <= 0}
                                                onClick={() => setPreviewStudentIndex((i) => Math.max(0, i - 1))}
                                                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold inline-flex items-center"
                                            >
                                                <ChevronLeft className="h-3.5 w-3.5 mr-0.5" /> Previous
                                            </button>
                                            <span className="text-xs font-mono font-bold text-slate-600 px-2">
                                                {safePreviewIdx + 1} / {automaticCandidates.length}
                                            </span>
                                            <button
                                                type="button"
                                                disabled={safePreviewIdx >= automaticCandidates.length - 1}
                                                onClick={() =>
                                                    setPreviewStudentIndex((i) =>
                                                        Math.min(automaticCandidates.length - 1, i + 1)
                                                    )
                                                }
                                                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold inline-flex items-center"
                                            >
                                                Next <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                                            </button>
                                        </div>
                                    </>
                                ) : (
                                    <div className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl w-full">
                                        No students found in {exam.class?.name || "this class"} yet. Add students to this class first so you can print their personalized answer sheets.
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Printable Sheet Container */}
                    <div
                        className="omr-sheet-paper bg-white border-2 p-8 rounded-none max-w-4xl mx-auto shadow-lg relative min-h-[1160px] flex flex-col text-slate-900 print:shadow-none print:max-w-none print:w-full"
                        style={{
                            borderColor: sheetPrimary,
                            backgroundColor: "#FFFFFF",
                            color: "#0F172A",
                            WebkitPrintColorAdjust: "exact",
                            printColorAdjust: "exact",
                        }}
                    >
                        {/* 4 Larger 7mm-proportion Black Corner Fiducial Markers with clean white halos */}
                        <div className="h-7 w-7 bg-black absolute top-3.5 left-3.5 ring-4 ring-white" />
                        <div className="h-7 w-7 bg-black absolute top-3.5 right-3.5 ring-4 ring-white" />
                        <div className="h-7 w-7 bg-black absolute bottom-3.5 left-3.5 ring-4 ring-white" />
                        <div className="h-7 w-7 bg-black absolute bottom-3.5 right-3.5 ring-4 ring-white" />

                        <div className="px-5 py-2 flex-1 flex flex-col gap-3.5">
                            {/* Dual-tone Theme Accent Stripe */}
                            <div className="h-2 w-full flex overflow-hidden rounded-full">
                                <div className="h-full flex-[3]" style={{ backgroundColor: sheetPrimary }} />
                                <div className="h-full flex-1" style={{ backgroundColor: sheetSecondary }} />
                            </div>

                            {/* Compact School Header + Clean Top-Right Exam Summary Card (NO tiny corner QR) */}
                            <div
                                className="border-b-2 pb-3 pt-2.5 px-4 rounded-t-lg flex items-center justify-between gap-4"
                                style={{
                                    borderColor: sheetPrimary,
                                    backgroundColor: hexWithAlpha(sheetPrimary, "08"),
                                }}
                            >
                                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                    {schoolInfo.logoUrl ? (
                                        <div
                                            className="h-14 w-14 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden shadow-xs"
                                            style={{
                                                border: `2px solid ${sheetSecondary}`,
                                                boxShadow: `0 0 0 1px ${hexWithAlpha(sheetPrimary, "33")}`,
                                            }}
                                        >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={schoolInfo.logoUrl}
                                                alt={`${schoolName} Logo`}
                                                className="h-full w-full object-contain"
                                            />
                                        </div>
                                    ) : (
                                        <div
                                            className="h-14 w-14 rounded-xl flex items-center justify-center shrink-0 font-black text-base tracking-tight shadow-xs"
                                            style={{
                                                backgroundColor: sheetPrimary,
                                                color: sheetPrimaryFg,
                                                border: `2px solid ${sheetSecondary}`,
                                            }}
                                        >
                                            {schoolInitials || "OMR"}
                                        </div>
                                    )}

                                    <div className="min-w-0 flex-1">
                                        <div
                                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-widest mb-1"
                                            style={{
                                                backgroundColor: sheetSecondary,
                                                color: sheetSecondaryFg,
                                            }}
                                        >
                                            {isAutomaticMode && previewCandidate
                                                ? "GENALPHA OMR • AUTOMATIC SHEET"
                                                : "GENALPHA OMR • MANUAL SHEET"}
                                        </div>
                                        <h2
                                            className="text-lg font-black uppercase leading-tight truncate"
                                            style={{ color: sheetPrimary }}
                                        >
                                            {schoolName}
                                        </h2>
                                        {schoolInfo.slogan && (
                                            <div className="text-[10.5px] font-semibold italic text-slate-700 mt-0.5 truncate">
                                                &ldquo;{schoolInfo.slogan}&rdquo;
                                            </div>
                                        )}
                                        {(schoolInfo.address || schoolInfo.phone || schoolInfo.email) && (
                                            <div className="text-[9.5px] text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                                                {schoolInfo.address && <span>{schoolInfo.address}</span>}
                                                {schoolInfo.phone && <span>Tel: {schoolInfo.phone}</span>}
                                                {schoolInfo.email && <span>Email: {schoolInfo.email}</span>}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div
                                    className="border-2 bg-white overflow-hidden shrink-0 rounded-md w-[178px]"
                                    style={{ borderColor: sheetPrimary }}
                                >
                                    <div
                                        className="px-2.5 py-1 text-[10px] font-mono font-black uppercase tracking-wider text-center"
                                        style={{
                                            backgroundColor: sheetPrimary,
                                            color: sheetPrimaryFg,
                                            borderBottom: `2px solid ${sheetSecondary}`,
                                        }}
                                    >
                                        {exam.examCode}
                                    </div>
                                    <div className="grid grid-cols-3 divide-x divide-slate-200 px-1.5 py-1.5 text-center">
                                        <div>
                                            <div className="text-[7px] font-bold uppercase text-slate-500">
                                                Questions
                                            </div>
                                            <div
                                                className="text-xs font-mono font-black"
                                                style={{ color: sheetPrimary }}
                                            >
                                                {exam.totalQuestions}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[7px] font-bold uppercase text-slate-500">
                                                Options
                                            </div>
                                            <div
                                                className="text-xs font-mono font-black"
                                                style={{ color: sheetPrimary }}
                                            >
                                                {exam.optionsCount}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[7px] font-bold uppercase text-slate-500">
                                                Marks
                                            </div>
                                            <div
                                                className="text-xs font-mono font-black"
                                                style={{ color: sheetPrimary }}
                                            >
                                                {exam.totalMarks}
                                            </div>
                                        </div>
                                    </div>
                                    <div
                                        className="mx-2 mb-1.5 py-0.5 rounded text-center text-[8px] font-black uppercase tracking-wider"
                                        style={{
                                            backgroundColor: hexWithAlpha(sheetPrimary, "14"),
                                            color: sheetPrimary,
                                        }}
                                    >
                                        {isAutomaticMode ? "AUTO QR MARKING" : "MANUAL MARKING"}
                                    </div>
                                </div>
                            </div>

                            {/* 5-Column Metadata Strip (Exam Title moved here + Minutes-Only Duration) */}
                            <div
                                className="grid grid-cols-12 border rounded-sm overflow-hidden text-xs divide-x"
                                style={{
                                    borderColor: sheetPrimary,
                                    backgroundColor: hexWithAlpha(sheetPrimary, "06"),
                                }}
                            >
                                <div className="col-span-3 px-2.5 py-1.5" style={{ borderColor: hexWithAlpha(sheetPrimary, "30") }}>
                                    <div
                                        className="text-[8px] font-black uppercase tracking-wider"
                                        style={{ color: sheetPrimary }}
                                    >
                                        Exam Title
                                    </div>
                                    <div className="font-extrabold text-slate-900 text-[10.5px] truncate">
                                        {examTitleMeta}
                                    </div>
                                </div>
                                <div className="col-span-3 px-2.5 py-1.5" style={{ borderColor: hexWithAlpha(sheetPrimary, "30") }}>
                                    <div
                                        className="text-[8px] font-black uppercase tracking-wider"
                                        style={{ color: sheetPrimary }}
                                    >
                                        Exam Subject
                                    </div>
                                    <div className="font-extrabold text-slate-900 text-[10.5px] truncate">
                                        {exam.subject?.name || "General"}
                                        {exam.subject?.code ? ` (${exam.subject.code})` : ""}
                                    </div>
                                </div>
                                <div className="col-span-2 px-2.5 py-1.5" style={{ borderColor: hexWithAlpha(sheetPrimary, "30") }}>
                                    <div
                                        className="text-[8px] font-black uppercase tracking-wider"
                                        style={{ color: sheetPrimary }}
                                    >
                                        Academic Session
                                    </div>
                                    <div className="font-extrabold text-slate-900 text-[10.5px] truncate">
                                        {exam.sessionName || exam.session?.name || "Current Session"}
                                    </div>
                                </div>
                                <div className="col-span-2 px-2.5 py-1.5" style={{ borderColor: hexWithAlpha(sheetPrimary, "30") }}>
                                    <div
                                        className="text-[8px] font-black uppercase tracking-wider"
                                        style={{ color: sheetPrimary }}
                                    >
                                        Term
                                    </div>
                                    <div className="font-extrabold text-slate-900 text-[10.5px] truncate">
                                        {exam.termName || "First Term"}
                                    </div>
                                </div>
                                <div className="col-span-2 px-2.5 py-1.5" style={{ borderColor: hexWithAlpha(sheetPrimary, "30") }}>
                                    <div
                                        className="text-[8px] font-black uppercase tracking-wider"
                                        style={{ color: sheetPrimary }}
                                    >
                                        Time Allowed
                                    </div>
                                    <div className="font-extrabold text-slate-900 text-[10.5px] truncate">
                                        {formatOmrDuration(exam.durationMinutes)}
                                    </div>
                                </div>
                            </div>

                            {/* 3-Column Balanced Scan Band: Candidate | UNIFIED CENTER MASTER QR | Shading Guide */}
                            <div className="grid grid-cols-12 gap-3 text-xs items-stretch">
                                {/* Left: Candidate Identification (NO Sign line) */}
                                <div
                                    className="col-span-4 border overflow-hidden rounded-sm flex flex-col bg-white"
                                    style={{ borderColor: sheetPrimary }}
                                >
                                    <div
                                        className="px-2.5 py-1 text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1.5 border-b"
                                        style={{
                                            backgroundColor: hexWithAlpha(sheetPrimary, "12"),
                                            borderColor: hexWithAlpha(sheetPrimary, "30"),
                                            color: sheetPrimary,
                                        }}
                                    >
                                        <span
                                            className="h-2 w-2 rounded-full inline-block"
                                            style={{ backgroundColor: sheetSecondary }}
                                        />
                                        Candidate Identification
                                    </div>
                                    <div className="p-2.5 flex-1 flex flex-col justify-between bg-white">
                                        {isAutomaticMode && previewCandidate ? (
                                            <div className="space-y-2">
                                                <div className="border-b border-dashed border-slate-300 pb-1.5">
                                                    <span className="font-bold uppercase text-[8.5px] text-slate-500 block">
                                                        Candidate Name
                                                    </span>
                                                    <span className="font-black text-[11.5px] uppercase block leading-snug text-slate-900">
                                                        {previewCandidate.fullName}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="font-bold uppercase text-[8.5px] text-slate-500 block">
                                                        Admission / Exam ID
                                                    </span>
                                                    <span
                                                        className="font-mono font-black text-xs"
                                                        style={{ color: sheetPrimary }}
                                                    >
                                                        {previewCandidate.admissionNumber}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="font-bold uppercase text-[8px] text-slate-500 block">
                                                        Sheet Code
                                                    </span>
                                                    <span className="text-[9.5px] font-mono font-bold text-slate-700 break-all">
                                                        {exam.examCode} • {previewCandidate.barcode}
                                                    </span>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="space-y-3 pt-1">
                                                <div>
                                                    <span className="font-bold uppercase text-[9px] text-slate-700 block mb-2.5">
                                                        Full Name:
                                                    </span>
                                                    <div
                                                        className="w-full border-b"
                                                        style={{ borderColor: sheetPrimary }}
                                                    />
                                                </div>
                                                <div>
                                                    <span className="font-bold uppercase text-[9px] text-slate-700 block mb-2.5">
                                                        Exam / Adm No.:
                                                    </span>
                                                    <div
                                                        className="w-full border-b"
                                                        style={{ borderColor: sheetPrimary }}
                                                    />
                                                </div>
                                                <div
                                                    className="text-[9.5px] font-mono font-bold pt-1"
                                                    style={{ color: sheetPrimary }}
                                                >
                                                    SHEET CODE: {exam.examCode}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Center Hero Anchor: Single Unified Master QR (31mm proportion) */}
                                <div
                                    className="col-span-3 border-2 rounded-md bg-white p-1.5 flex flex-col items-center justify-between"
                                    style={{ borderColor: sheetPrimary }}
                                >
                                    {unifiedPreviewQr ? (
                                        <svg
                                            width={116}
                                            height={116}
                                            viewBox={`-1.5 -1.5 ${unifiedPreviewQr.size + 3} ${unifiedPreviewQr.size + 3}`}
                                            className="block"
                                            aria-label={`Unified OMR QR ${exam.examCode}`}
                                        >
                                            <rect
                                                x={-1.5}
                                                y={-1.5}
                                                width={unifiedPreviewQr.size + 3}
                                                height={unifiedPreviewQr.size + 3}
                                                fill="#FFFFFF"
                                            />
                                            {Array.from({
                                                length:
                                                    unifiedPreviewQr.size *
                                                    unifiedPreviewQr.size,
                                            }).map((_, idx) =>
                                                unifiedPreviewQr.data[idx] ? (
                                                    <rect
                                                        key={idx}
                                                        x={idx % unifiedPreviewQr.size}
                                                        y={Math.floor(idx / unifiedPreviewQr.size)}
                                                        width={1.03}
                                                        height={1.03}
                                                        fill="#000000"
                                                    />
                                                ) : null
                                            )}
                                        </svg>
                                    ) : (
                                        <QrCode className="h-24 w-24 my-2" style={{ color: sheetPrimary }} />
                                    )}
                                    <div
                                        className="w-full rounded px-1.5 py-1 text-center font-mono text-[7.5px] font-black uppercase tracking-wider"
                                        style={{
                                            backgroundColor: sheetPrimary,
                                            color: sheetPrimaryFg,
                                        }}
                                    >
                                        {isAutomaticMode && previewCandidate
                                            ? "UNIFIED EXAM & STUDENT QR"
                                            : "UNIFIED EXAM SHEET QR"}
                                    </div>
                                </div>

                                {/* Right: Shading Instructions & Visual Guide */}
                                <div
                                    className="col-span-5 border p-2.5 rounded-sm flex flex-col justify-between gap-2"
                                    style={{
                                        borderColor: sheetPrimary,
                                        borderLeft: `4px solid ${sheetSecondary}`,
                                        backgroundColor: hexWithAlpha(sheetSecondary, "14"),
                                    }}
                                >
                                    <div className="space-y-0.5">
                                        <div
                                            className="font-black uppercase text-[9.5px] tracking-wider"
                                            style={{ color: sheetPrimary }}
                                        >
                                            Shading Instructions:
                                        </div>
                                        <p className="text-[9.5px] leading-snug text-slate-700">
                                            1. Use HB Pencil or dark pen to shade fully.
                                            <br />
                                            2. Erase cleanly before changing an answer.
                                            <br />
                                            3. Keep the 4 corner boxes &amp; center QR clean.
                                        </p>
                                    </div>

                                    {/* Visual Good vs Bad Shading Guide */}
                                    <div
                                        className="bg-white rounded border grid grid-cols-12 overflow-hidden"
                                        style={{ borderColor: hexWithAlpha(sheetPrimary, "35") }}
                                    >
                                        <div className="col-span-8 p-1.5 pr-1.5 border-r border-slate-200">
                                            <div className="text-[7.5px] font-black uppercase tracking-wider text-rose-700 mb-1 flex items-center gap-1">
                                                <span aria-hidden="true">✕</span> Wrong Shading
                                            </div>
                                            <div className="grid grid-cols-4 gap-1 text-center">
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto" aria-label="Incorrect tick mark shading">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <path d="M7.5 12.5 L10.8 15.8 L18.5 6.5" fill="none" stroke="#0F172A" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                                                    </svg>
                                                    <div className="text-[7px] font-bold text-slate-600 leading-none">Tick</div>
                                                </div>
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto" aria-label="Incorrect cross mark shading">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <path d="M8 8 L16 16 M16 8 L8 16" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
                                                    </svg>
                                                    <div className="text-[7px] font-bold text-slate-600 leading-none">Cross</div>
                                                </div>
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto" aria-label="Incorrect partial dot shading">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <circle cx="12" cy="12" r="3.3" fill="#0F172A" />
                                                    </svg>
                                                    <div className="text-[7px] font-bold text-slate-600 leading-none">Partial</div>
                                                </div>
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto" aria-label="Incorrect messy overflow shading">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <path d="M4.5 9.5 L18 6.5 L6.5 14 L19.5 11.5 L7 18 L18 16.5" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                    </svg>
                                                    <div className="text-[7px] font-bold text-slate-600 leading-none">Messy</div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="col-span-4 p-1.5 bg-emerald-50/70 flex flex-col items-center justify-between text-center">
                                            <div className="text-[7.5px] font-black uppercase tracking-wider text-emerald-700 flex items-center gap-0.5">
                                                <span aria-hidden="true">✓</span> Correct
                                            </div>
                                            <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto" aria-label="Correct solid bubble shading">
                                                <circle cx="12" cy="12" r="8" fill="#0F172A" stroke="#0F172A" strokeWidth="1.5" />
                                            </svg>
                                            <div className="text-[7px] font-black text-emerald-800 leading-none">Solid Fill</div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Answer Grid Header Bar (Pure White Bubble Grid — no stripes!) */}
                            <div className="flex-1 flex flex-col gap-2.5">
                                <div
                                    className="px-3.5 py-1.5 rounded-t-sm flex items-center justify-between text-[10px] font-black uppercase tracking-wider shrink-0"
                                    style={{
                                        backgroundColor: sheetPrimary,
                                        color: sheetPrimaryFg,
                                        borderBottom: `3px solid ${sheetSecondary}`,
                                    }}
                                >
                                    <span>OMR Answer Response Grid ({exam.totalQuestions} Questions)</span>
                                    <span
                                        className="px-2 py-0.5 rounded text-[9px] font-black"
                                        style={{
                                            backgroundColor: sheetSecondary,
                                            color: sheetSecondaryFg,
                                        }}
                                    >
                                        {exam.scoringType === "MULTI_SELECT"
                                            ? "MULTIPLE ANSWERS ALLOWED"
                                            : "SHADE ONE OPTION"}
                                    </span>
                                </div>

                                {/* Adaptive Bubble Columns (vertical flow, pure white background) */}
                                <div
                                    className={`flex-1 grid ${htmlGrid.gridGapClass}`}
                                    style={{
                                        backgroundColor: "#FFFFFF",
                                        gridTemplateColumns: `repeat(${htmlGrid.columns}, minmax(0, 1fr))`,
                                        gridTemplateRows: `repeat(${htmlGrid.rows}, minmax(24px, 1fr))`,
                                        gridAutoFlow: "column",
                                    }}
                                >
                                    {questions.map((qNum) => (
                                        <div
                                            key={qNum}
                                            className={`flex items-center justify-between border-b bg-white ${htmlGrid.cellPaddingClass}`}
                                            style={{
                                                borderColor: hexWithAlpha(sheetPrimary, "22"),
                                                backgroundColor: "#FFFFFF",
                                            }}
                                        >
                                            <span
                                                className={`font-black font-mono shrink-0 ${htmlGrid.questionTextClass}`}
                                                style={{ color: sheetPrimary }}
                                            >
                                                {qNum}.
                                            </span>
                                            <div className={`flex items-center ${htmlGrid.bubbleGroupGapClass}`}>
                                                {options.map((opt) => (
                                                    <span
                                                        key={opt}
                                                        className={`rounded-full border border-slate-900 bg-white text-slate-900 flex items-center justify-center font-bold shrink-0 ${htmlGrid.bubbleClass}`}
                                                    >
                                                        {opt}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Sheet Footer */}
                            <div
                                className="pt-2.5 border-t flex items-center justify-between text-[9px] font-semibold text-slate-600"
                                style={{ borderColor: hexWithAlpha(sheetPrimary, "35") }}
                            >
                                <div className="flex items-center gap-2">
                                    <span
                                        className="h-2 w-2 rounded-full inline-block"
                                        style={{ backgroundColor: sheetSecondary }}
                                    />
                                    <span className="font-bold" style={{ color: sheetPrimary }}>
                                        {schoolName}
                                    </span>
                                    {schoolInfo.slogan && <span>&bull; {schoolInfo.slogan}</span>}
                                </div>
                                <div className="font-mono font-bold" style={{ color: sheetPrimary }}>
                                    {isAutomaticMode && previewCandidate
                                        ? `${previewCandidate.admissionNumber}  |  ${previewCandidate.barcode}  |  Page 1/1`
                                        : `PAPER ID: ${exam.examCode}  |  Page 1 of 1`}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <OmrExamFormModal
                open={modalState.open}
                mode={modalState.mode}
                sourceExam={exam}
                lookups={lookups}
                submitting={isPending}
                error={modalError}
                onClose={() => {
                    setModalError(null);
                    setModalState((p) => ({ ...p, open: false }));
                }}
                onSwitchToDuplicate={() => {
                    setModalError(null);
                    setModalState({ open: true, mode: "duplicate" });
                }}
                onSubmit={handleExamModalSubmit}
            />
        </div>
    );
}
