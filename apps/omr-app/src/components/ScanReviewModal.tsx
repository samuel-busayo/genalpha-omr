import { useEffect, useMemo, useRef, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Crop,
    Eye,
    EyeOff,
    QrCode,
    RotateCcw,
    Save,
    UserCheck,
    X,
} from "lucide-react";
import type { ProcessedOmrSheetResult } from "../lib/omr/OmrVisionPipeline";
import {
    GradedSheetResult,
    OmrExamPackage,
    buildQuestionCrossCheck,
    gradeCandidateOmrSheet,
} from "../lib/omr/ScoringEngine";

interface ScanReviewModalProps {
    exam: OmrExamPackage;
    scanResult: ProcessedOmrSheetResult;
    existingSheets: GradedSheetResult[];
    onConfirmSave: (params: {
        studentId?: string;
        studentIdentifier: string;
        studentName: string;
        sheetBarcode?: string;
        answers: Record<string, string[]>;
        averageConfidence: number;
        flaggedQuestions: number[];
        isManualOverride: boolean;
    }) => Promise<void>;
    onRetake: () => void;
    retakeLabel?: string;
    onAdjustCorners?: () => void;
    onCancel: () => void;
}

export function ScanReviewModal({
    exam,
    scanResult,
    existingSheets,
    onConfirmSave,
    onRetake,
    retakeLabel = "Retake",
    onAdjustCorners,
    onCancel,
}: ScanReviewModalProps) {
    const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const [answers, setAnswers] = useState<Record<string, string[]>>(
        () => ({ ...scanResult.answers })
    );
    const [showBubbleOverlay, setShowBubbleOverlay] = useState(true);
    const [useCleanView, setUseCleanView] = useState(true);
    const [isManualOverride, setIsManualOverride] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [questionFilter, setQuestionFilter] = useState<
        "all" | "wrong" | "correct" | "blank" | "flagged"
    >("all");

    // Candidate Identity Binding
    const initialAutoBarcode =
        scanResult.detectedBarcode ||
        scanResult.candidateQrPayload?.studentBarcode ||
        scanResult.qrPayload?.studentBarcode ||
        "";
    const initialAutoStudentIdent =
        scanResult.detectedStudentIdentifier ||
        scanResult.candidateQrPayload?.studentIdentifier ||
        "";
    const [selectedStudentId, setSelectedStudentId] = useState("");
    const [studentIdentifier, setStudentIdentifier] = useState(initialAutoStudentIdent);
    const [studentName, setStudentName] = useState("");
    const [barcodeText, setBarcodeText] = useState(initialAutoBarcode);
    const [bindingError, setBindingError] = useState<string | null>(null);

    const isAutomatic = exam.markingMode === "AUTOMATIC" || scanResult.markingMode === "AUTOMATIC";
    const options = useMemo(
        () =>
            Array.from({ length: exam.optionsCount || 4 }, (_, i) =>
                String.fromCharCode(65 + i)
            ),
        [exam.optionsCount]
    );

    // Resolve candidate automatically from scanned sheet barcode or candidate QR Exam ID
    useEffect(() => {
        const cleanBarcode = barcodeText.trim().toUpperCase();
        const cleanIdent = initialAutoStudentIdent.trim().toUpperCase();

        if (!cleanBarcode && !cleanIdent) {
            if (isAutomatic) {
                setBindingError(
                    `Could not read the student QR or barcode from this photo.${scanResult.decoderWarning
                        ? ` (${scanResult.decoderWarning})`
                        : ""
                    } Try taking a closer photo in brighter light, or pick the student below.`
                );
            }
            return;
        }

        const students = exam.students || [];
        const match =
            (cleanBarcode
                ? students.find(
                    (s) => String(s.sheetBarcode || "").trim().toUpperCase() === cleanBarcode
                )
                : undefined) ||
            (cleanIdent
                ? students.find(
                    (s) => String(s.admissionNumber || "").trim().toUpperCase() === cleanIdent
                )
                : undefined);

        if (match) {
            setSelectedStudentId(match.id);
            setStudentIdentifier(match.admissionNumber);
            setStudentName(match.fullName);
            if (!cleanBarcode && match.sheetBarcode) {
                setBarcodeText(match.sheetBarcode);
            }
            setBindingError(null);
        } else if (isAutomatic) {
            setSelectedStudentId("");
            const tokenLabel = cleanBarcode || cleanIdent;
            setBindingError(
                `Code "${tokenLabel}" did not match any student in ${exam.examCode}. Pick the student manually below or retake the photo.`
            );
        }
    }, [
        barcodeText,
        exam.examCode,
        exam.students,
        initialAutoStudentIdent,
        isAutomatic,
        scanResult.decoderWarning,
    ]);

    // Live check for wrong/previous dedicated sheet barcode when edited or entered manually
    const liveBarcodeMismatch = useMemo(() => {
        const cleanBc = barcodeText.trim().toUpperCase();
        if (!cleanBc) return null;
        const expectedPrefix =
            (exam.examCode || "OMR")
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, "")
                .slice(0, 6) || "OMR";
        const bcMatch = /^GA-([A-Z0-9]{1,6})-([A-F0-9]{8})$/i.exec(cleanBc);
        if (bcMatch && bcMatch[1]!.toUpperCase() !== expectedPrefix) {
            return `Wrong OMR-Sheet! Dedicated sheet code "${cleanBc}" does not belong to exam "${exam.examCode}".`;
        }
        const issuedBarcodes = (exam.students || [])
            .map((s) => (s.sheetBarcode || "").trim().toUpperCase())
            .filter(Boolean);
        if (issuedBarcodes.length > 0 && !issuedBarcodes.includes(cleanBc)) {
            return `Wrong or Previous OMR-Sheet! Dedicated sheet code "${cleanBc}" was not issued for exam "${exam.examCode}".`;
        }
        return null;
    }, [barcodeText, exam.examCode, exam.students]);

    const wrongSheetError = scanResult.qrExamMismatch || liveBarcodeMismatch;

    // Check duplicate local or cloud grading warning (ignored when script is rejected for re-scan)
    const alreadyGradedEntry = useMemo(() => {
        const cleanIdent = studentIdentifier.trim().toLowerCase();
        if (!cleanIdent && !selectedStudentId) return null;
        const localMatch = existingSheets.find(
            (s) =>
                s.examId === exam.id &&
                ((selectedStudentId && s.studentId === selectedStudentId) ||
                    (cleanIdent &&
                        String(s.studentIdentifier || "").trim().toLowerCase() === cleanIdent))
        );
        if (localMatch) return localMatch;

        const hasCloudMatch =
            cleanIdent &&
            (exam.gradedStudentIdentifiers || []).some(
                (id) => String(id || "").trim().toLowerCase() === cleanIdent
            );
        if (hasCloudMatch) {
            return {
                studentName: studentName || studentIdentifier,
                scannedAt: "",
                rawScore: null as number | null,
                totalMarks: exam.totalMarks,
            };
        }
        return null;
    }, [
        exam.gradedStudentIdentifiers,
        exam.id,
        exam.totalMarks,
        existingSheets,
        selectedStudentId,
        studentIdentifier,
        studentName,
    ]);

    // Live deterministic scoring & per-question answer-key cross-check
    const liveScore = useMemo(
        () => gradeCandidateOmrSheet(answers, exam),
        [answers, exam]
    );
    const crossCheckRows = useMemo(
        () => buildQuestionCrossCheck(answers, exam),
        [answers, exam]
    );
    const filteredCrossCheckRows = useMemo(() => {
        if (questionFilter === "all") return crossCheckRows;
        if (questionFilter === "flagged") {
            const set = new Set(scanResult.flaggedQuestions);
            return crossCheckRows.filter((r) => set.has(r.questionNumber));
        }
        if (questionFilter === "blank") {
            return crossCheckRows.filter(
                (r) => r.outcome === "blank" || r.outcome === "invalid"
            );
        }
        return crossCheckRows.filter((r) => r.outcome === questionFilter);
    }, [crossCheckRows, questionFilter, scanResult.flaggedQuestions]);

    // Paint perspective-rectified A4 sheet preview + live bubble overlays
    useEffect(() => {
        const canvas = previewCanvasRef.current;
        const previewBuf =
            useCleanView && scanResult.cleanPreview
                ? scanResult.cleanPreview
                : scanResult.reviewPreview;
        if (!canvas || !previewBuf) return;

        const { data, width, height, scale } = previewBuf;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const imgData = new ImageData(new Uint8ClampedArray(data), width, height);
        ctx.putImageData(imgData, 0, 0);

        if (!showBubbleOverlay || Boolean(wrongSheetError)) return;

        for (const qReading of scanResult.readings) {
            const currentAns = answers[String(qReading.questionNumber)] || [];
            const cat = qReading.confidenceAssessment.heatmapColor;

            for (const b of qReading.bubbleScores) {
                const isSelected = currentAns.includes(b.option);
                const cx = b.cxPx / scale;
                const cy = b.cyPx / scale;
                const r = Math.max(3, b.radiusPx / scale);

                ctx.beginPath();
                ctx.arc(cx, cy, r + 1, 0, Math.PI * 2);

                if (isSelected) {
                    ctx.strokeStyle =
                        cat === "red"
                            ? "#e11d48"
                            : cat === "amber"
                                ? "#d97706"
                                : "#059669";
                    ctx.fillStyle =
                        cat === "red"
                            ? "rgba(225, 29, 72, 0.28)"
                            : cat === "amber"
                                ? "rgba(217, 119, 6, 0.28)"
                                : "rgba(5, 150, 105, 0.28)";
                    ctx.lineWidth = 1.8;
                    ctx.fill();
                    ctx.stroke();
                } else if (cat === "red" || qReading.confidenceAssessment.requiresReview) {
                    ctx.strokeStyle = "rgba(245, 158, 11, 0.45)";
                    ctx.lineWidth = 0.8;
                    ctx.stroke();
                }
            }
        }
    }, [answers, scanResult, showBubbleOverlay, useCleanView, wrongSheetError]);

    const toggleOption = (qNum: number, opt: string) => {
        setIsManualOverride(true);
        const key = String(qNum);
        setAnswers((prev) => {
            const cur = prev[key] || [];
            const next = cur.includes(opt)
                ? cur.filter((x) => x !== opt)
                : [...cur, opt];
            return { ...prev, [key]: next };
        });
    };

    const handleSave = async () => {
        if (wrongSheetError) {
            return;
        }
        const cleanId = studentIdentifier.trim();
        if (!cleanId) {
            setBindingError("Select a student or enter their Admission Number before saving.");
            return;
        }
        if (isAutomatic && !barcodeText.trim() && !selectedStudentId) {
            setBindingError(
                "Please scan the student barcode/QR or choose the student from the list."
            );
            return;
        }
        setIsSaving(true);
        try {
            await onConfirmSave({
                studentId: selectedStudentId || undefined,
                studentIdentifier: cleanId,
                studentName: studentName.trim() || cleanId,
                ...(barcodeText.trim()
                    ? { sheetBarcode: barcodeText.trim().toUpperCase() }
                    : {}),
                answers,
                averageConfidence: scanResult.averageConfidence,
                flaggedQuestions: scanResult.flaggedQuestions,
                isManualOverride,
            });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex flex-col justify-end sm:justify-center sm:p-4">
            <div className="bg-white rounded-t-3xl sm:rounded-3xl max-h-[94vh] w-full max-w-4xl lg:max-w-6xl mx-auto flex flex-col overflow-hidden shadow-2xl">
                {/* Header */}
                <div
                    className={`px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0 ${wrongSheetError
                            ? "bg-rose-600 border-rose-700 text-white"
                            : "border-slate-200"
                        }`}
                >
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            {wrongSheetError ? (
                                <>
                                    <AlertTriangle className="h-5 w-5 text-white shrink-0" />
                                    <h3 className="text-base font-black text-white uppercase tracking-wide">
                                        Wrong OMR-Sheet Detected
                                    </h3>
                                </>
                            ) : (
                                <>
                                    <h3 className="text-base font-black text-slate-900">
                                        Check Scanned Sheet
                                    </h3>
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
                                        {Math.round(scanResult.averageConfidence * 100)}% Clear
                                    </span>
                                    {scanResult.isUpsideDownFixed && (
                                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                                            Auto-Rotated
                                        </span>
                                    )}
                                    {scanResult.shadowRemoved && (
                                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                            Shadows Cleared
                                        </span>
                                    )}
                                    {scanResult.boundaryAssisted && (
                                        <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 text-[10px] font-bold">
                                            Edge Assisted
                                        </span>
                                    )}
                                    {scanResult.manualCropped && (
                                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                            Manual Crop
                                        </span>
                                    )}
                                    {scanResult.curveCorrected && (
                                        <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 text-[10px] font-bold">
                                            Sheet Flattened
                                        </span>
                                    )}
                                    {scanResult.enhanceMode && scanResult.enhanceMode !== "auto" && (
                                        <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 text-[10px] font-bold">
                                            {scanResult.enhanceMode === "no_shadow"
                                                ? "No Shadow"
                                                : scanResult.enhanceMode === "high_contrast"
                                                    ? "High Contrast"
                                                    : "Original"}
                                        </span>
                                    )}
                                </>
                            )}
                        </div>
                        <p
                            className={`text-xs mt-0.5 ${wrongSheetError ? "text-rose-100 font-semibold" : "text-slate-500"
                                }`}
                        >
                            {wrongSheetError
                                ? `Selected Exam: ${exam.title} (${exam.examCode})`
                                : `${exam.title} (${exam.examCode}) • Alignment ${Math.round(
                                    scanResult.perspectiveScore * 100
                                )}%`}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onCancel}
                        className={`h-9 w-9 rounded-xl flex items-center justify-center ${wrongSheetError
                                ? "bg-white/15 hover:bg-white/25 text-white"
                                : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                            }`}
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                    {wrongSheetError ? (
                        <div className="grid md:grid-cols-2 gap-4 items-start">
                            <div className="rounded-2xl bg-rose-50 border-2 border-rose-300 p-5 space-y-4">
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider">
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    Grading Blocked • Wrong OMR-Sheet
                                </div>

                                <p className="text-sm font-black text-rose-950 leading-snug">
                                    {wrongSheetError}
                                </p>

                                <div className="grid grid-cols-1 gap-2.5 text-xs">
                                    <div className="p-3 rounded-xl bg-white border border-rose-200">
                                        <div className="text-[10px] font-bold uppercase text-slate-500">
                                            Expected Dedicated Sheet Code
                                        </div>
                                        <div className="font-mono font-black text-slate-900 mt-0.5">
                                            {exam.examCode} — {exam.title}
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">
                                            {exam.totalQuestions} Questions • {exam.optionsCount} Options •{" "}
                                            {exam.markingMode || "MANUAL"} Mode
                                        </div>
                                    </div>

                                    <div className="p-3 rounded-xl bg-white border border-rose-200">
                                        <div className="text-[10px] font-bold uppercase text-rose-700">
                                            Detected on Scanned Paper
                                        </div>
                                        <div className="font-mono font-black text-rose-700 mt-0.5">
                                            {scanResult.detectedSheetCode ||
                                                barcodeText.trim() ||
                                                "No Valid OMR Sheet Code Detected"}
                                        </div>
                                    </div>
                                </div>

                                <p className="text-xs font-medium text-rose-900 leading-relaxed">
                                    To prevent saving scores under the wrong exam or a previous exam, this scan cannot be saved. Place the official printed OMR sheet for{" "}
                                    <strong className="font-mono">{exam.examCode}</strong> under the camera, or switch to the matching exam first.
                                </p>
                            </div>

                            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                                <span className="text-[11px] font-black uppercase text-slate-600 block">
                                    Captured Paper Preview
                                </span>
                                <canvas
                                    ref={previewCanvasRef}
                                    className="w-full rounded-xl border border-slate-200 bg-white shadow-xs"
                                />
                            </div>
                        </div>
                    ) : (
                        <>

                            {/* Duplicate Candidate Sheet Warning */}
                            {alreadyGradedEntry && (
                                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-900 font-semibold">
                                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                                    <div>
                                        Candidate <strong>{alreadyGradedEntry.studentName}</strong>{" "}
                                        was already graded
                                        {alreadyGradedEntry.scannedAt
                                            ? ` at ${new Date(alreadyGradedEntry.scannedAt).toLocaleTimeString()}`
                                            : " and uploaded"}
                                        {alreadyGradedEntry.rawScore !== null
                                            ? ` (${alreadyGradedEntry.rawScore}/${alreadyGradedEntry.totalMarks})`
                                            : ""}
                                        . Saving again will flag a server duplicate check unless this script was rejected by an admin.
                                    </div>
                                </div>
                            )}

                            {/* Score & Cross-Check Summary Strip */}
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-3 text-center">
                                <div>
                                    <div className="text-[10px] font-bold uppercase text-slate-400">
                                        Score
                                    </div>
                                    <div className="text-sm sm:text-base font-black text-slate-900">
                                        {liveScore.rawScore}/{liveScore.totalMarks}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[10px] font-bold uppercase text-emerald-700">
                                        Correct
                                    </div>
                                    <div className="text-sm sm:text-base font-black text-emerald-700">
                                        {liveScore.correctCount}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[10px] font-bold uppercase text-rose-700">
                                        Wrong
                                    </div>
                                    <div className="text-sm sm:text-base font-black text-rose-700">
                                        {liveScore.wrongCount}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[10px] font-bold uppercase text-slate-500">
                                        Blank / Multi
                                    </div>
                                    <div className="text-sm sm:text-base font-black text-slate-700">
                                        {liveScore.blankCount + liveScore.invalidCount}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[10px] font-bold uppercase text-slate-400">
                                        Grade ({liveScore.percentage}%)
                                    </div>
                                    <div className="text-sm sm:text-base font-black text-primary">
                                        {liveScore.grade}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[10px] font-bold uppercase text-slate-400">
                                        Flagged
                                    </div>
                                    <div
                                        className={`text-sm sm:text-base font-black ${scanResult.flaggedQuestions.length > 0
                                                ? "text-amber-600"
                                                : "text-emerald-600"
                                            }`}
                                    >
                                        {scanResult.flaggedQuestions.length}
                                    </div>
                                </div>
                            </div>

                            {/* Candidate Assignment Card */}
                            <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                        {isAutomatic ? (
                                            <QrCode className="h-4 w-4 text-primary" />
                                        ) : (
                                            <UserCheck className="h-4 w-4 text-primary" />
                                        )}
                                        {isAutomatic
                                            ? "Student Details (Auto-Detected)"
                                            : "Student Details"}
                                    </span>
                                    {barcodeText && (
                                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                            {barcodeText}
                                        </span>
                                    )}
                                </div>

                                {studentName && selectedStudentId && (
                                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                                                {(initialAutoBarcode &&
                                                    barcodeText.trim().toUpperCase() ===
                                                    initialAutoBarcode.trim().toUpperCase()) ||
                                                    (initialAutoStudentIdent &&
                                                        studentIdentifier.trim().toUpperCase() ===
                                                        initialAutoStudentIdent.trim().toUpperCase())
                                                    ? "Student Matched Automatically"
                                                    : "Selected Student"}
                                            </div>
                                            <div className="text-sm font-black text-emerald-950 truncate">
                                                {studentName}
                                            </div>
                                            <div className="text-[11px] font-mono font-bold text-emerald-800">
                                                {studentIdentifier}
                                            </div>
                                        </div>
                                        <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                                    </div>
                                )}

                                <div
                                    className={`grid gap-3 ${isAutomatic ? "sm:grid-cols-3" : "sm:grid-cols-2"
                                        }`}
                                >
                                    <div>
                                        <label className="text-[11px] font-bold text-slate-600 block mb-1">
                                            Select Student ({exam.students?.length || 0})
                                        </label>
                                        <select
                                            value={selectedStudentId}
                                            onChange={(e) => {
                                                const st = (exam.students || []).find(
                                                    (x) => x.id === e.target.value
                                                );
                                                setSelectedStudentId(e.target.value);
                                                if (st) {
                                                    setStudentIdentifier(st.admissionNumber);
                                                    setStudentName(st.fullName);
                                                    if (st.sheetBarcode) setBarcodeText(st.sheetBarcode);
                                                    setBindingError(null);
                                                }
                                            }}
                                            className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold"
                                        >
                                            <option value="">-- Choose Student --</option>
                                            {(exam.students || []).map((s) => (
                                                <option key={s.id} value={s.id}>
                                                    {s.fullName} ({s.admissionNumber})
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-[11px] font-bold text-slate-600 block mb-1">
                                            Admission / Exam ID
                                        </label>
                                        <input
                                            value={studentIdentifier}
                                            onChange={(e) => {
                                                setSelectedStudentId("");
                                                setStudentIdentifier(e.target.value);
                                                setBindingError(null);
                                            }}
                                            placeholder="e.g. ADM/2026/014"
                                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono font-bold"
                                        />
                                    </div>

                                    {isAutomatic && (
                                        <div>
                                            <label className="text-[11px] font-bold text-slate-600 block mb-1">
                                                Sheet Barcode
                                            </label>
                                            <input
                                                value={barcodeText}
                                                onChange={(e) => setBarcodeText(e.target.value.toUpperCase())}
                                                placeholder="e.g. GA-OMR202-8D64E952"
                                                className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono font-bold uppercase"
                                            />
                                        </div>
                                    )}
                                </div>

                                {bindingError && (
                                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
                                        {bindingError}
                                    </div>
                                )}
                            </div>

                            {/* Split Visual Sheet Preview + Question Grid Editor */}
                            <div className="grid md:grid-cols-2 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
                                <div className="lg:col-span-5 xl:col-span-6 lg:sticky lg:top-0 bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                        <span className="text-[11px] font-black uppercase text-slate-600">
                                            Scanned Sheet Preview
                                        </span>
                                        <div className="flex items-center gap-3">
                                            {scanResult.cleanPreview && (
                                                <button
                                                    type="button"
                                                    onClick={() => setUseCleanView((v) => !v)}
                                                    className="text-[11px] font-bold text-slate-600 hover:text-slate-900 underline"
                                                >
                                                    {useCleanView ? "Show Original" : "Show Clean View"}
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setShowBubbleOverlay((v) => !v)}
                                                className="text-[11px] font-bold text-primary flex items-center gap-1"
                                            >
                                                {showBubbleOverlay ? (
                                                    <>
                                                        <EyeOff className="h-3.5 w-3.5" /> Hide Marks
                                                    </>
                                                ) : (
                                                    <>
                                                        <Eye className="h-3.5 w-3.5" /> Show Marks
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                    <canvas
                                        ref={previewCanvasRef}
                                        className="w-full rounded-xl border border-slate-200 bg-white shadow-xs"
                                    />
                                </div>

                                <div className="lg:col-span-7 xl:col-span-6 space-y-3">
                                    {scanResult.flaggedQuestions.length > 0 && (
                                        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                                            <div className="font-black uppercase text-[10px] mb-1">
                                                Flagged Rows ({scanResult.flaggedQuestions.length}) — Tap to Fix
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {scanResult.flaggedQuestions.map((qNum) => (
                                                    <span
                                                        key={qNum}
                                                        className="px-2 py-0.5 rounded bg-white border border-amber-300 font-mono font-bold text-[11px]"
                                                    >
                                                        Q{qNum}: {(answers[String(qNum)] || []).join(",") || "Blank"}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        {(
                                            [
                                                { id: "all", label: `All (${exam.totalQuestions})` },
                                                { id: "wrong", label: `Wrong (${liveScore.wrongCount})` },
                                                { id: "correct", label: `Correct (${liveScore.correctCount})` },
                                                {
                                                    id: "blank",
                                                    label: `Blank (${liveScore.blankCount + liveScore.invalidCount})`,
                                                },
                                                {
                                                    id: "flagged",
                                                    label: `Flagged (${scanResult.flaggedQuestions.length})`,
                                                },
                                            ] as const
                                        ).map((tab) => (
                                            <button
                                                key={tab.id}
                                                type="button"
                                                onClick={() => setQuestionFilter(tab.id)}
                                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-colors ${questionFilter === tab.id
                                                        ? "bg-slate-900 text-white"
                                                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                                    }`}
                                            >
                                                {tab.label}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="border border-slate-200 rounded-2xl p-3 max-h-[420px] lg:max-h-[540px] overflow-y-auto space-y-1.5">
                                        {filteredCrossCheckRows.length === 0 ? (
                                            <div className="py-8 text-center text-xs font-semibold text-slate-500">
                                                No questions match the selected filter.
                                            </div>
                                        ) : (
                                            filteredCrossCheckRows.map((row) => {
                                                const qNum = row.questionNumber;
                                                const reading = scanResult.readings[qNum - 1];
                                                const cur = row.selectedOptions;
                                                const keyStr = row.keyOptions.join(",") || "—";
                                                const isProblem =
                                                    reading?.confidenceAssessment.category === "problem";
                                                const needsReview =
                                                    reading?.confidenceAssessment.requiresReview;

                                                return (
                                                    <div
                                                        key={qNum}
                                                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border ${isProblem || row.outcome === "wrong"
                                                                ? "bg-rose-50/70 border-rose-200"
                                                                : needsReview
                                                                    ? "bg-amber-50 border-amber-200"
                                                                    : row.outcome === "correct"
                                                                        ? "bg-emerald-50/50 border-emerald-200"
                                                                        : "bg-slate-50 border-slate-200"
                                                            }`}
                                                    >
                                                        <div className="flex items-center gap-1.5 min-w-[78px]">
                                                            <span className="font-mono text-xs font-black text-slate-700 w-8">
                                                                Q{qNum}
                                                            </span>
                                                            <span
                                                                className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${row.outcome === "correct"
                                                                        ? "bg-emerald-100 text-emerald-800"
                                                                        : row.outcome === "wrong"
                                                                            ? "bg-rose-100 text-rose-800"
                                                                            : "bg-amber-100 text-amber-900"
                                                                    }`}
                                                            >
                                                                {row.outcome === "correct"
                                                                    ? "OK"
                                                                    : row.outcome === "wrong"
                                                                        ? `Key:${keyStr}`
                                                                        : row.outcome === "invalid"
                                                                            ? `Multi:${keyStr}`
                                                                            : `Key:${keyStr}`}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center gap-1">
                                                            {options.map((opt) => {
                                                                const active = cur.includes(opt);
                                                                const isKeyOpt = row.keyOptions.includes(opt);
                                                                return (
                                                                    <button
                                                                        key={opt}
                                                                        type="button"
                                                                        onClick={() => toggleOption(qNum, opt)}
                                                                        className={`h-7 w-7 rounded-full text-[11px] font-black transition-colors ${active && isKeyOpt
                                                                                ? "bg-emerald-600 text-white shadow-xs"
                                                                                : active
                                                                                    ? "bg-rose-600 text-white shadow-xs"
                                                                                    : isKeyOpt
                                                                                        ? "bg-emerald-50 text-emerald-700 border-2 border-dashed border-emerald-500"
                                                                                        : "bg-white text-slate-600 border border-slate-300"
                                                                            }`}
                                                                    >
                                                                        {opt}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                        <span className="text-[10px] font-mono text-slate-400 w-8 text-right shrink-0">
                                                            {reading
                                                                ? `${Math.round(reading.confidence * 100)}%`
                                                                : ""}
                                                        </span>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {/* Sticky Footer Actions */}
                <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2.5 shrink-0 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                    {wrongSheetError ? (
                        <>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={onCancel}
                                    className="h-11 px-4 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold flex items-center gap-1.5"
                                >
                                    <X className="h-4 w-4" /> Close
                                </button>
                                {onAdjustCorners && (
                                    <button
                                        type="button"
                                        onClick={onAdjustCorners}
                                        className="h-11 px-4 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-black flex items-center gap-1.5"
                                    >
                                        <Crop className="h-4 w-4" /> Adjust Corners
                                    </button>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={onRetake}
                                className="flex-1 sm:flex-none sm:min-w-[220px] h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm"
                            >
                                <RotateCcw className="h-4 w-4" /> Scan Correct Sheet
                            </button>
                        </>
                    ) : (
                        <>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={onRetake}
                                    className="h-11 px-4 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold flex items-center gap-1.5"
                                >
                                    <RotateCcw className="h-4 w-4" /> {retakeLabel}
                                </button>
                                {onAdjustCorners && (
                                    <button
                                        type="button"
                                        onClick={onAdjustCorners}
                                        className="h-11 px-3.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-black flex items-center gap-1.5"
                                    >
                                        <Crop className="h-4 w-4" /> Adjust Corners
                                    </button>
                                )}
                            </div>

                            <button
                                type="button"
                                disabled={isSaving}
                                onClick={handleSave}
                                className="flex-1 sm:flex-none sm:min-w-[220px] h-11 px-5 rounded-xl bg-primary text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                {isSaving ? (
                                    "Saving..."
                                ) : (
                                    <>
                                        {alreadyGradedEntry ? (
                                            <CheckCircle2 className="h-4 w-4" />
                                        ) : (
                                            <Save className="h-4 w-4" />
                                        )}
                                        Confirm &amp; Save Score ({liveScore.rawScore}/{liveScore.totalMarks})
                                    </>
                                )}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

