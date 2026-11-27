import { useMemo, useState } from "react";
import QRCode from "qrcode";
import { ChevronLeft, ChevronRight, Download, Loader2, Printer, QrCode } from "lucide-react";
import { encodeOmrCandidateQrPayload, getHtmlOmrGridVisualSpec } from "@repo/omr-core";
import { resolvePortalAssetUrl } from "../lib/config";
import { getContrastInk, normalizeHexColor } from "../lib/themeColors";
import type { OmrSheetCandidate } from "../lib/omrPdfExport";

function hexWithAlpha(hex: string, alphaHex: string): string {
    return `${normalizeHexColor(hex, "#141f52")}${alphaHex}`;
}

function formatOmrDuration(minutes?: number | null): string {
    const mins = Number(minutes) || 60;
    if (mins < 60) return `${mins} mins`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem === 0 ? `${hrs} hr${hrs > 1 ? "s" : ""}` : `${hrs}h ${rem}m`;
}

export interface OmrSheetPreviewExam {
    id: string;
    title: string;
    examCode: string;
    totalQuestions: number;
    optionsCount: number;
    totalMarks: number;
    durationMinutes?: number | null;
    sessionName?: string | null;
    termName?: string | null;
    scoringType?: string | null;
    markingMode?: string | null;
    subject?: { name?: string | null; code?: string | null } | null;
    class?: { name?: string | null } | null;
    classArm?: { name?: string | null } | null;
}

export interface OmrSheetPreviewSchoolInfo {
    name?: string;
    address?: string;
    email?: string;
    phone?: string;
    slogan?: string;
    logoUrl?: string;
    themePrimary?: string;
    themeSecondary?: string;
}

interface OmrSheetPreviewProps {
    exam: OmrSheetPreviewExam;
    schoolName: string;
    schoolInfo: OmrSheetPreviewSchoolInfo;
    candidates?: Array<
        OmrSheetCandidate & {
            id?: string;
            studentId?: string;
        }
    >;
    savingPdf?: boolean;
    onDownloadSinglePdf?: (candidate: OmrSheetCandidate | null) => void;
    onDownloadBatchPdf?: () => void;
    onPrintSheet?: () => void;
}

export function OmrSheetPreview({
    exam,
    schoolName,
    schoolInfo,
    candidates = [],
    savingPdf = false,
    onDownloadSinglePdf,
    onDownloadBatchPdf,
    onPrintSheet,
}: OmrSheetPreviewProps) {
    const [previewStudentIndex, setPreviewStudentIndex] = useState(0);

    const options =
        exam.optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
    const totalQ = Math.max(1, Number(exam.totalQuestions) || 50);
    const questions = useMemo(() => Array.from({ length: totalQ }, (_, i) => i + 1), [totalQ]);
    const htmlGrid = useMemo(() => getHtmlOmrGridVisualSpec(totalQ), [totalQ]);

    const sheetPrimary = normalizeHexColor(schoolInfo.themePrimary, "#141f52");
    const sheetSecondary = normalizeHexColor(schoolInfo.themeSecondary, "#FFD700");
    const sheetPrimaryFg = getContrastInk(sheetPrimary);
    const sheetSecondaryFg = getContrastInk(sheetSecondary);
    const resolvedLogo = resolvePortalAssetUrl(schoolInfo.logoUrl) || schoolInfo.logoUrl || null;
    const schoolInitials = (schoolName || "OMR")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || "")
        .join("");

    const isAutomaticMode = String(exam.markingMode || "").toUpperCase() === "AUTOMATIC";
    const safePreviewIdx =
        candidates.length > 0 ? Math.min(previewStudentIndex, candidates.length - 1) : 0;
    const previewCandidate =
        isAutomaticMode && candidates.length > 0 ? candidates[safePreviewIdx] || null : null;

    const candidatePreviewQr = useMemo(() => {
        if (!previewCandidate || !exam?.examCode) return null;
        try {
            const payload = encodeOmrCandidateQrPayload({
                examCode: exam.examCode,
                examId: exam.id,
                studentIdentifier: previewCandidate.admissionNumber,
                studentBarcode: previewCandidate.barcode,
            });
            const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
            return { size: qr.modules.size, data: qr.modules.data };
        } catch {
            return null;
        }
    }, [previewCandidate, exam.id, exam.examCode]);

    return (
        <div className="space-y-4">
            {/* Toolbar & Candidate Switcher */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1.5">
                        <div className="text-xs font-medium text-slate-600">
                            Ready-to-print A4 answer sheet preview with your school logo, school colors, exam code, and clear shading circles.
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
                                {resolvedLogo ? "School Logo Active" : "Monogram Fallback"}
                            </span>
                            {isAutomaticMode && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                                    <QrCode className="h-3 w-3" /> Personalized Student Sheets (
                                    {candidates.length})
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {onPrintSheet && (
                            <button
                                type="button"
                                onClick={onPrintSheet}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"
                            >
                                <Printer className="h-3.5 w-3.5" /> Print Preview
                            </button>
                        )}
                        {isAutomaticMode && onDownloadBatchPdf && (
                            <button
                                type="button"
                                disabled={savingPdf || candidates.length === 0}
                                onClick={onDownloadBatchPdf}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-indigo-800"
                            >
                                {savingPdf ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Download className="h-3.5 w-3.5" />
                                )}
                                All Students PDF ({candidates.length})
                            </button>
                        )}
                        {onDownloadSinglePdf && (
                            <button
                                type="button"
                                disabled={savingPdf || (isAutomaticMode && !previewCandidate)}
                                onClick={() => onDownloadSinglePdf(previewCandidate)}
                                style={{ backgroundColor: sheetPrimary, color: sheetPrimaryFg }}
                                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black shadow-xs hover:opacity-90 disabled:opacity-50"
                            >
                                {savingPdf ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <Download className="h-3.5 w-3.5" />
                                )}
                                {isAutomaticMode && previewCandidate
                                    ? "Selected Student PDF"
                                    : "Blank Master PDF"}
                            </button>
                        )}
                    </div>
                </div>

                {isAutomaticMode && (
                    <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        {candidates.length > 0 ? (
                            <>
                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                    <span className="text-[11px] font-black uppercase text-slate-500 shrink-0">
                                        Preview Student:
                                    </span>
                                    <select
                                        value={safePreviewIdx}
                                        onChange={(e) =>
                                            setPreviewStudentIndex(Number(e.target.value))
                                        }
                                        className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 max-w-md w-full"
                                    >
                                        {candidates.map((cand, idx) => (
                                            <option
                                                key={cand.id || cand.studentId || idx}
                                                value={idx}
                                            >
                                                {cand.fullName} ({cand.admissionNumber}) • [
                                                {cand.barcode}]
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                        type="button"
                                        disabled={safePreviewIdx <= 0}
                                        onClick={() =>
                                            setPreviewStudentIndex((i) => Math.max(0, i - 1))
                                        }
                                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold inline-flex items-center"
                                    >
                                        <ChevronLeft className="h-3.5 w-3.5 mr-0.5" /> Prev
                                    </button>
                                    <span className="text-xs font-mono font-bold text-slate-600 px-2">
                                        {safePreviewIdx + 1} / {candidates.length}
                                    </span>
                                    <button
                                        type="button"
                                        disabled={safePreviewIdx >= candidates.length - 1}
                                        onClick={() =>
                                            setPreviewStudentIndex((i) =>
                                                Math.min(candidates.length - 1, i + 1)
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
                                No students found in {exam.class?.name || "this class"} yet. Add
                                students to this class first to preview personalized student sheets.
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Responsive Horizontal Scroll Wrapper for True A4 Aspect Ratio on Mobile */}
            <div className="overflow-x-auto pb-2">
                <div
                    className="bg-white border-2 p-6 sm:p-8 min-w-[680px] max-w-4xl mx-auto shadow-lg relative min-h-[1080px] flex flex-col text-slate-900"
                    style={{
                        backgroundColor: "#FFFFFF",
                        color: "#0F172A",
                        borderColor: sheetPrimary,
                        WebkitPrintColorAdjust: "exact",
                        printColorAdjust: "exact",
                    }}
                >
                    {/* 4 Corner Fiducial Markers */}
                    <div className="h-5 w-5 sm:h-6 sm:w-6 bg-black absolute top-3.5 left-3.5 sm:top-4 sm:left-4" />
                    <div className="h-5 w-5 sm:h-6 sm:w-6 bg-black absolute top-3.5 right-3.5 sm:top-4 sm:right-4" />
                    <div className="h-5 w-5 sm:h-6 sm:w-6 bg-black absolute bottom-3.5 left-3.5 sm:bottom-4 sm:left-4" />
                    <div className="h-5 w-5 sm:h-6 sm:w-6 bg-black absolute bottom-3.5 right-3.5 sm:bottom-4 sm:right-4" />

                    <div className="px-5 py-2 flex-1 flex flex-col gap-5">
                        {/* Dual-Tone School Brand Stripe */}
                        <div className="h-2 w-full flex overflow-hidden rounded-full">
                            <div
                                className="h-full flex-[3]"
                                style={{ backgroundColor: sheetPrimary }}
                            />
                            <div
                                className="h-full flex-1"
                                style={{ backgroundColor: sheetSecondary }}
                            />
                        </div>

                        {/* School & Exam Sheet Header */}
                        <div
                            className="border-b-2 pb-4 pt-3 px-4 rounded-t-lg flex items-start justify-between gap-4"
                            style={{
                                borderColor: sheetPrimary,
                                backgroundColor: hexWithAlpha(sheetPrimary, "08"),
                            }}
                        >
                            <div className="flex items-start gap-3.5 min-w-0">
                                {resolvedLogo ? (
                                    <div
                                        className="h-16 w-16 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden shadow-xs"
                                        style={{
                                            backgroundColor: "#FFFFFF",
                                            border: `2px solid ${sheetSecondary}`,
                                            boxShadow: `0 0 0 1px ${hexWithAlpha(sheetPrimary, "33")}`,
                                        }}
                                    >
                                        <img
                                            src={resolvedLogo}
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
                                    <div
                                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-widest mb-1"
                                        style={{
                                            backgroundColor: sheetSecondary,
                                            color: sheetSecondaryFg,
                                        }}
                                    >
                                        {isAutomaticMode && previewCandidate
                                            ? "GENALPHA OMR • STUDENT ANSWER SHEET"
                                            : "GENALPHA OMR ANSWER SHEET"}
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
                                    {(schoolInfo.address ||
                                        schoolInfo.phone ||
                                        schoolInfo.email) && (
                                        <div className="text-[10px] text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                                            {schoolInfo.address && (
                                                <span>{schoolInfo.address}</span>
                                            )}
                                            {schoolInfo.phone && (
                                                <span>Tel: {schoolInfo.phone}</span>
                                            )}
                                            {schoolInfo.email && (
                                                <span>Email: {schoolInfo.email}</span>
                                            )}
                                        </div>
                                    )}
                                    <div
                                        className="text-xs font-extrabold text-slate-900 mt-2 pl-2.5 py-0.5 rounded-r"
                                        style={{
                                            borderLeft: `3px solid ${sheetSecondary}`,
                                            backgroundColor: hexWithAlpha(sheetSecondary, "18"),
                                        }}
                                    >
                                        {exam.title} &mdash; {exam.subject?.name || "Subject"} (
                                        {exam.class?.name || "Class"}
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
                                    <QrCode
                                        className="h-11 w-11 shrink-0"
                                        style={{ color: sheetPrimary }}
                                    />
                                    <div className="text-[10px] font-mono leading-snug text-slate-800">
                                        <div className="font-bold">QS: {totalQ}</div>
                                        <div>OPTS: {exam.optionsCount}</div>
                                        <div>MARKS: {exam.totalMarks}</div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Metadata Strip */}
                        <div
                            className="grid grid-cols-4 border rounded-sm overflow-hidden text-xs divide-x"
                            style={{
                                borderColor: sheetPrimary,
                                backgroundColor: hexWithAlpha(sheetPrimary, "06"),
                            }}
                        >
                            {[
                                {
                                    label: "Exam Subject",
                                    val: `${exam.subject?.name || "General"}${
                                        exam.subject?.code ? ` (${exam.subject.code})` : ""
                                    }`,
                                },
                                {
                                    label: "Academic Session",
                                    val: exam.sessionName || "Current Session",
                                },
                                { label: "Term", val: exam.termName || "First Term" },
                                {
                                    label: "Time Allowed",
                                    val: formatOmrDuration(exam.durationMinutes),
                                },
                            ].map((item) => (
                                <div
                                    key={item.label}
                                    className="px-3 py-1.5"
                                    style={{ borderColor: hexWithAlpha(sheetPrimary, "30") }}
                                >
                                    <div
                                        className="text-[8.5px] font-black uppercase tracking-wider"
                                        style={{ color: sheetPrimary }}
                                    >
                                        {item.label}
                                    </div>
                                    <div className="font-extrabold text-slate-900 text-[11px] truncate">
                                        {item.val}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Candidate Details & Visual Shading Instructions */}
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
                                    Student Details
                                </div>
                                <div className="p-3 space-y-2.5 bg-white">
                                    {isAutomaticMode && previewCandidate ? (
                                        <div className="flex items-stretch justify-between gap-3">
                                            <div className="flex-1 space-y-2 min-w-0">
                                                <div className="border-b border-dashed border-slate-300 pb-1">
                                                    <span className="font-bold uppercase text-[9px] text-slate-500 block">
                                                        Student Full Name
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
                                                        Admission Number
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
                                                        width={82}
                                                        height={82}
                                                        viewBox={`-1 -1 ${candidatePreviewQr.size + 2} ${candidatePreviewQr.size + 2}`}
                                                        className="block"
                                                        aria-label={`Student QR ${previewCandidate.admissionNumber}`}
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
                                                                    x={idx % candidatePreviewQr.size}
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
                                                        STUDENT EXAM QR
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <>
                                            <div className="flex items-center justify-between border-b border-dashed border-slate-300 pb-1.5">
                                                <span className="font-bold uppercase text-[10px] text-slate-700">
                                                    Student Full Name:
                                                </span>
                                                <span
                                                    className="w-44 border-b inline-block"
                                                    style={{ borderColor: sheetPrimary }}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between border-b border-dashed border-slate-300 pb-1.5">
                                                <span className="font-bold uppercase text-[10px] text-slate-700">
                                                    Admission Number:
                                                </span>
                                                <span
                                                    className="w-44 border-b inline-block"
                                                    style={{ borderColor: sheetPrimary }}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <span className="font-bold uppercase text-[10px] text-slate-700">
                                                    Signature &amp; Date:
                                                </span>
                                                <span
                                                    className="w-44 border-b inline-block"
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
                                        1. Use an HB Pencil or dark pen to shade circles completely.
                                        <br />
                                        2. Erase cleanly if you wish to change an answer.
                                        <br />
                                        3. Do NOT fold, tear, or write over the black corner
                                        squares.
                                    </p>
                                </div>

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
                                                <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto">
                                                    <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                    <path d="M7.5 12.5 L10.8 15.8 L18.5 6.5" fill="none" stroke="#0F172A" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                                                </svg>
                                                <div className="text-[7.5px] font-bold text-slate-600 leading-none">Tick</div>
                                            </div>
                                            <div className="space-y-0.5">
                                                <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto">
                                                    <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                    <path d="M8 8 L16 16 M16 8 L8 16" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
                                                </svg>
                                                <div className="text-[7.5px] font-bold text-slate-600 leading-none">Cross</div>
                                            </div>
                                            <div className="space-y-0.5">
                                                <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto">
                                                    <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                    <circle cx="12" cy="12" r="3.3" fill="#0F172A" />
                                                </svg>
                                                <div className="text-[7.5px] font-bold text-slate-600 leading-none">Half</div>
                                            </div>
                                            <div className="space-y-0.5">
                                                <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto">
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
                                        <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto">
                                            <circle cx="12" cy="12" r="8" fill="#0F172A" stroke="#0F172A" strokeWidth="1.5" />
                                        </svg>
                                        <div className="text-[7.5px] font-black text-emerald-800 leading-none">
                                            Full Shade
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Answer Bubbles Grid */}
                        <div className="flex-1 flex flex-col gap-3">
                            <div
                                className="px-3.5 py-1.5 rounded-t-sm flex items-center justify-between text-[10px] font-black uppercase tracking-wider shrink-0"
                                style={{
                                    backgroundColor: sheetPrimary,
                                    color: sheetPrimaryFg,
                                    borderBottom: `3px solid ${sheetSecondary}`,
                                }}
                            >
                                <span>Answer Bubbles ({totalQ} Questions)</span>
                                <span
                                    className="px-2 py-0.5 rounded text-[9px] font-black"
                                    style={{
                                        backgroundColor: sheetSecondary,
                                        color: sheetSecondaryFg,
                                    }}
                                >
                                    {exam.scoringType === "MULTI_SELECT"
                                        ? "MULTIPLE ANSWERS ALLOWED"
                                        : "SHADE ONE OPTION ONLY"}
                                </span>
                            </div>

                            <div
                                className={`flex-1 grid ${htmlGrid.gridGapClass}`}
                                style={{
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
                                        <div
                                            className={`flex items-center ${htmlGrid.bubbleGroupGapClass}`}
                                        >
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

                        {/* Footer */}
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
                                {schoolInfo.slogan && <span>• {schoolInfo.slogan}</span>}
                            </div>
                            <div className="font-mono font-bold" style={{ color: sheetPrimary }}>
                                EXAM CODE: {exam.examCode}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
