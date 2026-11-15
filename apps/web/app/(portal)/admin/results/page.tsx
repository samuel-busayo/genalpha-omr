"use client";

import { useEffect, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import {
    FileCheck2,
    AlertTriangle,
    CheckCircle2,
    Download,
    Edit3,
    Loader2,
    Search,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    getOmrResultsOverview,
    overrideOmrResultItem,
    resolveOmrConflict,
} from "@/app/actions/omr";

export default function AdminOmrResultsPage() {
    const searchParams = useSearchParams();
    const initialExamId = searchParams?.get("examId") || "";

    const [loading, setLoading] = useState(true);
    const [isPending, startTransition] = useTransition();
    const [selectedExamId, setSelectedExamId] = useState(initialExamId);
    const [search, setSearch] = useState("");
    const [onlyFlagged, setOnlyFlagged] = useState(false);

    const [resultItems, setResultItems] = useState<any[]>([]);
    const [conflicts, setConflicts] = useState<any[]>([]);
    const [exams, setExams] = useState<any[]>([]);

    const [editingItem, setEditingItem] = useState<any | null>(null);
    const [editAnswers, setEditAnswers] = useState<Record<string, string[]>>({});

    const loadData = async (examFilter?: string) => {
        setLoading(true);
        const res = await getOmrResultsOverview(examFilter || undefined);
        if (res.success) {
            setResultItems(res.resultItems || []);
            setConflicts(res.conflicts || []);
            setExams(res.exams || []);
        }
        setLoading(false);
    };

    useEffect(() => {
        loadData(selectedExamId);
    }, [selectedExamId]);

    const openConflicts = conflicts.filter((c) => c.status === "OPEN");

    const filteredItems = resultItems.filter((item) => {
        if (onlyFlagged && !item.flaggedForReview) return false;
        const q = search.toLowerCase();
        if (!q) return true;
        const studentName = item.student
            ? String(item.student.fullName || "").toLowerCase()
            : "";
        return (
            item.studentIdentifier.toLowerCase().includes(q) ||
            studentName.includes(q) ||
            (item.exam?.title || "").toLowerCase().includes(q) ||
            (item.exam?.examCode || "").toLowerCase().includes(q)
        );
    });

    const handleResolveConflict = (
        conflictId: string,
        resolution: "ACCEPT_EXISTING" | "ACCEPT_INCOMING"
    ) => {
        startTransition(async () => {
            const res = await resolveOmrConflict(conflictId, resolution);
            if (res.success) {
                await loadData(selectedExamId);
            }
        });
    };

    const handleSaveOverride = () => {
        if (!editingItem) return;
        startTransition(async () => {
            const res = await overrideOmrResultItem(editingItem.id, editAnswers);
            if (res.success) {
                setEditingItem(null);
                await loadData(selectedExamId);
            }
        });
    };

    const exportCsv = () => {
        const headers = [
            "Exam Code",
            "Exam Title",
            "Candidate Admission No",
            "Candidate Name",
            "Raw Score",
            "Total Marks",
            "Percentage (%)",
            "Correct",
            "Wrong",
            "Blank",
            "Invalid",
            "Flagged",
        ];
        const rows = filteredItems.map((ri) => [
            ri.exam?.examCode || "",
            `"${(ri.exam?.title || "").replace(/"/g, '""')}"`,
            ri.studentIdentifier,
            `"${ri.student?.fullName || ri.studentIdentifier}"`,
            ri.rawScore,
            ri.totalMarks,
            ri.percentage,
            ri.correctCount,
            ri.wrongCount,
            ri.blankCount,
            ri.invalidCount,
            ri.flaggedForReview ? "YES" : "NO",
        ]);
        const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `genalpha-omr-results-${Date.now()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-6 pb-12">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
                        <FileCheck2 className="h-3 w-3" /> OMR Grading & Reconciliation
                    </div>
                    <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                        OMR Results & Conflict Resolution Queue
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        Inspect scanned bubble sheets synced from the OMR Examiner App, override flagged multi-bubble items, and resolve duplicate scan conflicts.
                    </p>
                </div>
                <Button
                    variant="outline"
                    onClick={exportCsv}
                    disabled={filteredItems.length === 0}
                    className="rounded-xl font-bold text-xs h-10 px-4 shrink-0"
                >
                    <Download className="h-4 w-4 mr-1.5" /> Export Results CSV
                </Button>
            </div>

            {/* Open Conflicts Banner */}
            {openConflicts.length > 0 && (
                <Card className="rounded-3xl border-amber-300 bg-amber-50/40 overflow-hidden shadow-xs">
                    <CardHeader className="border-b border-amber-200/70 bg-amber-100/60 px-6 py-4">
                        <CardTitle className="text-base font-black text-amber-950 flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-amber-700" />
                            Open Duplicate Scan Conflicts ({openConflicts.length})
                        </CardTitle>
                        <CardDescription className="text-xs text-amber-800">
                            These candidates were scanned more than once with differing bubble responses. Choose which scan record to keep.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 space-y-3">
                        {openConflicts.map((c) => (
                            <div
                                key={c.id}
                                className="p-4 rounded-2xl bg-white border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                            >
                                <div className="space-y-1">
                                    <div className="font-black text-slate-900 text-sm">
                                        Candidate ID: {c.studentIdentifier}
                                    </div>
                                    <div className="text-slate-600">
                                        Existing Score:{" "}
                                        <strong>
                                            {c.existingPayload?.rawScore} ({c.existingPayload?.percentage}%)
                                        </strong>{" "}
                                        vs Incoming Scan Score:{" "}
                                        <strong className="text-indigo-700">
                                            {c.incomingPayload?.rawScore} ({c.incomingPayload?.percentage}%)
                                        </strong>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={isPending}
                                        onClick={() => handleResolveConflict(c.id, "ACCEPT_EXISTING")}
                                        className="rounded-xl text-xs font-bold h-8"
                                    >
                                        Keep Existing
                                    </Button>
                                    <Button
                                        size="sm"
                                        disabled={isPending}
                                        onClick={() => handleResolveConflict(c.id, "ACCEPT_INCOMING")}
                                        className="rounded-xl text-xs font-bold h-8 bg-amber-600 hover:bg-amber-700 text-white"
                                    >
                                        Accept Incoming Scan
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            )}

            {/* Filters */}
            <div className="grid sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-5 relative">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                    <Input
                        placeholder="Search by candidate admission number or name..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-10 bg-white rounded-xl"
                    />
                </div>
                <div className="sm:col-span-4">
                    <select
                        value={selectedExamId}
                        onChange={(e) => setSelectedExamId(e.target.value)}
                        className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
                    >
                        <option value="">All OMR Examinations</option>
                        {exams.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                                {ex.title} ({ex.examCode})
                            </option>
                        ))}
                    </select>
                </div>
                <div className="sm:col-span-3 flex items-center justify-end">
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer bg-white px-3.5 py-2.5 rounded-xl border border-slate-200">
                        <input
                            type="checkbox"
                            checked={onlyFlagged}
                            onChange={(e) => setOnlyFlagged(e.target.checked)}
                            className="rounded text-primary"
                        />
                        Flagged Sheets Only
                    </label>
                </div>
            </div>

            {/* Results Table */}
            <Card className="rounded-3xl border-slate-200 bg-white overflow-hidden shadow-xs">
                <CardContent className="p-0">
                    {loading ? (
                        <div className="p-12 flex items-center justify-center text-slate-500 text-sm font-semibold">
                            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading graded OMR sheets...
                        </div>
                    ) : filteredItems.length === 0 ? (
                        <div className="p-12 text-center space-y-2">
                            <FileCheck2 className="h-10 w-10 text-slate-400 mx-auto" />
                            <h3 className="text-sm font-bold text-slate-800">No Graded OMR Sheets Found</h3>
                            <p className="text-xs text-slate-500">
                                Sheets scanned via the GenAlpha OMR Examiner App or Web Simulator will appear here automatically.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-100 text-[11px] font-black uppercase tracking-wider text-slate-500 bg-slate-50/50">
                                        <th className="py-3.5 px-5">Candidate</th>
                                        <th className="py-3.5 px-4">OMR Examination</th>
                                        <th className="py-3.5 px-4">Score</th>
                                        <th className="py-3.5 px-4">Breakdown (C / W / B / Inv)</th>
                                        <th className="py-3.5 px-4">Status</th>
                                        <th className="py-3.5 px-5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                    {filteredItems.map((item) => {
                                        const passed =
                                            item.percentage >= (item.exam?.passingScore || 50);
                                        return (
                                            <tr key={item.id} className="hover:bg-slate-50/70">
                                                <td className="py-4 px-5">
                                                    <div className="font-mono font-black text-slate-900">
                                                        {item.studentIdentifier}
                                                    </div>
                                                    {item.student && (
                                                        <div className="text-slate-500">
                                                            {item.student.fullName}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-4 px-4">
                                                    <div className="font-bold text-slate-900">
                                                        {item.exam?.title}
                                                    </div>
                                                    <div className="text-[11px] font-mono text-slate-500">
                                                        {item.exam?.examCode} • {item.exam?.class?.name}
                                                    </div>
                                                </td>
                                                <td className="py-4 px-4">
                                                    <div className="font-black text-sm text-slate-900">
                                                        {item.rawScore} / {item.totalMarks}{" "}
                                                        <span
                                                            className={`ml-1 text-xs font-bold ${
                                                                passed ? "text-emerald-600" : "text-rose-600"
                                                            }`}
                                                        >
                                                            ({item.percentage}%)
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="py-4 px-4 font-mono text-[11px]">
                                                    <span className="text-emerald-700 font-bold">
                                                        {item.correctCount}C
                                                    </span>{" "}
                                                    /{" "}
                                                    <span className="text-rose-600 font-bold">
                                                        {item.wrongCount}W
                                                    </span>{" "}
                                                    /{" "}
                                                    <span className="text-slate-500">
                                                        {item.blankCount}B
                                                    </span>{" "}
                                                    /{" "}
                                                    <span className="text-amber-700 font-bold">
                                                        {item.invalidCount}Inv
                                                    </span>
                                                </td>
                                                <td className="py-4 px-4">
                                                    {item.flaggedForReview ? (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-800">
                                                            <AlertTriangle className="h-3 w-3" /> Flagged
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800">
                                                            <CheckCircle2 className="h-3 w-3" /> Verified
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-4 px-5 text-right">
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => {
                                                            setEditingItem(item);
                                                            setEditAnswers(item.answers || {});
                                                        }}
                                                        className="h-8 rounded-lg text-xs font-bold"
                                                    >
                                                        <Edit3 className="h-3.5 w-3.5 mr-1" /> Inspect / Override
                                                    </Button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Manual Override Modal */}
            {editingItem && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
                    <div className="w-full max-w-3xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-8">
                        <div className="p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                            <div>
                                <h2 className="text-base font-black text-slate-900">
                                    Inspect & Override Scanned Sheet — {editingItem.studentIdentifier}
                                </h2>
                                <p className="text-xs text-slate-500">
                                    {editingItem.exam?.title} ({editingItem.exam?.examCode})
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingItem(null)}
                                className="text-slate-400 hover:text-slate-700 font-bold"
                            >
                                ✕
                            </button>
                        </div>
                        <div className="p-6 max-h-[65vh] overflow-y-auto">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                {Array.from(
                                    { length: editingItem.exam?.totalQuestions || 50 },
                                    (_, i) => i + 1
                                ).map((qNum) => {
                                    const opts =
                                        editingItem.exam?.optionsCount === 5
                                            ? ["A", "B", "C", "D", "E"]
                                            : ["A", "B", "C", "D"];
                                    const current = editAnswers[String(qNum)] || [];
                                    return (
                                        <div
                                            key={qNum}
                                            className="flex items-center justify-between p-2 rounded-xl border border-slate-200 bg-slate-50"
                                        >
                                            <span className="text-xs font-bold w-6">{qNum}.</span>
                                            <div className="flex items-center gap-1">
                                                {opts.map((opt) => {
                                                    const active = current.includes(opt);
                                                    return (
                                                        <button
                                                            key={opt}
                                                            type="button"
                                                            onClick={() =>
                                                                setEditAnswers((prev) => ({
                                                                    ...prev,
                                                                    [String(qNum)]: [opt],
                                                                }))
                                                            }
                                                            className={`h-6 w-6 rounded-full text-[10px] font-black border ${
                                                                active
                                                                    ? "bg-slate-900 text-white border-slate-900"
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
                        </div>
                        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
                            <Button
                                variant="outline"
                                onClick={() => setEditingItem(null)}
                                className="rounded-xl text-xs font-bold"
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={handleSaveOverride}
                                disabled={isPending}
                                className="rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                                {isPending ? "Recalculating..." : "Save Override & Recalculate Score"}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

