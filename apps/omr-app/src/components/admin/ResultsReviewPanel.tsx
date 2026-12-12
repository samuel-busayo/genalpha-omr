import { useMemo, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Download,
    Eye,
    FileCheck2,
    Search,
    X,
    XCircle,
} from "lucide-react";

interface ResultsReviewPanelProps {
    resultsData: any;
    examFilter: string;
    onExamFilterChange: (examId: string) => void;
    savingAction: boolean;
    onExportCsv: (filteredItems: any[]) => void;
    onResultAction: (body: Record<string, any>, successMsg: string) => Promise<void>;
    onRejectRequest: (target: { id: string; studentName: string }) => void;
}

export function ResultsReviewPanel({
    resultsData,
    examFilter,
    onExamFilterChange,
    savingAction,
    onExportCsv,
    onResultAction,
    onRejectRequest,
}: ResultsReviewPanelProps) {
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<"ALL" | "FLAGGED" | "REJECTED" | "VERIFIED">(
        "ALL"
    );
    const [inspectItem, setInspectItem] = useState<any | null>(null);

    const openConflicts = useMemo(
        () => (resultsData?.conflicts || []).filter((c: any) => c.status === "OPEN"),
        [resultsData?.conflicts]
    );

    const filteredItems = useMemo(() => {
        const list: any[] = resultsData?.resultItems || [];
        const q = search.trim().toLowerCase();
        return list.filter((ri) => {
            if (examFilter && ri.examId !== examFilter) return false;
            if (statusFilter === "FLAGGED" && (!ri.flaggedForReview || ri.status === "REJECTED")) {
                return false;
            }
            if (statusFilter === "REJECTED" && ri.status !== "REJECTED") return false;
            if (statusFilter === "VERIFIED" && ri.status !== "VERIFIED") return false;
            if (q) {
                const hay = `${ri.studentName} ${ri.admissionNumber} ${ri.examTitle} ${ri.examCode}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [resultsData?.resultItems, examFilter, statusFilter, search]);

    const groupedByExam = useMemo(() => {
        const groups = new Map<
            string,
            {
                examId: string;
                title: string;
                examCode: string;
                subjectName: string;
                className: string;
                items: any[];
                flaggedCount: number;
                rejectedCount: number;
                avgPct: number;
            }
        >();

        for (const item of filteredItems) {
            const existing = groups.get(item.examId);
            if (!existing) {
                groups.set(item.examId, {
                    examId: item.examId,
                    title: item.examTitle || "OMR Examination",
                    examCode: item.examCode || "OMR",
                    subjectName: item.subjectName || "",
                    className: item.className || "",
                    items: [item],
                    flaggedCount: item.flaggedForReview && item.status !== "REJECTED" ? 1 : 0,
                    rejectedCount: item.status === "REJECTED" ? 1 : 0,
                    avgPct: Number(item.percentage) || 0,
                });
            } else {
                existing.items.push(item);
                if (item.flaggedForReview && item.status !== "REJECTED") existing.flaggedCount += 1;
                if (item.status === "REJECTED") existing.rejectedCount += 1;
            }
        }

        return Array.from(groups.values()).map((g) => {
            const sum = g.items.reduce((acc, it) => acc + (Number(it.percentage) || 0), 0);
            return {
                ...g,
                avgPct: g.items.length > 0 ? Math.round((sum / g.items.length) * 10) / 10 : 0,
            };
        });
    }, [filteredItems]);

    const examsList: any[] = resultsData?.exams || [];

    return (
        <div className="space-y-5">
            {/* Web-Matched Hero Header Card */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
                        <FileCheck2 className="h-3 w-3" /> Scores &amp; Sheet Review
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                        Exam Results &amp; Review
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        View student scores grouped by exam, inspect scanned scripts, and send unclear sheets back for re-scanning.
                    </p>
                </div>

                <button
                    type="button"
                    disabled={filteredItems.length === 0}
                    onClick={() => onExportCsv(filteredItems)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 px-4 h-10 text-xs font-bold text-slate-800 shrink-0 self-start sm:self-center shadow-xs"
                >
                    <Download className="h-4 w-4 text-primary" /> Download All CSV
                </button>
            </div>

            {/* Duplicate Scan Conflicts Card */}
            {openConflicts.length > 0 && (
                <div className="rounded-3xl border border-amber-300 bg-amber-50/50 overflow-hidden shadow-xs">
                    <div className="px-6 py-4 bg-amber-100/70 border-b border-amber-200">
                        <h3 className="text-sm font-black text-amber-950 flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 text-amber-700" />
                            Duplicate Scans — Choose Which Score to Keep ({openConflicts.length})
                        </h3>
                        <p className="text-xs text-amber-800 mt-0.5">
                            Sheets below were scanned twice with differing answers. Select which score remains official.
                        </p>
                    </div>
                    <div className="p-4 space-y-2.5">
                        {openConflicts.map((c: any) => (
                            <div
                                key={c.id}
                                className="p-4 rounded-2xl bg-white border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                            >
                                <div>
                                    <p className="font-black text-slate-900 text-sm">
                                        {c.studentName} ({c.studentIdentifier}) •{" "}
                                        <span className="font-mono text-primary">{c.examCode}</span>
                                    </p>
                                    <p className="text-slate-600 mt-0.5">
                                        Saved Score:{" "}
                                        <strong>
                                            {c.existingPayload?.rawScore ?? "—"} (
                                            {c.existingPayload?.percentage ?? "—"}%)
                                        </strong>{" "}
                                        vs Incoming Scan:{" "}
                                        <strong className="text-indigo-700">
                                            {c.incomingPayload?.rawScore ?? c.conflictingScore ?? "—"} (
                                            {c.incomingPayload?.percentage ?? "—"}%)
                                        </strong>
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        disabled={savingAction}
                                        onClick={() =>
                                            onResultAction(
                                                {
                                                    action: "resolve_conflict",
                                                    conflictId: c.id,
                                                    resolution: "ACCEPT_EXISTING",
                                                },
                                                "Conflict resolved keeping existing score."
                                            )
                                        }
                                        className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800"
                                    >
                                        Keep Saved Score
                                    </button>
                                    <button
                                        type="button"
                                        disabled={savingAction}
                                        onClick={() =>
                                            onResultAction(
                                                {
                                                    action: "resolve_conflict",
                                                    conflictId: c.id,
                                                    resolution: "ACCEPT_INCOMING",
                                                },
                                                "Conflict resolved using incoming scan."
                                            )
                                        }
                                        className="rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 text-xs font-black"
                                    >
                                        Use New Score
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Web-Matched Filter Toolbar */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-5 relative">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        placeholder="Search by student name, admission number, or exam..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                    />
                </div>
                <div className="sm:col-span-4">
                    <select
                        value={examFilter}
                        onChange={(e) => onExamFilterChange(e.target.value)}
                        className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
                    >
                        <option value="">All Exams ({examsList.length})</option>
                        {examsList.map((ex: any) => (
                            <option key={ex.id} value={ex.id}>
                                {ex.title} ({ex.examCode})
                            </option>
                        ))}
                    </select>
                </div>
                <div className="sm:col-span-3">
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as any)}
                        aria-label="Filter sheet status"
                        className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
                    >
                        <option value="ALL">All Results</option>
                        <option value="FLAGGED">Needs Check (Flagged)</option>
                        <option value="REJECTED">Sent Back for Re-scan</option>
                        <option value="VERIFIED">Verified</option>
                    </select>
                </div>
            </div>

            {/* Web-Matched Empty State or Grouped Exam Result Cards */}
            {groupedByExam.length === 0 ? (
                <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-2.5 shadow-xs">
                    <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                        <FileCheck2 className="h-6 w-6" />
                    </div>
                    <h3 className="text-sm font-black text-slate-900">No Marked Sheets Found</h3>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Student scores uploaded from the GenAlpha OMR scanner will appear here grouped under each examination.
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {groupedByExam.map((group) => (
                        <div
                            key={group.examId}
                            className="rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                        >
                            <div className="px-5 py-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-mono text-[10px] font-black px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                            {group.examCode}
                                        </span>
                                        <h3 className="text-sm font-black text-slate-900">
                                            {group.title}
                                        </h3>
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        {group.subjectName} {group.className ? `• ${group.className}` : ""} •{" "}
                                        {group.items.length} sheet(s) • Avg {group.avgPct}%
                                    </p>
                                </div>
                                <div className="flex items-center gap-1.5 text-[10px] font-black">
                                    {group.flaggedCount > 0 && (
                                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                            {group.flaggedCount} Flagged
                                        </span>
                                    )}
                                    {group.rejectedCount > 0 && (
                                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                                            {group.rejectedCount} Rejected
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50/40 border-b border-slate-100 text-[10px] font-black uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="px-5 py-2.5">Candidate</th>
                                            <th className="px-4 py-2.5">Breakdown</th>
                                            <th className="px-4 py-2.5">Score</th>
                                            <th className="px-4 py-2.5">Status</th>
                                            <th className="px-5 py-2.5 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {group.items.map((ri) => (
                                            <tr key={ri.id} className="hover:bg-slate-50/70">
                                                <td className="px-5 py-3">
                                                    <p className="font-extrabold text-slate-900">
                                                        {ri.studentName}
                                                    </p>
                                                    <p className="text-[10px] font-mono text-slate-500">
                                                        {ri.admissionNumber}
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3 text-[11px] font-mono text-slate-600">
                                                    <span className="text-emerald-700 font-bold">
                                                        {ri.correctCount ?? 0}✓
                                                    </span>{" "}
                                                    /{" "}
                                                    <span className="text-rose-600 font-bold">
                                                        {ri.wrongCount ?? 0}✕
                                                    </span>{" "}
                                                    /{" "}
                                                    <span className="text-slate-400">
                                                        {ri.blankCount ?? 0}○
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 font-black text-slate-900">
                                                    {ri.rawScore}/{ri.maxScore} ({ri.percentage}%) •{" "}
                                                    {ri.grade || "-"}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                                            ri.status === "REJECTED"
                                                                ? "bg-rose-100 text-rose-800"
                                                                : ri.status === "VERIFIED"
                                                                  ? "bg-emerald-100 text-emerald-800"
                                                                  : ri.flaggedForReview
                                                                    ? "bg-amber-100 text-amber-800"
                                                                    : "bg-indigo-50 text-indigo-800"
                                                        }`}
                                                    >
                                                        {ri.flaggedForReview && ri.status !== "REJECTED"
                                                            ? "NEEDS CHECK"
                                                            : ri.status}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3 text-right">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setInspectItem(ri)}
                                                            className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-700 inline-flex items-center gap-1"
                                                        >
                                                            <Eye className="h-3 w-3" /> Inspect
                                                        </button>
                                                        {ri.status !== "VERIFIED" && (
                                                            <button
                                                                type="button"
                                                                disabled={savingAction}
                                                                onClick={() =>
                                                                    onResultAction(
                                                                        { action: "verify", itemId: ri.id },
                                                                        `Approved ${ri.studentName}.`
                                                                    )
                                                                }
                                                                className="rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[10px] font-black inline-flex items-center gap-1"
                                                            >
                                                                <CheckCircle2 className="h-3 w-3" /> Approve
                                                            </button>
                                                        )}
                                                        {ri.status !== "REJECTED" && (
                                                            <button
                                                                type="button"
                                                                disabled={savingAction}
                                                                onClick={() =>
                                                                    onRejectRequest({
                                                                        id: ri.id,
                                                                        studentName: ri.studentName,
                                                                    })
                                                                }
                                                                className="rounded-lg bg-rose-50 border border-rose-200 text-rose-700 px-2.5 py-1 text-[10px] font-bold inline-flex items-center gap-1"
                                                            >
                                                                <XCircle className="h-3 w-3" /> Re-scan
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
                    ))}
                </div>
            )}

            {/* Inspect Candidate Script Question-by-Question Modal */}
            {inspectItem && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
                    <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
                        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
                            <div>
                                <p className="text-[10px] font-mono font-black text-primary uppercase">
                                    {inspectItem.examCode} • Script Inspection
                                </p>
                                <h3 className="text-base font-black text-slate-900">
                                    {inspectItem.studentName} ({inspectItem.admissionNumber})
                                </h3>
                                <p className="text-xs font-bold text-slate-600">
                                    Score: {inspectItem.rawScore}/{inspectItem.maxScore} (
                                    {inspectItem.percentage}%) • Grade {inspectItem.grade || "-"}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setInspectItem(null)}
                                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                            {Array.from(
                                { length: Math.max(1, Number(inspectItem.totalQuestions) || 50) },
                                (_, i) => i + 1
                            ).map((qNum) => {
                                const activeAnswerKey =
                                    inspectItem.answerKey ||
                                    resultsData?.answerKeysByExam?.[inspectItem.examId] ||
                                    {};
                                const keyOpts: string[] = activeAnswerKey?.[String(qNum)] || [];
                                const stuOpts: string[] = inspectItem.answers?.[String(qNum)] || [];
                                const isBlank = stuOpts.length === 0;
                                const isCorrect =
                                    keyOpts.length > 0 &&
                                    stuOpts.length === keyOpts.length &&
                                    stuOpts.every((x) => keyOpts.includes(x));
                                return (
                                    <div
                                        key={qNum}
                                        className={`rounded-xl border px-2.5 py-2 text-[11px] flex items-center justify-between ${
                                            isBlank
                                                ? "border-slate-200 bg-slate-50 text-slate-500"
                                                : isCorrect
                                                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                                  : "border-rose-200 bg-rose-50 text-rose-800"
                                        }`}
                                    >
                                        <span className="font-mono font-bold">Q{qNum}</span>
                                        <span className="font-black">
                                            {isBlank ? "—" : stuOpts.join(",")}
                                            {!isCorrect && keyOpts.length > 0 && (
                                                <span className="text-[9px] ml-1 opacity-75">
                                                    ({keyOpts.join(",")})
                                                </span>
                                            )}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                            {inspectItem.status !== "REJECTED" && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const t = {
                                            id: inspectItem.id,
                                            studentName: inspectItem.studentName,
                                        };
                                        setInspectItem(null);
                                        onRejectRequest(t);
                                    }}
                                    className="rounded-xl border border-rose-200 bg-rose-50 text-rose-700 px-3.5 py-2 text-xs font-bold"
                                >
                                    Send Back for Re-scan
                                </button>
                            )}
                            {inspectItem.status !== "VERIFIED" && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const id = inspectItem.id;
                                        const name = inspectItem.studentName;
                                        setInspectItem(null);
                                        onResultAction(
                                            { action: "verify", itemId: id },
                                            `Approved ${name}.`
                                        );
                                    }}
                                    className="rounded-xl bg-emerald-600 text-white px-4 py-2 text-xs font-black"
                                >
                                    Approve Result
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

