import React, { useEffect, useRef, useState } from "react";
import {
    CheckCircle2,
    ChevronLeft,
    Clock,
    Copy,
    Download,
    FileSpreadsheet,
    FileText,
    Loader2,
    PackageCheck,
    Pencil,
    QrCode,
    RotateCcw,
    Save,
    Upload,
} from "lucide-react";
import { arrayBufferToBase64, saveDocumentInSuite } from "../../lib/inAppBrowser";
import { generateOmrSheetPdfBlob, type OmrSheetCandidate } from "../../lib/omrPdfExport";
import { portalFetch } from "../../lib/portalApi";
import type { InAppPdfPreviewPayload } from "../InAppDocumentViewer";
import { OmrSheetPreview } from "../OmrSheetPreview";

interface ExamStudioPanelProps {
    detail: any;
    schoolNameFallback: string;
    token: string;
    campusId: string;
    savingAction: boolean;
    otherExams?: any[];
    studioTabOverride?: { examId: string; tab: "answer-key" | "sheet-preview"; seq: number } | null;
    onEditExam?: (exam: any) => void;
    onDuplicateExam?: (exam: any) => void;
    onBack: () => void;
    onDetailChange: (updater: (prev: any) => any) => void;
    onRefreshExam: (examId: string) => Promise<void>;
    onRefreshAfterMutation: () => Promise<void>;
    onOpenPdfViewer: (payload: InAppPdfPreviewPayload) => void;
    onBanner: (banner: { text: string; tone: "info" | "success" | "warn" | "error" }) => void;
}

export function ExamStudioPanel({
    detail,
    schoolNameFallback,
    token,
    campusId,
    savingAction,
    otherExams = [],
    studioTabOverride = null,
    onEditExam,
    onDuplicateExam,
    onBack,
    onDetailChange,
    onRefreshExam,
    onRefreshAfterMutation,
    onOpenPdfViewer,
    onBanner,
}: ExamStudioPanelProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const exam = detail?.exam;
    const candidates: any[] = detail?.candidates || [];
    const schoolInfo = detail?.schoolInfo || {};
    const examiners: any[] = detail?.examiners || [];

    const [studioTab, setStudioTab] = useState<"answer-key" | "sheet-preview">("answer-key");
    const [answerKeyDraft, setAnswerKeyDraft] = useState<Record<string, string[]>>(
        () => exam?.answerKey || {}
    );
    const [copySourceExamId, setCopySourceExamId] = useState("");
    const [downloadingFormat, setDownloadingFormat] = useState<string | null>(null);
    const [uploadingKey, setUploadingKey] = useState(false);
    const [localBusy, setLocalBusy] = useState(false);

    // Sync draft if opened for a different exam
    const lastExamIdRef = useRef<string | null>(exam?.id || null);
    if (exam?.id && lastExamIdRef.current !== exam.id) {
        lastExamIdRef.current = exam.id;
        setAnswerKeyDraft(exam.answerKey || {});
        setCopySourceExamId("");
    }

    useEffect(() => {
        if (studioTabOverride && exam?.id && studioTabOverride.examId === exam.id) {
            setStudioTab(studioTabOverride.tab);
        }
    }, [studioTabOverride, exam?.id]);

    if (!exam) return null;

    const answerKeySources = (otherExams || []).filter(
        (oe: any) => oe.id !== exam.id && (oe.answerKeyConfiguredCount || 0) > 0
    );

    const totalQuestions = Math.max(1, Number(exam.totalQuestions) || 50);
    const options = exam.optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
    const questions = Array.from({ length: totalQuestions }, (_, i) => i + 1);
    const configuredCount = questions.filter((q) => (answerKeyDraft[String(q)]?.length || 0) > 0).length;
    const isPublished = exam.status === "PUBLISHED" || exam.status === "COMPLETED";
    const isAutomatic = String(exam.markingMode || "").toUpperCase() === "AUTOMATIC";
    const busy = savingAction || localBusy;

    const handleSaveSettingsAndKey = async () => {
        setLocalBusy(true);
        try {
            await portalFetch(`/admin/exams/${encodeURIComponent(exam.id)}`, {
                method: "PATCH",
                token,
                campusId,
                body: {
                    answerKey: answerKeyDraft,
                    markingMode: exam.markingMode,
                    examinerId: exam.examinerId || null,
                },
            });
            onBanner({ text: "Answer key and exam settings saved.", tone: "success" });
            await Promise.all([onRefreshExam(exam.id), onRefreshAfterMutation()]);
        } catch (err: any) {
            onBanner({ text: err?.message || "Failed to save answer key.", tone: "error" });
        } finally {
            setLocalBusy(false);
        }
    };

    const handlePublishToggle = async (publish: boolean) => {
        setLocalBusy(true);
        try {
            if (publish) {
                await portalFetch(`/admin/exams/${encodeURIComponent(exam.id)}`, {
                    method: "PATCH",
                    token,
                    campusId,
                    body: {
                        answerKey: answerKeyDraft,
                        markingMode: exam.markingMode,
                        examinerId: exam.examinerId || null,
                    },
                });
            }
            const res = await portalFetch<any>(`/admin/exams/${encodeURIComponent(exam.id)}`, {
                method: "PATCH",
                token,
                campusId,
                body: { action: publish ? "publish" : "unpublish" },
            });
            onBanner({
                text: publish
                    ? `Exam published! Signed Examiner package v${res?.version || 1} is live.`
                    : "Exam unpublished and moved back to Draft.",
                tone: "success",
            });
            await Promise.all([onRefreshExam(exam.id), onRefreshAfterMutation()]);
        } catch (err: any) {
            onBanner({ text: err?.message || "Could not update publish status.", tone: "error" });
        } finally {
            setLocalBusy(false);
        }
    };

    const handleSwitchMarkingMode = async (mode: "MANUAL" | "AUTOMATIC") => {
        if (exam.markingMode === mode) return;
        onDetailChange((prev: any) =>
            prev ? { ...prev, exam: { ...prev.exam, markingMode: mode } } : prev
        );
        setLocalBusy(true);
        try {
            await portalFetch(`/admin/exams/${encodeURIComponent(exam.id)}`, {
                method: "PATCH",
                token,
                campusId,
                body: { markingMode: mode },
            });
            await onRefreshExam(exam.id);
            onBanner({
                text:
                    mode === "AUTOMATIC"
                        ? "Switched to Automatic QR Mode."
                        : "Switched to Manual Mode.",
                tone: "success",
            });
        } catch (err: any) {
            onBanner({ text: err?.message || "Could not update marking mode.", tone: "error" });
        } finally {
            setLocalBusy(false);
        }
    };

    const handleDownloadSample = async (format: "xlsx" | "txt" | "docx" | "csv") => {
        setDownloadingFormat(format);
        try {
            const res = await portalFetch<{
                success: boolean;
                fileName: string;
                mimeType: string;
                base64: string;
            }>(`/admin/exams/${encodeURIComponent(exam.id)}/answer-key?format=${format}`, {
                token,
                campusId,
            });
            const saved = await saveDocumentInSuite({
                filename: res.fileName,
                mimeType: res.mimeType,
                dataBase64: res.base64,
            });
            onBanner({
                text: `Sample saved to ${saved.path}`,
                tone: "success",
            });
        } catch (err: any) {
            onBanner({ text: err?.message || "Could not download sample file.", tone: "error" });
        } finally {
            setDownloadingFormat(null);
        }
    };

    const handleUploadKeyFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingKey(true);
        try {
            const buf = await file.arrayBuffer();
            const base64 = arrayBufferToBase64(buf);
            const res = await portalFetch<{
                success: boolean;
                answerKey: Record<string, string[]>;
                matchedCount: number;
                totalQuestions: number;
                missingQuestions?: number[];
            }>(`/admin/exams/${encodeURIComponent(exam.id)}/answer-key`, {
                method: "POST",
                token,
                campusId,
                body: { fileName: file.name, base64 },
            });
            setAnswerKeyDraft(res.answerKey || {});
            onDetailChange((prev: any) =>
                prev ? { ...prev, exam: { ...prev.exam, answerKey: res.answerKey || {} } } : prev
            );
            const missingNote =
                res.missingQuestions && res.missingQuestions.length > 0
                    ? ` (Missing Q: ${res.missingQuestions.slice(0, 8).join(", ")}${
                          res.missingQuestions.length > 8 ? "..." : ""
                      })`
                    : "";
            onBanner({
                text: `Imported ${res.matchedCount} of ${res.totalQuestions} answers from "${file.name}".${missingNote}`,
                tone: "success",
            });
            onRefreshAfterMutation().catch(() => {});
        } catch (err: any) {
            onBanner({ text: err?.message || "Could not import answer key file.", tone: "error" });
        } finally {
            setUploadingKey(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const handleExportPdf = async (
        batchStudents: boolean,
        singleCandidate: OmrSheetCandidate | null = null
    ) => {
        setLocalBusy(true);
        try {
            const resolvedSchoolName = schoolInfo?.name || schoolNameFallback;
            const targetCandidates = batchStudents
                ? candidates
                : singleCandidate
                  ? [singleCandidate]
                  : null;
            const { blob, fileName } = await generateOmrSheetPdfBlob(
                {
                    exam,
                    schoolName: resolvedSchoolName,
                    schoolInfo,
                },
                targetCandidates
            );
            onOpenPdfViewer({
                title: batchStudents
                    ? `${exam.examCode} — Automatic Candidate Sheets (${candidates.length})`
                    : singleCandidate
                      ? `${exam.examCode} — ${singleCandidate.fullName}`
                      : `${exam.examCode} — Master OMR Answer Sheet`,
                subtitle: `${exam.title} • ${exam.subject?.name || ""} (${exam.class?.name || ""})`,
                filename: fileName,
                pdfBlob: blob,
                sheetPreview: {
                    exam,
                    schoolName: resolvedSchoolName,
                    schoolInfo,
                    candidates: singleCandidate ? [singleCandidate] : candidates,
                },
                summaryRows: [
                    { label: "Exam Code", value: exam.examCode },
                    { label: "Questions", value: `${totalQuestions} (${exam.optionsCount} opts)` },
                    {
                        label: "Mode",
                        value: isAutomatic ? "AUTOMATIC QR" : "MANUAL",
                    },
                    {
                        label: "Candidates",
                        value: batchStudents
                            ? String(candidates.length)
                            : singleCandidate
                              ? singleCandidate.admissionNumber
                              : "Master Blank",
                    },
                ],
            });
        } catch (err: any) {
            onBanner({ text: err?.message || "Could not generate OMR PDF sheet.", tone: "error" });
        } finally {
            setLocalBusy(false);
        }
    };

    const handleCopyKeyFromExam = async () => {
        if (!copySourceExamId) return;
        setLocalBusy(true);
        try {
            const res = await portalFetch<{
                success: boolean;
                answerKey: Record<string, string[]>;
                copiedCount: number;
                totalQuestions: number;
                sourceTitle: string;
                sourceExamCode: string;
            }>(`/admin/exams/${encodeURIComponent(exam.id)}`, {
                method: "PATCH",
                token,
                campusId,
                body: { action: "copy_answer_key", sourceExamId: copySourceExamId },
            });
            setAnswerKeyDraft(res.answerKey || {});
            setCopySourceExamId("");
            onBanner({
                text: `Copied ${res.copiedCount} of ${res.totalQuestions} answers from "${res.sourceTitle}" (${res.sourceExamCode}).`,
                tone: "success",
            });
            await Promise.all([onRefreshExam(exam.id), onRefreshAfterMutation()]);
        } catch (err: any) {
            onBanner({
                text: err?.message || "Could not copy answer key from selected exam.",
                tone: "error",
            });
        } finally {
            setLocalBusy(false);
        }
    };

    return (
        <div className="space-y-5">
            {/* Web-Matched Top Studio Hero Header */}
            <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-2 min-w-0">
                    <button
                        type="button"
                        onClick={onBack}
                        className="inline-flex items-center text-xs font-bold text-slate-500 hover:text-slate-900"
                    >
                        <ChevronLeft className="h-4 w-4 mr-1" /> Back to OMR Examinations
                    </button>

                    <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                            {exam.title}
                        </h2>
                        <span className="text-xs font-mono font-black px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {exam.examCode}
                        </span>
                        <span
                            className={`text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                isPublished
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-amber-100 text-amber-800"
                            }`}
                        >
                            {isPublished ? (
                                <CheckCircle2 className="h-3 w-3" />
                            ) : (
                                <Clock className="h-3 w-3" />
                            )}
                            {exam.status}
                        </span>

                        <div className="inline-flex items-center p-0.5 rounded-full bg-slate-100 border border-slate-200">
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSwitchMarkingMode("MANUAL")}
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide transition-all ${
                                    !isAutomatic
                                        ? "bg-slate-900 text-white shadow-xs"
                                        : "text-slate-600 hover:text-slate-900"
                                }`}
                            >
                                Manual Mode
                            </button>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSwitchMarkingMode("AUTOMATIC")}
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide transition-all inline-flex items-center gap-1 ${
                                    isAutomatic
                                        ? "bg-indigo-600 text-white shadow-xs"
                                        : "text-slate-600 hover:text-indigo-700"
                                }`}
                            >
                                <QrCode className="h-2.5 w-2.5" /> Automatic Mode
                            </button>
                        </div>
                    </div>

                    <p className="text-xs text-slate-500 font-medium">
                        {exam.subject?.name} • {exam.class?.name}
                        {exam.classArm?.name ? ` (${exam.classArm.name})` : ""} •{" "}
                        {exam.sessionName || "Current Session"} •{" "}
                        {exam.termName || "First Term"} • {totalQuestions} Questions (
                        {exam.optionsCount} Choices) • {candidates.length} Students
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onEditExam && (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => onEditExam(exam)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 h-10 text-xs font-bold text-slate-800"
                        >
                            <Pencil className="h-3.5 w-3.5" /> Edit Info &amp; Class
                        </button>
                    )}
                    {onDuplicateExam && (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => onDuplicateExam(exam)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3.5 h-10 text-xs font-bold text-indigo-800"
                        >
                            <Copy className="h-3.5 w-3.5" /> Duplicate
                        </button>
                    )}
                    <button
                        type="button"
                        disabled={busy}
                        onClick={handleSaveSettingsAndKey}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 h-10 text-xs font-bold text-slate-800"
                    >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                        Save Answers
                    </button>

                    {isPublished ? (
                        <>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => handlePublishToggle(false)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white hover:bg-amber-50 px-4 h-10 text-xs font-bold text-amber-800"
                            >
                                Unpublish
                            </button>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => handlePublishToggle(true)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 h-10 text-xs font-black text-white shadow-xs"
                            >
                                <PackageCheck className="h-4 w-4" /> Update Published Package
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => handlePublishToggle(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 h-10 text-xs font-black text-white shadow-xs"
                        >
                            <PackageCheck className="h-4 w-4" /> Publish Exam for Marking
                        </button>
                    )}
                </div>
            </div>

            {/* 2 Sub-tabs matching Web Studio 1:1 */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                <button
                    type="button"
                    onClick={() => setStudioTab("answer-key")}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                        studioTab === "answer-key"
                            ? "bg-primary text-white shadow-xs"
                            : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                    }`}
                >
                    1. Answer Key ({configuredCount}/{totalQuestions} Set)
                </button>
                <button
                    type="button"
                    onClick={() => setStudioTab("sheet-preview")}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                        studioTab === "sheet-preview"
                            ? "bg-primary text-white shadow-xs"
                            : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                    }`}
                >
                    2. Printable OMR Sheet Preview
                </button>
            </div>

            {studioTab === "answer-key" && (
                <div className="space-y-4">
                    {/* Upload Answers from File & Sample Templates Card */}
                    <div className="rounded-3xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                            <div>
                                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                                    <Upload className="h-4 w-4 text-primary" />
                                    Bulk Upload Answer Key (Excel, Word, CSV, or Text)
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Download a sample template for this {totalQuestions}-question exam, fill in correct choices, and upload.
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] font-bold text-slate-500 mr-1">
                                    Download Sample:
                                </span>
                                <button
                                    type="button"
                                    disabled={downloadingFormat !== null}
                                    onClick={() => handleDownloadSample("xlsx")}
                                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 h-8 px-3 text-xs font-bold text-slate-700"
                                >
                                    {downloadingFormat === "xlsx" ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                                    )}
                                    Excel (.xlsx)
                                </button>
                                <button
                                    type="button"
                                    disabled={downloadingFormat !== null}
                                    onClick={() => handleDownloadSample("csv")}
                                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 h-8 px-3 text-xs font-bold text-slate-700"
                                >
                                    {downloadingFormat === "csv" ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Download className="h-3.5 w-3.5 text-indigo-600" />
                                    )}
                                    CSV
                                </button>
                                <button
                                    type="button"
                                    disabled={downloadingFormat !== null}
                                    onClick={() => handleDownloadSample("txt")}
                                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 h-8 px-3 text-xs font-bold text-slate-700"
                                >
                                    {downloadingFormat === "txt" ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <FileText className="h-3.5 w-3.5 text-slate-600" />
                                    )}
                                    Text (.txt)
                                </button>
                                <button
                                    type="button"
                                    disabled={downloadingFormat !== null}
                                    onClick={() => handleDownloadSample("docx")}
                                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 h-8 px-3 text-xs font-bold text-slate-700"
                                >
                                    {downloadingFormat === "docx" ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Download className="h-3.5 w-3.5 text-blue-600" />
                                    )}
                                    Word (.docx)
                                </button>

                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".txt,.csv,.xlsx,.xls,.doc,.docx"
                                    onChange={handleUploadKeyFile}
                                    className="hidden"
                                />
                                <button
                                    type="button"
                                    disabled={uploadingKey}
                                    onClick={() => fileInputRef.current?.click()}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:opacity-95 h-8 px-4 text-xs font-black text-white shadow-xs"
                                >
                                    {uploadingKey ? (
                                        <>
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Importing...
                                        </>
                                    ) : (
                                        <>
                                            <Upload className="h-3.5 w-3.5" /> Upload Answer File
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white">
                            <div>
                                <label className="block text-[11px] font-extrabold uppercase text-slate-500 mb-1">
                                    Marking Mode
                                </label>
                                <select
                                    value={exam.markingMode || "MANUAL"}
                                    onChange={(e) =>
                                        handleSwitchMarkingMode(
                                            e.target.value as "MANUAL" | "AUTOMATIC"
                                        )
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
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
                                    value={exam.examinerId || ""}
                                    onChange={(e) =>
                                        onDetailChange((prev: any) =>
                                            prev
                                                ? {
                                                      ...prev,
                                                      exam: {
                                                          ...prev.exam,
                                                          examinerId: e.target.value || null,
                                                      },
                                                  }
                                                : prev
                                        )
                                    }
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold bg-white"
                                >
                                    <option value="">Open to Any Campus Examiner</option>
                                    {examiners.map((ex: any) => (
                                        <option key={ex.id} value={ex.id}>
                                            {ex.name} ({ex.examinerCode})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* Interactive Answer Key Grid */}
                    <div className="rounded-3xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h3 className="text-base font-black text-slate-900">
                                    Correct Answers ({configuredCount} of {totalQuestions} Set)
                                </h3>
                                <p className="text-xs text-slate-500">
                                    Select correct bubble options below, then click Save Answers or Publish Exam above.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                                {answerKeySources.length > 0 && (
                                    <div className="flex items-center gap-1.5">
                                        <select
                                            value={copySourceExamId}
                                            onChange={(e) => setCopySourceExamId(e.target.value)}
                                            className="h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold max-w-[180px]"
                                        >
                                            <option value="">Copy Key from...</option>
                                            {answerKeySources.map((src: any) => (
                                                <option key={src.id} value={src.id}>
                                                    {src.examCode} • {src.title} ({src.answerKeyConfiguredCount}Q)
                                                </option>
                                            ))}
                                        </select>
                                        <button
                                            type="button"
                                            disabled={!copySourceExamId || busy}
                                            onClick={handleCopyKeyFromExam}
                                            className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 px-2.5 h-8 text-xs font-bold text-indigo-800"
                                        >
                                            <Copy className="h-3 w-3" /> Pull Key
                                        </button>
                                    </div>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setAnswerKeyDraft({})}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-700"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" /> Clear All Answers
                                </button>
                            </div>
                        </div>

                        <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 max-h-[460px] overflow-y-auto">
                            {questions.map((qNum) => {
                                const selected = answerKeyDraft[String(qNum)] || [];
                                return (
                                    <div
                                        key={qNum}
                                        className={`flex items-center justify-between p-2.5 rounded-xl border ${
                                            selected.length > 0
                                                ? "border-slate-300 bg-slate-50/80"
                                                : "border-dashed border-slate-200 bg-white"
                                        }`}
                                    >
                                        <span className="text-xs font-mono font-black text-slate-700 w-8">
                                            {qNum}.
                                        </span>
                                        <div className="flex items-center gap-1">
                                            {options.map((opt) => {
                                                const active = selected.includes(opt);
                                                return (
                                                    <button
                                                        key={opt}
                                                        type="button"
                                                        onClick={() =>
                                                            setAnswerKeyDraft((prev) => ({
                                                                ...prev,
                                                                [String(qNum)]: active ? [] : [opt],
                                                            }))
                                                        }
                                                        className={`h-7 w-7 rounded-full text-xs font-black transition-all flex items-center justify-center border ${
                                                            active
                                                                ? "bg-primary text-white border-primary scale-105 shadow-xs"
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
                    </div>
                </div>
            )}

            {studioTab === "sheet-preview" && (
                <OmrSheetPreview
                    exam={exam}
                    schoolName={schoolInfo?.name || schoolNameFallback}
                    schoolInfo={schoolInfo}
                    candidates={candidates}
                    savingPdf={busy}
                    onDownloadSinglePdf={(candidate) => handleExportPdf(false, candidate)}
                    onDownloadBatchPdf={() => handleExportPdf(true, null)}
                />
            )}
        </div>
    );
}

