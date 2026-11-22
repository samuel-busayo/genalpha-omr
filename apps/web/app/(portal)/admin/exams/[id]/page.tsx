"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
    ChevronLeft,
    ChevronRight,
    Save,
    PackageCheck,
    CheckCircle2,
    Loader2,
    QrCode,
    ScanLine,
    Upload,
    Download,
    FileSpreadsheet,
    FileText,
    RotateCcw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import QRCode from "qrcode";
import { encodeOmrCandidateQrPayload } from "@repo/omr-core";
import {
    getOmrExamDetail,
    updateOmrAnswerKey,
    updateOmrExamMarkingMode,
    publishOmrExamAndGeneratePackage,
    toggleOmrExamPublishStatus,
    gradeAndSyncStudentOmrSheet,
    generateOmrAnswerKeySample,
    uploadOmrAnswerKeyFile,
} from "@/app/actions/omr";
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
    const examId = params?.id as string;
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const barcodeInputRef = useRef<HTMLInputElement | null>(null);
    const barcodeImageInputRef = useRef<HTMLInputElement | null>(null);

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
    const [previewStudentIndex, setPreviewStudentIndex] = useState(0);
    const [schoolName, setSchoolName] = useState("GenAlpha OMR Institution");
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
    const [activeTab, setActiveTab] = useState<"answer-key" | "sheet-preview" | "simulator">("answer-key");
    const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

    // Web OMR Sheet Grader state
    const [simStudentId, setSimStudentId] = useState("");
    const [simStudentIdentifier, setSimStudentIdentifier] = useState("");
    const [simAnswers, setSimAnswers] = useState<Record<string, string[]>>({});
    const [scanBarcodeInput, setScanBarcodeInput] = useState("");
    const [verifiedSheet, setVerifiedSheet] = useState<any | null>(null);
    const [barcodeError, setBarcodeError] = useState<string | null>(null);
    const [scanningImageBarcode, setScanningImageBarcode] = useState(false);

    const findGradedItemForCandidate = (
        resultItems: any[],
        studentId: string,
        studentIdentifier: string
    ) => {
        const cleanIdent = (studentIdentifier || "").trim().toLowerCase();
        return (
            (resultItems || []).find(
                (ri: any) =>
                    (studentId && ri.studentId === studentId) ||
                    (cleanIdent &&
                        String(ri.studentIdentifier || "").trim().toLowerCase() === cleanIdent)
            ) || null
        );
    };

    const loadDetail = async (preserveSelectedStudent = false) => {
        setLoading(true);
        const res = await getOmrExamDetail(examId);
        if (res.success && res.exam) {
            setExam(res.exam);
            setStudents(res.students || []);
            setStudentSheets(res.studentSheets || []);
            if (res.schoolName) setSchoolName(res.schoolName);
            if (res.schoolInfo) setSchoolInfo(res.schoolInfo);
            setAnswerKey(res.exam.answerKey || {});

            if (res.exam.markingMode === "AUTOMATIC" && !preserveSelectedStudent) {
                setSimStudentId("");
                setSimStudentIdentifier("");
                setSimAnswers({});
                setVerifiedSheet(null);
            } else {
                const targetStudentId =
                    preserveSelectedStudent && simStudentId
                        ? simStudentId
                        : res.students?.[0]?.id || "";
                const targetIdentifier =
                    preserveSelectedStudent && simStudentIdentifier
                        ? simStudentIdentifier
                        : res.students?.[0]?.admissionNumber || "";

                setSimStudentId(targetStudentId);
                setSimStudentIdentifier(targetIdentifier);

                // Only load bubbles if this candidate's sheet has already been graded; otherwise keep blank {}
                const existingGraded = findGradedItemForCandidate(
                    res.exam.resultItems || [],
                    targetStudentId,
                    targetIdentifier
                );
                setSimAnswers(existingGraded ? existingGraded.answers || {} : {});
            }
        }
        setLoading(false);
    };

    useEffect(() => {
        if (examId) loadDetail(false);
    }, [examId]);

    if (loading) {
        return (
            <div className="p-16 flex items-center justify-center text-slate-500 font-bold">
                <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading OMR Examination Workspace...
            </div>
        );
    }

    if (!exam) {
        return (
            <div className="p-12 bg-white rounded-3xl border border-slate-200 text-center space-y-3">
                <div className="text-base font-black text-slate-900">OMR Examination Not Found</div>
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
        const fullName =
            sh?.studentName ||
            st.fullName ||
            st.admissionNumber;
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
    const candidatePreviewQr = (() => {
        if (!previewCandidate || !exam?.examCode) return null;
        try {
            const payload = encodeOmrCandidateQrPayload({
                examCode: exam.examCode,
                studentIdentifier: previewCandidate.admissionNumber,
                studentBarcode: previewCandidate.barcode,
            });
            const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
            return { size: qr.modules.size, data: qr.modules.data };
        } catch {
            return null;
        }
    })();

    const currentCandidateGradedItem = findGradedItemForCandidate(
        exam.resultItems || [],
        simStudentId,
        simStudentIdentifier
    );

    const toggleOption = (qNum: number, opt: string, target: "key" | "sim" = "key") => {
        const key = String(qNum);
        if (target === "key") {
            setAnswerKey((prev) => {
                const current = prev[key] || [];
                const next = current.includes(opt) ? current.filter((x) => x !== opt) : [opt];
                return { ...prev, [key]: next };
            });
        } else {
            setSimAnswers((prev) => {
                const current = prev[key] || [];
                const next = current.includes(opt)
                    ? current.filter((x) => x !== opt)
                    : [...current, opt];
                return { ...prev, [key]: next };
            });
        }
    };

    const handleSaveAnswerKey = () => {
        setStatusMessage(null);
        startTransition(async () => {
            const res = await updateOmrAnswerKey(exam.id, answerKey);
            if (res.success) {
                setStatusMessage({ type: "success", text: "Answer Key saved successfully." });
                await loadDetail(true);
            } else {
                setStatusMessage({ type: "error", text: res.error || "Failed to save answer key." });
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
                    text: res.error || `Failed to generate .${format} sample template.`,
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
                text: err?.message || "Failed to download sample template.",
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
                    text: res.error || "Failed to update marking mode.",
                });
                return;
            }
            setStatusMessage({
                type: "success",
                text:
                    nextMode === "AUTOMATIC"
                        ? `Switched to Automatic Marking Mode (${res.sheetsCount} dedicated student barcode sheets ready).`
                        : "Switched to Manual Marking Mode (generic candidate sheets).",
            });
            await loadDetail(false);
        } catch (err: any) {
            setStatusMessage({
                type: "error",
                text: err?.message || "Failed to switch marking mode.",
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
                text: `Exported OMR Bubble Sheet PDF (${fileName}).`,
            });
        } catch (err: any) {
            setStatusMessage({
                type: "error",
                text: err?.message || "Failed to export OMR sheet PDF.",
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
                text: `Exported ${candidatesPayload.length} dedicated Automatic Marking OMR sheets (${fileName}).`,
            });
        } catch (err: any) {
            setStatusMessage({
                type: "error",
                text: err?.message || "Failed to export batch student OMR sheets.",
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
                    text: res.error || "Failed to parse uploaded Answer Key file.",
                });
                return;
            }

            setAnswerKey(res.answerKey);
            const missingNote =
                res.missingQuestions && res.missingQuestions.length > 0
                    ? ` (Unset questions: ${res.missingQuestions.slice(0, 10).join(", ")}${res.missingQuestions.length > 10 ? "..." : ""
                    })`
                    : "";
            setStatusMessage({
                type: "success",
                text: `Bulk Answer Key uploaded & saved: ${res.matchedCount} of ${res.totalQuestions} questions populated from "${file.name}".${missingNote}`,
            });
        } catch (err: any) {
            setStatusMessage({
                type: "error",
                text: err?.message || "Error uploading Answer Key file.",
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
                        ? `Exam PUBLISHED & Signed Package v${(res as any).version}.omrpkg generated (SHA-256: ${(res as any).packageHash?.substring(0, 12)}...).`
                        : "Exam UNPUBLISHED — hidden from Examiners and Mobile App until re-published.",
                });
                await loadDetail(true);
            } else {
                setStatusMessage({
                    type: "error",
                    text: res.error || "Failed to update publish status.",
                });
            }
        });
    };

    const handleVerifyBarcode = (rawValue?: string) => {
        const clean = (rawValue !== undefined ? rawValue : scanBarcodeInput).trim().toUpperCase();
        setBarcodeError(null);
        if (!clean) {
            setBarcodeError("Scan or enter a student OMR sheet barcode.");
            setVerifiedSheet(null);
            return;
        }
        const matched = studentSheets.find(
            (sh: any) => String(sh.barcode || "").trim().toUpperCase() === clean
        );
        if (!matched) {
            setVerifiedSheet(null);
            setSimStudentId("");
            setSimStudentIdentifier("");
            setSimAnswers({});
            setBarcodeError(
                `No issued OMR sheet matches barcode "${clean}" for exam ${exam.examCode}.`
            );
            return;
        }
        setScanBarcodeInput(matched.barcode);
        setVerifiedSheet(matched);
        setSimStudentId(matched.studentId);
        setSimStudentIdentifier(matched.studentIdentifier);
        const existing = findGradedItemForCandidate(
            exam.resultItems || [],
            matched.studentId,
            matched.studentIdentifier
        );
        setSimAnswers(existing ? existing.answers || {} : {});
    };

    const handleBarcodeImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setBarcodeError(null);
        setScanningImageBarcode(true);
        try {
            const DetectorCtor = (window as any).BarcodeDetector;
            if (!DetectorCtor) {
                setBarcodeError(
                    "Automatic browser image barcode decoding is unavailable in this browser. Use a handheld barcode scanner or type/paste the barcode below."
                );
                return;
            }
            const detector = new DetectorCtor({ formats: ["code_128", "qr_code"] });
            const bitmap = await createImageBitmap(file);
            try {
                const detections = await detector.detect(bitmap);
                const code = detections?.[0]?.rawValue;
                if (!code) {
                    setBarcodeError(
                        `No readable Code-128 barcode found in "${file.name}". Type the barcode text printed under the bars or use a handheld scanner.`
                    );
                    return;
                }
                handleVerifyBarcode(String(code));
            } finally {
                bitmap.close();
            }
        } catch (err: any) {
            setBarcodeError(err?.message || "Failed to decode barcode from image.");
        } finally {
            setScanningImageBarcode(false);
            if (barcodeImageInputRef.current) {
                barcodeImageInputRef.current.value = "";
            }
        }
    };

    const handleSimulateGrade = () => {
        if (isAutomaticMode && !verifiedSheet) {
            setStatusMessage({
                type: "error",
                text: "Scan and verify a student's OMR sheet barcode before grading.",
            });
            return;
        }
        if (!simStudentIdentifier.trim()) {
            setStatusMessage({ type: "error", text: "Please enter or select a candidate admission number." });
            return;
        }
        setStatusMessage(null);
        startTransition(async () => {
            const res = await gradeAndSyncStudentOmrSheet({
                examId: exam.id,
                studentId: simStudentId || undefined,
                studentIdentifier: simStudentIdentifier.trim(),
                sheetBarcode: isAutomaticMode && verifiedSheet ? verifiedSheet.barcode : undefined,
                answers: simAnswers,
            });
            if (res.success && res.scored) {
                const candidateLabel = res.studentName
                    ? `${res.studentName} (${res.studentIdentifier || simStudentIdentifier})`
                    : res.studentIdentifier || simStudentIdentifier;
                setStatusMessage({
                    type: "success",
                    text: res.conflictCreated
                        ? `Duplicate scan mismatch detected for ${candidateLabel}! Added to Conflict Resolution Queue.`
                        : `Graded ${candidateLabel}: Score ${res.scored.rawScore}/${res.scored.totalMarks} (${res.scored.percentage}%) — Correct: ${res.scored.correctCount}, Wrong: ${res.scored.wrongCount}, Blank: ${res.scored.blankCount}, Invalid: ${res.scored.invalidCount}`,
                });
                if (isAutomaticMode) {
                    setScanBarcodeInput("");
                    setVerifiedSheet(null);
                    setBarcodeError(null);
                    setSimStudentId("");
                    setSimStudentIdentifier("");
                    setSimAnswers({});
                    await loadDetail(false);
                    setTimeout(() => barcodeInputRef.current?.focus(), 60);
                } else {
                    await loadDetail(true);
                }
            } else {
                setStatusMessage({ type: "error", text: res.error || "Failed to grade sheet." });
            }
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
                            {exam.status}
                        </span>
                        <div
                            className="inline-flex items-center p-0.5 rounded-full bg-slate-100 border border-slate-200"
                            role="group"
                            aria-label="OMR Marking Mode"
                        >
                            <button
                                type="button"
                                disabled={updatingMode}
                                onClick={() => handleToggleMarkingMode("MANUAL")}
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide transition-all ${
                                    !isAutomaticMode
                                        ? "bg-slate-900 text-white shadow-xs"
                                        : "text-slate-600 hover:text-slate-900"
                                }`}
                            >
                                Manual Marking Mode
                            </button>
                            <button
                                type="button"
                                disabled={updatingMode}
                                onClick={() => handleToggleMarkingMode("AUTOMATIC")}
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide transition-all inline-flex items-center gap-1 ${
                                    isAutomaticMode
                                        ? "bg-indigo-600 text-white shadow-xs"
                                        : "text-slate-600 hover:text-indigo-700"
                                }`}
                            >
                                {updatingMode && isAutomaticMode === false ? (
                                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                ) : (
                                    <QrCode className="h-2.5 w-2.5" />
                                )}
                                Automatic Marking Mode
                            </button>
                        </div>
                    </div>
                    <p className="text-xs text-slate-500 font-medium">
                        {exam.subject?.name} • {exam.class?.name}
                        {exam.classArm?.name ? ` (${exam.classArm.name})` : ""} •{" "}
                        {exam.sessionName || exam.session?.name || "Active Session"} •{" "}
                        {exam.termName || "First Term"} • Time Allowed: {formatOmrDuration(exam.durationMinutes)} •{" "}
                        {exam.totalQuestions} Questions ({exam.optionsCount} Options) • {students.length} Enrolled Candidates
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleSaveAnswerKey}
                        disabled={isPending}
                        className="rounded-xl font-bold text-xs h-10 px-4"
                    >
                        <Save className="h-4 w-4 mr-1.5" /> Save Answer Key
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
                                Republish .omrpkg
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
                            Publish & Sign .omrpkg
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

            {/* Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3 print:hidden">
                <button
                    type="button"
                    onClick={() => setActiveTab("answer-key")}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${activeTab === "answer-key"
                            ? "bg-primary text-white shadow-xs"
                            : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                        }`}
                >
                    1. Answer Key Grid ({configuredQuestionsCount}/{exam.totalQuestions} Set)
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab("sheet-preview")}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${activeTab === "sheet-preview"
                            ? "bg-primary text-white shadow-xs"
                            : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                        }`}
                >
                    2. Printable OMR Bubble Sheet
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab("simulator")}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${activeTab === "simulator"
                            ? "bg-primary text-white shadow-xs"
                            : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                        }`}
                >
                    3. Web OMR Sheet Grader ({exam.resultItems?.length || 0} Graded)
                </button>
            </div>

            {/* TAB 1: ANSWER KEY GRID & BULK UPLOAD */}
            {activeTab === "answer-key" && (
                <div className="space-y-4">
                    {/* Bulk Upload & Sample Download Card */}
                    <Card className="rounded-3xl border-slate-200 bg-white shadow-xs">
                        <CardHeader className="border-b border-slate-100 bg-slate-50/50 px-6 py-4">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                <div>
                                    <CardTitle className="text-sm font-black text-slate-900 flex items-center gap-2">
                                        <Upload className="h-4 w-4 text-indigo-600" />
                                        Bulk Upload Answer Key (.xlsx, .txt, .doc / .docx)
                                    </CardTitle>
                                    <CardDescription className="text-xs mt-0.5">
                                        Download a pre-formatted sample template for this {exam.totalQuestions}-question exam, fill in your answers, and upload to populate the grid automatically.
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
                                        Sample .xlsx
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
                                        Sample .txt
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
                                        Sample .docx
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
                                                Parsing File...
                                            </>
                                        ) : (
                                            <>
                                                <Upload className="h-3.5 w-3.5 mr-1.5" />
                                                Upload Answer Key (.txt / .xlsx / .docx)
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
                                    Master OMR Answer Key Matrix ({configuredQuestionsCount} / {exam.totalQuestions} Configured)
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Click the correct bubble option for each question or use Bulk Upload above. Publishing embeds and signs this key inside the offline `.omrpkg` bundle.
                                </CardDescription>
                            </div>
                            <div className="flex items-center gap-2">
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
                                                            onClick={() => toggleOption(qNum, opt, "key")}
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

            {/* TAB 2: PRINTABLE OMR BUBBLE SHEET PREVIEW */}
            {activeTab === "sheet-preview" && (
                <div className="space-y-4">
                    <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3 print:hidden">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1.5">
                                <div className="text-xs font-medium text-slate-600">
                                    Includes 4-corner camera fiducial alignment blocks, school logo &amp; theme branding, QR exam manifest header, and high-contrast bubble rows.
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600">
                                    <span className="inline-flex items-center gap-1.5">
                                        <span
                                            className="h-3.5 w-3.5 rounded-full border border-slate-300 inline-block"
                                            style={{ backgroundColor: sheetPrimary }}
                                        />
                                        Primary: <span className="font-mono">{sheetPrimary}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1.5">
                                        <span
                                            className="h-3.5 w-3.5 rounded-full border border-slate-300 inline-block"
                                            style={{ backgroundColor: sheetSecondary }}
                                        />
                                        Secondary: <span className="font-mono">{sheetSecondary}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                        {schoolInfo.logoUrl ? "School Logo Active" : "Default Crest (No Logo Uploaded)"}
                                    </span>
                                    {isAutomaticMode && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                                            <QrCode className="h-3 w-3" /> Automatic Barcode Sheets Active ({automaticCandidates.length})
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
                                            ? "Generating Batch PDF..."
                                            : `Export All Students' Sheets (${automaticCandidates.length} Pages PDF)`}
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
                                        ? "Generating OMR PDF..."
                                        : isAutomaticMode && previewCandidate
                                          ? "Export Selected Student Sheet (A4 PDF)"
                                          : "Export OMR Bubble Sheet (A4 PDF)"}
                                </Button>
                            </div>
                        </div>

                        {isAutomaticMode && (
                            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                {automaticCandidates.length > 0 ? (
                                    <>
                                        <div className="flex items-center gap-2 flex-1">
                                            <span className="text-[11px] font-black uppercase text-slate-500 shrink-0">
                                                Preview Student Sheet:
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
                                                <ChevronLeft className="h-3.5 w-3.5 mr-0.5" /> Prev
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
                                        No enrolled candidates found in {exam.class?.name || "this class"}. Enroll students in the class to generate dedicated barcoded OMR sheets.
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Printable Sheet Container */}
                    <div
                        className="bg-white border-2 p-8 rounded-none max-w-4xl mx-auto shadow-lg relative min-h-[1160px] flex flex-col print:shadow-none print:max-w-none print:w-full"
                        style={{
                            borderColor: sheetPrimary,
                            WebkitPrintColorAdjust: "exact",
                            printColorAdjust: "exact",
                        }}
                    >
                        {/* 4 Corner Fiducial Alignment Markers (strictly solid black for OMR camera calibration) */}
                        <div className="h-6 w-6 bg-black absolute top-4 left-4" />
                        <div className="h-6 w-6 bg-black absolute top-4 right-4" />
                        <div className="h-6 w-6 bg-black absolute bottom-4 left-4" />
                        <div className="h-6 w-6 bg-black absolute bottom-4 right-4" />

                        <div className="px-6 py-2 flex-1 flex flex-col gap-5">
                            {/* Dual-tone Theme Accent Stripe */}
                            <div className="h-2 w-full flex overflow-hidden rounded-full">
                                <div className="h-full flex-[3]" style={{ backgroundColor: sheetPrimary }} />
                                <div className="h-full flex-1" style={{ backgroundColor: sheetSecondary }} />
                            </div>

                            {/* Sheet Header */}
                            <div
                                className="border-b-2 pb-4 pt-3 px-4 rounded-t-lg flex items-start justify-between gap-4"
                                style={{
                                    borderColor: sheetPrimary,
                                    backgroundColor: hexWithAlpha(sheetPrimary, "08"),
                                }}
                            >
                                <div className="flex items-start gap-3.5 min-w-0">
                                    {schoolInfo.logoUrl ? (
                                        <div
                                            className="h-16 w-16 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden shadow-xs"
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
                                            className="h-16 w-16 rounded-xl flex items-center justify-center shrink-0 font-black text-lg tracking-tight shadow-xs"
                                            style={{
                                                backgroundColor: sheetPrimary,
                                                color: sheetPrimaryFg,
                                                border: `2px solid ${sheetSecondary}`,
                                            }}
                                        >
                                            {schoolInitials || "OMR"}
                                        </div>
                                    )}

                                    <div className="min-w-0">
                                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-widest mb-1"
                                            style={{
                                                backgroundColor: sheetSecondary,
                                                color: sheetSecondaryFg,
                                            }}
                                        >
                                            {isAutomaticMode && previewCandidate
                                                ? "GENALPHA OMR • AUTOMATIC BARCODE SHEET"
                                                : "GENALPHA OPTICAL MARK RECOGNITION SHEET"}
                                        </div>
                                        <h2
                                            className="text-xl font-black uppercase leading-tight mt-0.5"
                                            style={{ color: sheetPrimary }}
                                        >
                                            {schoolName}
                                        </h2>
                                        {schoolInfo.slogan && (
                                            <div className="text-[11px] font-semibold italic text-slate-700 mt-0.5">
                                                &ldquo;{schoolInfo.slogan}&rdquo;
                                            </div>
                                        )}
                                        {(schoolInfo.address || schoolInfo.phone || schoolInfo.email) && (
                                            <div className="text-[10px] text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                                                {schoolInfo.address && <span>{schoolInfo.address}</span>}
                                                {schoolInfo.phone && <span>Tel: {schoolInfo.phone}</span>}
                                                {schoolInfo.email && <span>Email: {schoolInfo.email}</span>}
                                            </div>
                                        )}
                                        <div
                                            className="text-xs font-extrabold text-slate-900 mt-2 pl-2.5 py-0.5 rounded-r"
                                            style={{
                                                borderLeft: `3px solid ${sheetSecondary}`,
                                                backgroundColor: hexWithAlpha(sheetSecondary, "18"),
                                            }}
                                        >
                                            {exam.title} &mdash; {exam.subject?.name} ({exam.class?.name}
                                            {exam.classArm?.name ? ` ${exam.classArm.name}` : ""})
                                        </div>
                                    </div>
                                </div>

                                <div
                                    className="border-2 bg-white overflow-hidden shrink-0 rounded-md"
                                    style={{ borderColor: sheetPrimary }}
                                >
                                    <div
                                        className="px-2.5 py-1 text-[9px] font-mono font-black uppercase tracking-wider text-center"
                                        style={{
                                            backgroundColor: sheetPrimary,
                                            color: sheetPrimaryFg,
                                            borderBottom: `2px solid ${sheetSecondary}`,
                                        }}
                                    >
                                        {exam.examCode}
                                    </div>
                                    <div className="p-2 flex items-center gap-2">
                                        <QrCode className="h-11 w-11 shrink-0" style={{ color: sheetPrimary }} />
                                        <div className="text-[10px] font-mono leading-snug text-slate-800">
                                            <div className="font-bold">QS: {exam.totalQuestions}</div>
                                            <div>OPTS: {exam.optionsCount}</div>
                                            <div>MARKS: {exam.totalMarks}</div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Academic Session, Term, Subject & Time Allowed Strip */}
                            <div
                                className="grid grid-cols-2 sm:grid-cols-4 border rounded-sm overflow-hidden text-xs divide-y sm:divide-y-0 sm:divide-x"
                                style={{
                                    borderColor: sheetPrimary,
                                    backgroundColor: hexWithAlpha(sheetPrimary, "06"),
                                }}
                            >
                                <div className="px-3 py-1.5" style={{ borderColor: hexWithAlpha(sheetPrimary, "30") }}>
                                    <div
                                        className="text-[8.5px] font-black uppercase tracking-wider"
                                        style={{ color: sheetPrimary }}
                                    >
                                        Exam Subject
                                    </div>
                                    <div className="font-extrabold text-slate-900 text-[11px] truncate">
                                        {exam.subject?.name || "General"}
                                        {exam.subject?.code ? ` (${exam.subject.code})` : ""}
                                    </div>
                                </div>
                                <div className="px-3 py-1.5" style={{ borderColor: hexWithAlpha(sheetPrimary, "30") }}>
                                    <div
                                        className="text-[8.5px] font-black uppercase tracking-wider"
                                        style={{ color: sheetPrimary }}
                                    >
                                        Academic Session
                                    </div>
                                    <div className="font-extrabold text-slate-900 text-[11px] truncate">
                                        {exam.sessionName || exam.session?.name || "Current Session"}
                                    </div>
                                </div>
                                <div className="px-3 py-1.5" style={{ borderColor: hexWithAlpha(sheetPrimary, "30") }}>
                                    <div
                                        className="text-[8.5px] font-black uppercase tracking-wider"
                                        style={{ color: sheetPrimary }}
                                    >
                                        Term
                                    </div>
                                    <div className="font-extrabold text-slate-900 text-[11px] truncate">
                                        {exam.termName || "First Term"}
                                    </div>
                                </div>
                                <div className="px-3 py-1.5" style={{ borderColor: hexWithAlpha(sheetPrimary, "30") }}>
                                    <div
                                        className="text-[8.5px] font-black uppercase tracking-wider"
                                        style={{ color: sheetPrimary }}
                                    >
                                        Time Allowed
                                    </div>
                                    <div className="font-extrabold text-slate-900 text-[11px] truncate">
                                        {formatOmrDuration(exam.durationMinutes)}
                                    </div>
                                </div>
                            </div>

                            {/* Candidate Info & Shading Instructions */}
                            <div className="grid grid-cols-12 gap-4 text-xs">
                                <div
                                    className="col-span-7 border overflow-hidden rounded-sm"
                                    style={{ borderColor: sheetPrimary }}
                                >
                                    <div
                                        className="px-3 py-1 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 border-b"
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
                                    <div className="p-3 space-y-2.5 bg-white">
                                        {isAutomaticMode && previewCandidate ? (
                                            <div className="flex items-stretch justify-between gap-3">
                                                <div className="flex-1 space-y-2 min-w-0">
                                                    <div className="border-b border-dashed border-slate-300 pb-1">
                                                        <span className="font-bold uppercase text-[9px] text-slate-500 block">
                                                            Candidate Full Name
                                                        </span>
                                                        <span
                                                            className="font-black text-xs uppercase block truncate"
                                                            style={{ color: sheetPrimary }}
                                                        >
                                                            {previewCandidate.fullName}
                                                        </span>
                                                    </div>
                                                    <div>
                                                        <span className="font-bold uppercase text-[9px] text-slate-500 block">
                                                            Exam ID (Admission No.)
                                                        </span>
                                                        <span className="font-mono font-black text-xs text-slate-900">
                                                            {previewCandidate.admissionNumber}
                                                        </span>
                                                    </div>
                                                    <div className="text-[10px] font-mono font-bold text-slate-600">
                                                        {exam.examCode} • {previewCandidate.barcode}
                                                    </div>
                                                    <div className="flex items-center justify-between pt-1">
                                                        <span className="font-bold uppercase text-[9px] text-slate-500">
                                                            Sign:
                                                        </span>
                                                        <span
                                                            className="flex-1 ml-2 border-b inline-block"
                                                            style={{ borderColor: sheetPrimary }}
                                                        />
                                                    </div>
                                                </div>

                                                {candidatePreviewQr && (
                                                    <div className="shrink-0 flex flex-col items-center justify-center bg-white px-2 py-1.5 border border-slate-200 rounded-lg">
                                                        <svg
                                                            width={84}
                                                            height={84}
                                                            viewBox={`-1 -1 ${candidatePreviewQr.size + 2} ${candidatePreviewQr.size + 2}`}
                                                            className="block"
                                                            aria-label={`Candidate QR ${previewCandidate.admissionNumber}`}
                                                        >
                                                            <rect
                                                                x={-1}
                                                                y={-1}
                                                                width={candidatePreviewQr.size + 2}
                                                                height={candidatePreviewQr.size + 2}
                                                                fill="#FFFFFF"
                                                            />
                                                            {Array.from({
                                                                length:
                                                                    candidatePreviewQr.size *
                                                                    candidatePreviewQr.size,
                                                            }).map((_, idx) =>
                                                                candidatePreviewQr.data[idx] ? (
                                                                    <rect
                                                                        key={idx}
                                                                        x={
                                                                            idx %
                                                                            candidatePreviewQr.size
                                                                        }
                                                                        y={Math.floor(
                                                                            idx /
                                                                                candidatePreviewQr.size
                                                                        )}
                                                                        width={1.03}
                                                                        height={1.03}
                                                                        fill="#000000"
                                                                    />
                                                                ) : null
                                                            )}
                                                        </svg>
                                                        <span className="font-mono text-[8px] font-black tracking-wider text-slate-700 mt-0.5">
                                                            CANDIDATE EXAM QR
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <>
                                                <div className="flex items-center justify-between border-b border-dashed border-slate-300 pb-1.5">
                                                    <span className="font-bold uppercase text-[10px] text-slate-700">
                                                        Candidate Full Name:
                                                    </span>
                                                    <span
                                                        className="w-48 border-b inline-block"
                                                        style={{ borderColor: sheetPrimary }}
                                                    />
                                                </div>
                                                <div className="flex items-center justify-between border-b border-dashed border-slate-300 pb-1.5">
                                                    <span className="font-bold uppercase text-[10px] text-slate-700">
                                                        Admission / Exam Number:
                                                    </span>
                                                    <span
                                                        className="w-48 border-b inline-block"
                                                        style={{ borderColor: sheetPrimary }}
                                                    />
                                                </div>
                                                <div className="flex items-center justify-between">
                                                    <span className="font-bold uppercase text-[10px] text-slate-700">
                                                        Candidate Signature &amp; Date:
                                                    </span>
                                                    <span
                                                        className="w-48 border-b inline-block"
                                                        style={{ borderColor: sheetPrimary }}
                                                    />
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </div>

                                <div
                                    className="col-span-5 border p-3 rounded-sm flex flex-col justify-between gap-2"
                                    style={{
                                        borderColor: sheetPrimary,
                                        borderLeft: `4px solid ${sheetSecondary}`,
                                        backgroundColor: hexWithAlpha(sheetSecondary, "14"),
                                    }}
                                >
                                    <div className="space-y-1">
                                        <div
                                            className="font-black uppercase text-[10px] tracking-wider"
                                            style={{ color: sheetPrimary }}
                                        >
                                            Shading Instructions:
                                        </div>
                                        <p className="text-[10px] leading-snug text-slate-700">
                                            1. Use an HB Pencil or dark ballpoint pen to shade circles completely.
                                            <br />
                                            2. Erase cleanly if you wish to change an answer.
                                            <br />
                                            3. Do NOT fold, tear, or mark the black corner alignment squares.
                                        </p>
                                    </div>

                                    {/* Visual Good vs Bad Shading Guide */}
                                    <div
                                        className="bg-white rounded border grid grid-cols-12 overflow-hidden"
                                        style={{ borderColor: hexWithAlpha(sheetPrimary, "35") }}
                                    >
                                        <div className="col-span-8 p-1.5 pr-2 border-r border-slate-200">
                                            <div className="text-[8px] font-black uppercase tracking-wider text-rose-700 mb-1 flex items-center gap-1">
                                                <span aria-hidden="true">✕</span> Wrong Shading
                                            </div>
                                            <div className="grid grid-cols-4 gap-1 text-center">
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto" aria-label="Incorrect tick mark shading">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <path d="M7.5 12.5 L10.8 15.8 L18.5 6.5" fill="none" stroke="#0F172A" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                                                    </svg>
                                                    <div className="text-[7.5px] font-bold text-slate-600 leading-none">Tick</div>
                                                </div>
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto" aria-label="Incorrect cross mark shading">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <path d="M8 8 L16 16 M16 8 L8 16" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
                                                    </svg>
                                                    <div className="text-[7.5px] font-bold text-slate-600 leading-none">Cross</div>
                                                </div>
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto" aria-label="Incorrect partial dot shading">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <circle cx="12" cy="12" r="3.3" fill="#0F172A" />
                                                    </svg>
                                                    <div className="text-[7.5px] font-bold text-slate-600 leading-none">Partial</div>
                                                </div>
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto" aria-label="Incorrect messy overflow shading">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <path d="M4.5 9.5 L18 6.5 L6.5 14 L19.5 11.5 L7 18 L18 16.5" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                    </svg>
                                                    <div className="text-[7.5px] font-bold text-slate-600 leading-none">Messy</div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="col-span-4 p-1.5 bg-emerald-50/70 flex flex-col items-center justify-between text-center">
                                            <div className="text-[8px] font-black uppercase tracking-wider text-emerald-700 flex items-center gap-0.5">
                                                <span aria-hidden="true">✓</span> Correct
                                            </div>
                                            <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto" aria-label="Correct solid bubble shading">
                                                <circle cx="12" cy="12" r="8" fill="#0F172A" stroke="#0F172A" strokeWidth="1.5" />
                                            </svg>
                                            <div className="text-[7.5px] font-black text-emerald-800 leading-none">Solid Fill</div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Answer Grid Header Bar */}
                            <div className="flex-1 flex flex-col gap-3">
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
                                            ? "MULTI-SELECT ALLOWED"
                                            : "SHADE ONE OPTION"}
                                    </span>
                                </div>

                                {/* Adaptive Bubble Columns automatically occupying available space */}
                                <div
                                    className={`flex-1 grid ${htmlGrid.gridGapClass}`}
                                    style={{
                                        gridTemplateColumns: `repeat(${htmlGrid.columns}, minmax(0, 1fr))`,
                                        gridTemplateRows: `repeat(${htmlGrid.rows}, minmax(26px, 1fr))`,
                                    }}
                                >
                                    {questions.map((qNum) => (
                                        <div
                                            key={qNum}
                                            className={`flex items-center justify-between border-b ${htmlGrid.cellPaddingClass}`}
                                            style={{
                                                borderColor: hexWithAlpha(sheetPrimary, "22"),
                                                backgroundColor:
                                                    qNum % 2 === 0
                                                        ? hexWithAlpha(sheetPrimary, "06")
                                                        : "#FFFFFF",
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
                                    PAPER ID: {exam.examCode}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 3: WEB OMR SHEET GRADER / SIMULATOR */}
            {activeTab === "simulator" && (
                <Card className="rounded-3xl border-slate-200 bg-white shadow-xs">
                    <CardHeader className="border-b border-slate-100 bg-slate-50/50 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <CardTitle className="text-base font-black text-slate-900">
                                {isAutomaticMode
                                    ? "Automatic Barcode OMR Grader & Scanner"
                                    : "Interactive OMR Sheet Grader & Sync Simulator"}
                            </CardTitle>
                            <CardDescription className="text-xs">
                                {isAutomaticMode
                                    ? "Scan a student's dedicated OMR sheet barcode to automatically identify the candidate, grade shaded bubbles, and record the result without manual candidate selection."
                                    : "Select an enrolled candidate or enter an Admission Number, shade the candidate's bubbles below, and grade against the Master Answer Key. Ungraded sheets start completely blank."}
                            </CardDescription>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            {currentCandidateGradedItem ? (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Graded: {currentCandidateGradedItem.rawScore}/{currentCandidateGradedItem.totalMarks} ({currentCandidateGradedItem.percentage}%)
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                    Not Yet Graded (Blank Sheet)
                                </span>
                            )}
                            <button
                                type="button"
                                onClick={() => setSimAnswers({})}
                                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1"
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Clear Sheet
                            </button>
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 space-y-6">
                        {isAutomaticMode ? (
                            <div className="space-y-4">
                                <div className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-4 space-y-3">
                                    <div className="flex flex-col lg:flex-row lg:items-end gap-3">
                                        <div className="flex-1 space-y-1">
                                            <label className="text-xs font-black text-indigo-950 uppercase tracking-wide flex items-center gap-1.5">
                                                <QrCode className="h-3.5 w-3.5 text-indigo-600" />
                                                Scan Student Sheet Barcode
                                            </label>
                                            <div className="flex items-center gap-2">
                                                <input
                                                    ref={barcodeInputRef}
                                                    autoFocus
                                                    value={scanBarcodeInput}
                                                    onChange={(e) => {
                                                        setScanBarcodeInput(e.target.value);
                                                        if (barcodeError) setBarcodeError(null);
                                                    }}
                                                    onKeyDown={(e) => {
                                                        if (e.key === "Enter") {
                                                            e.preventDefault();
                                                            handleVerifyBarcode();
                                                        }
                                                    }}
                                                    placeholder="Scan barcode with USB/Bluetooth scanner or paste e.g. GA-OMR202-..."
                                                    className="w-full h-10 rounded-xl border border-indigo-200 bg-white px-3.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    onClick={() => handleVerifyBarcode()}
                                                    className="h-10 rounded-xl font-bold text-xs px-4 border-indigo-300 text-indigo-900 bg-white hover:bg-indigo-50 shrink-0"
                                                >
                                                    Verify Barcode
                                                </Button>
                                                <input
                                                    ref={barcodeImageInputRef}
                                                    type="file"
                                                    accept="image/*"
                                                    onChange={handleBarcodeImageUpload}
                                                    className="hidden"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    disabled={scanningImageBarcode}
                                                    onClick={() => barcodeImageInputRef.current?.click()}
                                                    className="h-10 rounded-xl font-bold text-xs px-3.5 border-slate-300 bg-white text-slate-700 shrink-0"
                                                    title="Decode Code-128 barcode from scanned sheet image"
                                                >
                                                    {scanningImageBarcode ? (
                                                        <Loader2 className="h-4 w-4 animate-spin" />
                                                    ) : (
                                                        <>
                                                            <Upload className="h-3.5 w-3.5 mr-1.5" /> Scan Image
                                                        </>
                                                    )}
                                                </Button>
                                            </div>
                                        </div>
                                        <div className="shrink-0">
                                            <Button
                                                onClick={handleSimulateGrade}
                                                disabled={isPending || !verifiedSheet}
                                                className="w-full lg:w-auto h-10 rounded-xl font-bold text-xs px-5 bg-indigo-600 hover:bg-indigo-700 text-white"
                                            >
                                                {isPending ? (
                                                    <>
                                                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Auto-Grading...
                                                    </>
                                                ) : (
                                                    <>
                                                        <ScanLine className="h-4 w-4 mr-1.5" /> Auto-Grade &amp; Record Sheet
                                                    </>
                                                )}
                                            </Button>
                                        </div>
                                    </div>

                                    {barcodeError && (
                                        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                                            {barcodeError}
                                        </div>
                                    )}

                                    {verifiedSheet ? (
                                        <div className="p-3 rounded-xl bg-white border border-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div className="flex items-center gap-2.5">
                                                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                                                <div>
                                                    <div className="text-xs font-black text-slate-900">
                                                        Verified Candidate: {verifiedSheet.studentName}
                                                    </div>
                                                    <div className="text-[11px] font-mono text-slate-600">
                                                        Admission/Exam ID: <strong>{verifiedSheet.studentIdentifier}</strong> &bull; Sheet Barcode: <strong>{verifiedSheet.barcode}</strong>
                                                    </div>
                                                </div>
                                            </div>
                                            <span
                                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                                    verifiedSheet.status === "GRADED"
                                                        ? "bg-emerald-100 text-emerald-800"
                                                        : "bg-blue-100 text-blue-800"
                                                }`}
                                            >
                                                {verifiedSheet.status}
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="text-[11px] font-semibold text-indigo-800">
                                            Waiting for sheet barcode scan — candidate identity locks automatically before grading.
                                        </div>
                                    )}
                                </div>

                                {automaticCandidates.length > 0 && (
                                    <div className="rounded-2xl border border-slate-200 overflow-hidden">
                                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                                            <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                                                Issued Student Barcode Sheets ({automaticCandidates.filter((c) => c.status === "GRADED").length}/{automaticCandidates.length} Graded)
                                            </span>
                                            <span className="text-[11px] text-slate-500 font-medium">
                                                Click &ldquo;Scan / Load&rdquo; to test barcode lookup instantly
                                            </span>
                                        </div>
                                        <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                                            {automaticCandidates.map((cand) => (
                                                <div
                                                    key={cand.studentId}
                                                    className={`px-4 py-2 flex items-center justify-between gap-3 text-xs ${
                                                        verifiedSheet?.studentId === cand.studentId
                                                            ? "bg-indigo-50/70"
                                                            : "bg-white hover:bg-slate-50"
                                                    }`}
                                                >
                                                    <div className="min-w-0">
                                                        <span className="font-bold text-slate-900">{cand.fullName}</span>
                                                        <span className="text-slate-500 font-mono ml-2">
                                                            ({cand.admissionNumber})
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-2.5 shrink-0">
                                                        <code className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                                                            {cand.barcode}
                                                        </code>
                                                        <span
                                                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                                                cand.status === "GRADED"
                                                                    ? "bg-emerald-100 text-emerald-800"
                                                                    : "bg-amber-100 text-amber-800"
                                                            }`}
                                                        >
                                                            {cand.status}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleVerifyBarcode(cand.barcode)}
                                                            className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-bold"
                                                        >
                                                            Scan / Load
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="grid sm:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200 items-end">
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-slate-700">Select Enrolled Candidate</label>
                                    <select
                                        value={simStudentId}
                                        onChange={(e) => {
                                            const newId = e.target.value;
                                            const st = students.find((s) => s.id === newId);
                                            setSimStudentId(newId);
                                            if (!st) {
                                                setSimStudentIdentifier("");
                                                setSimAnswers({});
                                                return;
                                            }
                                            setSimStudentIdentifier(st.admissionNumber);

                                            const existing = findGradedItemForCandidate(
                                                exam.resultItems || [],
                                                newId,
                                                st.admissionNumber
                                            );
                                            setSimAnswers(existing ? existing.answers || {} : {});
                                        }}
                                        className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold"
                                    >
                                        <option value="">-- Custom Admission Number --</option>
                                        {students.map((s) => {
                                            const graded = findGradedItemForCandidate(
                                                exam.resultItems || [],
                                                s.id,
                                                s.admissionNumber
                                            );
                                            return (
                                                <option key={s.id} value={s.id}>
                                                    {s.fullName} ({s.admissionNumber})
                                                    {graded ? ` — Graded: ${graded.percentage}%` : " — Ungraded"}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-slate-700">Candidate Admission Number</label>
                                    <input
                                        value={simStudentIdentifier}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            setSimStudentIdentifier(val);
                                            const matchedStudent = students.find(
                                                (s) =>
                                                    String(s.admissionNumber || "").trim().toLowerCase() ===
                                                    val.trim().toLowerCase()
                                            );
                                            const nextStudentId = matchedStudent ? matchedStudent.id : "";
                                            setSimStudentId(nextStudentId);
                                            const existing = findGradedItemForCandidate(
                                                exam.resultItems || [],
                                                nextStudentId,
                                                val
                                            );
                                            setSimAnswers(existing ? existing.answers || {} : {});
                                        }}
                                        placeholder="e.g. ADM/2026/001"
                                        className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-mono font-bold"
                                    />
                                </div>
                                <div>
                                    <Button
                                        onClick={handleSimulateGrade}
                                        disabled={isPending}
                                        className="w-full h-10 rounded-xl font-bold text-xs"
                                    >
                                        {isPending ? (
                                            <>
                                                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Grading Sheet...
                                            </>
                                        ) : (
                                            <>
                                                <ScanLine className="h-4 w-4 mr-1.5" /> Grade &amp; Sync Candidate Sheet
                                            </>
                                        )}
                                    </Button>
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                            {questions.map((qNum) => {
                                const selected = simAnswers[String(qNum)] || [];
                                const isMulti = selected.length > 1;
                                return (
                                    <div
                                        key={qNum}
                                        className={`flex items-center justify-between p-2.5 rounded-xl border ${isMulti
                                                ? "border-amber-400 bg-amber-50"
                                                : selected.length === 1
                                                    ? "border-indigo-200 bg-indigo-50/40"
                                                    : "border-slate-200 bg-slate-50/60"
                                            }`}
                                    >
                                        <span className="text-xs font-black text-slate-700 w-7">{qNum}.</span>
                                        <div className="flex items-center gap-1.5">
                                            {options.map((opt) => {
                                                const active = selected.includes(opt);
                                                return (
                                                    <button
                                                        key={opt}
                                                        type="button"
                                                        onClick={() => toggleOption(qNum, opt, "sim")}
                                                        className={`h-7 w-7 rounded-full text-xs font-black transition-all flex items-center justify-center border ${active
                                                                ? "bg-indigo-600 text-white border-indigo-600"
                                                                : "bg-white text-slate-600 border-slate-300"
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
            )}
        </div>
    );
}
