import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import {
    ChevronLeft,
    ChevronRight,
    Download,
    Loader2,
    Printer,
    QrCode,
    ZoomIn,
    ZoomOut,
} from "lucide-react";
import {
    buildStandardSheetGeometry,
    encodeOmrUnifiedQrPayload,
    getHtmlOmrGridVisualSpec,
    normalizeMarkingMode,
} from "@repo/omr-core";
import { resolvePortalAssetUrl } from "../lib/config";
import { getContrastInk, normalizeHexColor } from "../lib/themeColors";
import type { OmrSheetCandidate } from "../lib/omrPdfExport";

export const SHEET_BASE_WIDTH = 794;

export function computeOmrSheetScale(containerWidth: number, baseWidth = SHEET_BASE_WIDTH): number {
    if (!Number.isFinite(containerWidth) || containerWidth <= 0 || containerWidth >= baseWidth) {
        return 1;
    }
    return Math.max(0.32, containerWidth / baseWidth);
}

function hexWithAlpha(hex: string, alphaHex: string): string {
    return `${normalizeHexColor(hex, "#141f52")}${alphaHex}`;
}

function formatOmrDuration(minutes?: number | null): string {
    const mins = Math.max(1, Math.round(Number(minutes) || 60));
    return `${mins} ${mins === 1 ? "Min" : "Mins"}`;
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
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const sheetRef = useRef<HTMLDivElement | null>(null);
    const [containerWidth, setContainerWidth] = useState<number>(0);
    const [sheetHeight, setSheetHeight] = useState<number>(1122);
    const [fitToScreen, setFitToScreen] = useState<boolean>(true);

    const options =
        exam.optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
    const totalQ = Math.max(1, Number(exam.totalQuestions) || 50);
    const questions = useMemo(() => Array.from({ length: totalQ }, (_, i) => i + 1), [totalQ]);
    const htmlGrid = useMemo(() => getHtmlOmrGridVisualSpec(totalQ), [totalQ]);

    useEffect(() => {
        const updateDims = () => {
            if (viewportRef.current) {
                setContainerWidth(viewportRef.current.clientWidth);
            }
            if (sheetRef.current) {
                setSheetHeight(sheetRef.current.offsetHeight || 1122);
            }
        };
        updateDims();

        let observer: ResizeObserver | null = null;
        if (typeof ResizeObserver !== "undefined") {
            observer = new ResizeObserver(updateDims);
            if (viewportRef.current) observer.observe(viewportRef.current);
            if (sheetRef.current) observer.observe(sheetRef.current);
        }
        window.addEventListener("resize", updateDims);
        return () => {
            observer?.disconnect();
            window.removeEventListener("resize", updateDims);
        };
    }, [totalQ, candidates.length, previewStudentIndex]);

    const fitScale = computeOmrSheetScale(containerWidth, SHEET_BASE_WIDTH);
    const activeScale = fitToScreen ? fitScale : 1;
    const isScaledDown = activeScale < 0.99;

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

    const unifiedPreviewQr = useMemo(() => {
        if (!exam?.examCode) return null;
        try {
            const geo = buildStandardSheetGeometry({
                headerHeightMm: 27,
                totalQuestions: totalQ,
                optionsCount: options.length,
            });
            const payload = encodeOmrUnifiedQrPayload({
                examId: exam.id,
                examCode: exam.examCode,
                markingMode: previewCandidate
                    ? "AUTOMATIC"
                    : normalizeMarkingMode(exam.markingMode),
                totalQuestions: totalQ,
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
    }, [previewCandidate, exam.id, exam.examCode, exam.markingMode, totalQ, options.length]);

    const classLabel = `${exam.class?.name || ""}${exam.classArm?.name ? ` ${exam.classArm.name}` : ""}`.trim();
    const examTitleMeta = classLabel ? `${exam.title} (${classLabel})` : exam.title;

    return (
        <div className="space-y-4">
            {/* Toolbar & Candidate Switcher */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1.5">
                        <div className="text-xs font-medium text-slate-600">
                            Ready-to-print A4 answer sheet preview with unified center Master QR, school branding, and plain white answer grid.
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-bold text-slate-600">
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
                                    <QrCode className="h-3 w-3" /> Personalized Sheets (
                                    {candidates.length})
                                </span>
                            )}
                            {fitScale < 0.98 && (
                                <button
                                    type="button"
                                    onClick={() => setFitToScreen((prev) => !prev)}
                                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 hover:bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700"
                                >
                                    {fitToScreen ? (
                                        <ZoomIn className="h-3 w-3" />
                                    ) : (
                                        <ZoomOut className="h-3 w-3" />
                                    )}
                                    {fitToScreen
                                        ? `Zoom 100% (Fit ${Math.round(fitScale * 100)}%)`
                                        : "Fit Screen"}
                                </button>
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
                                        className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 max-w-md w-full min-w-0"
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

            {/* Scaled Responsive Wrapper for True A4 Aspect Ratio on Mobile & Desktop */}
            <div
                ref={viewportRef}
                className={
                    fitToScreen && isScaledDown
                        ? "w-full overflow-hidden pb-2"
                        : "w-full overflow-x-auto pb-2"
                }
            >
                <div
                    className="mx-auto relative"
                    style={{
                        width: isScaledDown
                            ? Math.floor(SHEET_BASE_WIDTH * activeScale)
                            : SHEET_BASE_WIDTH,
                        maxWidth: isScaledDown ? "100%" : undefined,
                        height: isScaledDown ? Math.ceil(sheetHeight * activeScale) : undefined,
                    }}
                >
                    <div
                        ref={sheetRef}
                        className="omr-sheet-paper bg-white p-7 shadow-lg relative flex flex-col text-slate-900"
                        style={{
                            width: SHEET_BASE_WIDTH,
                            minHeight: 1122,
                            transform: isScaledDown ? `scale(${activeScale})` : undefined,
                            transformOrigin: "top left",
                            backgroundColor: "#FFFFFF",
                            color: "#0F172A",
                            border: `1.5px solid ${hexWithAlpha(sheetPrimary, "55")}`,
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

                            {/* Compact School Header + Clean Top-Right Exam Summary Card (NO tiny corner QR) */}
                            <div
                                className="border-b-2 pb-3 pt-2.5 px-4 rounded-t-lg flex items-center justify-between gap-4"
                                style={{
                                    borderColor: sheetPrimary,
                                    backgroundColor: hexWithAlpha(sheetPrimary, "08"),
                                }}
                            >
                                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                    {resolvedLogo ? (
                                        <div
                                            className="h-14 w-14 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden shadow-xs"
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
                                        {(schoolInfo.address ||
                                            schoolInfo.phone ||
                                            schoolInfo.email) && (
                                            <div className="text-[9.5px] text-slate-600 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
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
                                    </div>
                                </div>

                                <div
                                    className="border-2 bg-white overflow-hidden shrink-0 rounded-md w-[178px]"
                                    style={{ borderColor: sheetPrimary, backgroundColor: "#FFFFFF" }}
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
                                                {totalQ}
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
                                {[
                                    { label: "Exam Title", val: examTitleMeta, span: "col-span-3" },
                                    {
                                        label: "Exam Subject",
                                        val: `${exam.subject?.name || "General"}${
                                            exam.subject?.code ? ` (${exam.subject.code})` : ""
                                        }`,
                                        span: "col-span-3",
                                    },
                                    {
                                        label: "Academic Session",
                                        val: exam.sessionName || "Current Session",
                                        span: "col-span-2",
                                    },
                                    {
                                        label: "Term",
                                        val: exam.termName || "First Term",
                                        span: "col-span-2",
                                    },
                                    {
                                        label: "Time Allowed",
                                        val: formatOmrDuration(exam.durationMinutes),
                                        span: "col-span-2",
                                    },
                                ].map((item) => (
                                    <div
                                        key={item.label}
                                        className={`${item.span} px-2.5 py-1.5`}
                                        style={{ borderColor: hexWithAlpha(sheetPrimary, "30") }}
                                    >
                                        <div
                                            className="text-[8px] font-black uppercase tracking-wider"
                                            style={{ color: sheetPrimary }}
                                        >
                                            {item.label}
                                        </div>
                                        <div className="font-extrabold text-slate-900 text-[10.5px] truncate">
                                            {item.val}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* 3-Column Balanced Scan Band: Candidate | UNIFIED CENTER MASTER QR | Shading Guide */}
                            <div className="grid grid-cols-12 gap-3 text-xs items-stretch">
                                {/* Left: Candidate Identification (NO Sign line!) */}
                                <div
                                    className="col-span-4 border overflow-hidden rounded-sm flex flex-col"
                                    style={{ borderColor: sheetPrimary, backgroundColor: "#FFFFFF" }}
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
                                    <div
                                        className="p-2.5 flex-1 flex flex-col justify-between bg-white"
                                        style={{ backgroundColor: "#FFFFFF" }}
                                    >
                                        {isAutomaticMode && previewCandidate ? (
                                            <div className="space-y-2">
                                                <div className="border-b border-dashed border-slate-300 pb-1.5">
                                                    <span className="font-bold uppercase text-[8.5px] text-slate-500 block">
                                                        Candidate Name
                                                    </span>
                                                    <span
                                                        className="font-black text-[11.5px] uppercase block leading-snug"
                                                        style={{ color: "#0F172A" }}
                                                    >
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
                                    style={{ borderColor: sheetPrimary, backgroundColor: "#FFFFFF" }}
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
                                                    unifiedPreviewQr.size * unifiedPreviewQr.size,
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
                                        <QrCode
                                            className="h-24 w-24 my-2"
                                            style={{ color: sheetPrimary }}
                                        />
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

                                    <div
                                        className="bg-white rounded border grid grid-cols-12 overflow-hidden"
                                        style={{
                                            borderColor: hexWithAlpha(sheetPrimary, "35"),
                                            backgroundColor: "#FFFFFF",
                                        }}
                                    >
                                        <div className="col-span-8 p-1.5 pr-1.5 border-r border-slate-200">
                                            <div className="text-[7.5px] font-black uppercase tracking-wider text-rose-700 mb-1 flex items-center gap-1">
                                                <span aria-hidden="true">✕</span> Wrong Shading
                                            </div>
                                            <div className="grid grid-cols-4 gap-1 text-center">
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <path d="M7.5 12.5 L10.8 15.8 L18.5 6.5" fill="none" stroke="#0F172A" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                                                    </svg>
                                                    <div className="text-[7px] font-bold text-slate-600 leading-none">Tick</div>
                                                </div>
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <path d="M8 8 L16 16 M16 8 L8 16" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
                                                    </svg>
                                                    <div className="text-[7px] font-bold text-slate-600 leading-none">Cross</div>
                                                </div>
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <circle cx="12" cy="12" r="3.3" fill="#0F172A" />
                                                    </svg>
                                                    <div className="text-[7px] font-bold text-slate-600 leading-none">Partial</div>
                                                </div>
                                                <div className="space-y-0.5">
                                                    <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto">
                                                        <circle cx="12" cy="12" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.5" />
                                                        <path d="M4.5 9.5 L18 6.5 L6.5 14 L19.5 11.5 L7 18 L18 16.5" fill="none" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                    </svg>
                                                    <div className="text-[7px] font-bold text-slate-600 leading-none">Messy</div>
                                                </div>
                                            </div>
                                        </div>
                                        <div
                                            className="col-span-4 p-1.5 flex flex-col items-center justify-between text-center"
                                            style={{ backgroundColor: "#ECFDF5" }}
                                        >
                                            <div className="text-[7.5px] font-black uppercase tracking-wider text-emerald-700 flex items-center gap-0.5">
                                                <span aria-hidden="true">✓</span> Correct
                                            </div>
                                            <svg viewBox="0 0 24 24" className="h-5 w-5 mx-auto">
                                                <circle cx="12" cy="12" r="8" fill="#0F172A" stroke="#0F172A" strokeWidth="1.5" />
                                            </svg>
                                            <div className="text-[7px] font-black text-emerald-800 leading-none">
                                                Solid Fill
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Answer Bubbles Grid (Pure White Background — no stripes!) */}
                            <div className="flex-1 flex flex-col gap-2.5">
                                <div
                                    className="px-3.5 py-1.5 rounded-t-sm flex items-center justify-between text-[10px] font-black uppercase tracking-wider shrink-0"
                                    style={{
                                        backgroundColor: sheetPrimary,
                                        color: sheetPrimaryFg,
                                        borderBottom: `3px solid ${sheetSecondary}`,
                                    }}
                                >
                                    <span>OMR Answer Response Grid ({totalQ} Questions)</span>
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
                                            className={`flex items-center justify-between border-b ${htmlGrid.cellPaddingClass}`}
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
                                                        className={`rounded-full border border-slate-900 text-slate-900 flex items-center justify-center font-bold shrink-0 ${htmlGrid.bubbleClass}`}
                                                        style={{
                                                            backgroundColor: "#FFFFFF",
                                                            color: "#0F172A",
                                                        }}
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
                                    {isAutomaticMode && previewCandidate
                                        ? `${previewCandidate.admissionNumber}  |  ${previewCandidate.barcode}  |  Page 1/1`
                                        : `PAPER ID: ${exam.examCode}  |  Page 1 of 1`}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
