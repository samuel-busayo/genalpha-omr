"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import {
    FileCheck2,
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Download,
    Eye,
    Loader2,
    Search,
    XCircle,
    Check,
    X as XIcon,
    Minus,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    getOmrResultsOverview,
    rejectOmrResultItem,
    verifyOmrResultItem,
    resolveOmrConflict,
} from "@/app/actions/omr";

interface ResultQuestionRow {
    qNum: number;
    selectedOptions: string[];
    keyOptions: string[];
    outcome: "correct" | "wrong" | "blank" | "invalid";
}

interface ExamResultGroup {
    examId: string;
    title: string;
    examCode: string;
    subjectName: string;
    className: string;
    passingScore: number;
    items: any[];
    passedCount: number;
    avgPercentage: number;
    flaggedCount: number;
    rejectedCount: number;
}

function buildAdminResultBreakdown(item: any): ResultQuestionRow[] {
    const exam = item?.exam || {};
    const totalQuestions = Math.max(1, Number(exam.totalQuestions) || 50);
    const answerKey = (exam.answerKey || {}) as Record<string, string[]>;
    const answers = (item?.answers || {}) as Record<string, string[]>;
    const isMultiSelectExam =
        String(exam.scoringType || "").toUpperCase() === "MULTI_SELECT";
    const multiRule = String(exam.multipleBubbleRule || "INVALIDATE").toUpperCase();

    const rows: ResultQuestionRow[] = [];
    for (let q = 1; q <= totalQuestions; q++) {
        const key = String(q);
        const keyOptions = Array.from(
            new Set(
                (answerKey[key] || [])
                    .map((s) => String(s).trim().toUpperCase())
                    .filter(Boolean)
            )
        ).sort();
        const rawActual = (answers[key] || [])
            .map((s) => String(s).trim().toUpperCase())
            .filter(Boolean);
        const selectedOptions = Array.from(new Set(rawActual)).sort();

        let outcome: ResultQuestionRow["outcome"];
        if (selectedOptions.length === 0) {
            outcome = "blank";
        } else if (!isMultiSelectExam && selectedOptions.length > 1) {
            if (multiRule === "FIRST" && rawActual[0]) {
                outcome =
                    keyOptions.length === 1 && keyOptions[0] === rawActual[0]
                        ? "correct"
                        : "wrong";
            } else if (multiRule === "ZERO") {
                outcome = "wrong";
            } else {
                outcome = "invalid";
            }
        } else {
            const isExactMatch =
                keyOptions.length > 0 &&
                selectedOptions.length === keyOptions.length &&
                selectedOptions.every((val, idx) => val === keyOptions[idx]);
            outcome = isExactMatch ? "correct" : "wrong";
        }

        rows.push({ qNum: q, selectedOptions, keyOptions, outcome });
    }
    return rows;
}

const REJECTION_QUICK_REASONS = [
    "Some shaded answers were unclear or smudged — please scan this sheet again.",
    "Wrong student selected — please check the Admission Number and scan again.",
    "Photo was dark or cut off — please scan again in good lighting.",
];

export default function AdminOmrResultsPage() {
    const searchParams = useSearchParams();
    const initialExamId = searchParams?.get("examId") || "";

    const [loading, setLoading] = useState(true);
    const [isPending, startTransition] = useTransition();
    const [selectedExamId, setSelectedExamId] = useState(initialExamId);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<"ALL" | "FLAGGED" | "REJECTED">("ALL");

    const [resultItems, setResultItems] = useState<any[]>([]);
    const [conflicts, setConflicts] = useState<any[]>([]);
    const [exams, setExams] = useState<any[]>([]);
    const [collapsedExams, setCollapsedExams] = useState<Record<string, boolean>>({});

    const [inspectingItem, setInspectingItem] = useState<any | null>(null);
    const [analysisFilter, setAnalysisFilter] = useState<"all" | "wrong" | "correct" | "blank">("all");
    const [rejectionReason, setRejectionReason] = useState("");
    const [actionError, setActionError] = useState<string | null>(null);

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

    const filteredItems = useMemo(() => {
        const q = search.trim().toLowerCase();
        return resultItems.filter((item) => {
            if (statusFilter === "FLAGGED" && !item.flaggedForReview) return false;
            if (statusFilter === "REJECTED" && item.status !== "REJECTED") return false;
            if (!q) return true;
            const studentName = item.student
                ? String(item.student.fullName || "").toLowerCase()
                : "";
            return (
                String(item.studentIdentifier || "").toLowerCase().includes(q) ||
                studentName.includes(q) ||
                (item.exam?.title || "").toLowerCase().includes(q) ||
                (item.exam?.examCode || "").toLowerCase().includes(q)
            );
        });
    }, [resultItems, statusFilter, search]);

    // Group filtered student results into separate per-exam cards
    const examGroups = useMemo<ExamResultGroup[]>(() => {
        const groupedMap = new Map<string, any[]>();
        for (const item of filteredItems) {
            const key = item.exam?.id || item.examId || "unknown-exam";
            const list = groupedMap.get(key) || [];
            list.push(item);
            groupedMap.set(key, list);
        }

        const groups: ExamResultGroup[] = [];
        for (const [key, items] of groupedMap.entries()) {
            const firstExam = items[0]?.exam || exams.find((e) => e.id === key) || {};
            const passingScore = Number(firstExam.passingScore) || 50;
            let passedCount = 0;
            let pctSum = 0;
            let flaggedCount = 0;
            let rejectedCount = 0;

            for (const ri of items) {
                const pct = Number(ri.percentage) || 0;
                pctSum += pct;
                if (pct >= passingScore) passedCount += 1;
                if (ri.status === "REJECTED") rejectedCount += 1;
                else if (ri.flaggedForReview) flaggedCount += 1;
            }

            groups.push({
                examId: key,
                title: firstExam.title || "OMR Examination",
                examCode: firstExam.examCode || "",
                subjectName: firstExam.subject?.name || "",
                className: firstExam.class?.name || "",
                passingScore,
                items,
                passedCount,
                avgPercentage: items.length > 0 ? Math.round(pctSum / items.length) : 0,
                flaggedCount,
                rejectedCount,
            });
        }

        return groups;
    }, [filteredItems, exams]);

    const toggleExamCard = (id: string) => {
        setCollapsedExams((prev) => ({ ...prev, [id]: !prev[id] }));
    };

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

    const handleRejectForRegrade = () => {
        if (!inspectingItem) return;
        setActionError(null);
        const clean = rejectionReason.trim();
        if (!clean) {
            setActionError("Please enter a short reason so the examiner knows why to scan this sheet again.");
            return;
        }
        startTransition(async () => {
            const res = await rejectOmrResultItem(inspectingItem.id, clean);
            if (res.success) {
                setInspectingItem(null);
                setRejectionReason("");
                await loadData(selectedExamId);
            } else {
                setActionError(res.error || "Could not send sheet back for re-scan.");
            }
        });
    };

    const handleVerifyResult = () => {
        if (!inspectingItem) return;
        setActionError(null);
        startTransition(async () => {
            const res = await verifyOmrResultItem(inspectingItem.id);
            if (res.success) {
                setInspectingItem(null);
                setRejectionReason("");
                await loadData(selectedExamId);
            } else {
                setActionError(res.error || "Could not approve result.");
            }
        });
    };

    const exportCsv = (itemsToExport: any[], fileTag = "all-exams") => {
        const headers = [
            "Exam Code",
            "Exam Title",
            "Admission Number",
            "Student Name",
            "Score",
            "Total Marks",
            "Percentage (%)",
            "Correct",
            "Wrong",
            "Blank",
            "Double Shaded",
            "Needs Check",
        ];
        const rows = itemsToExport.map((ri) => [
            ri.exam?.examCode || "",
            `"${(ri.exam?.title || "").replace(/"/g, '""')}"`,
            ri.studentIdentifier,
            `"${(ri.student?.fullName || ri.studentIdentifier || "").replace(/"/g, '""')}"`,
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
        const safeTag = fileTag.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();
        a.download = `genalpha-omr-results-${safeTag}-${Date.now()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-6 pb-12">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200">
                        <FileCheck2 className="h-3 w-3" /> Scores &amp; Sheet Review
                    </div>
                    <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                        Exam Results &amp; Review
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        View student scores grouped by exam, check flagged answer sheets, and ask examiners to scan unclear sheets again if needed.
                    </p>
                </div>
                <Button
                    variant="outline"
                    onClick={() => exportCsv(filteredItems, selectedExamId || "all-exams")}
                    disabled={filteredItems.length === 0}
                    className="rounded-xl font-bold text-xs h-10 px-4 shrink-0"
                >
                    <Download className="h-4 w-4 mr-1.5" /> Download All CSV
                </Button>
            </div>

            {/* Open Conflicts Banner */}
            {openConflicts.length > 0 && (
                <Card className="rounded-3xl border-amber-300 bg-amber-50/40 overflow-hidden shadow-xs">
                    <CardHeader className="border-b border-amber-200/70 bg-amber-100/60 px-6 py-4">
                        <CardTitle className="text-base font-black text-amber-950 flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-amber-700" />
                            Duplicate Scans — Choose Which Score to Keep ({openConflicts.length})
                        </CardTitle>
                        <CardDescription className="text-xs text-amber-800">
                            These students&apos; sheets were scanned more than once with different answers. Choose which score to keep.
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
                                        Student ID: {c.studentIdentifier}
                                    </div>
                                    <div className="text-slate-600">
                                        Saved Score:{" "}
                                        <strong>
                                            {c.existingPayload?.rawScore ?? "—"} ({c.existingPayload?.percentage ?? "—"}%)
                                        </strong>{" "}
                                        vs New Scan Score:{" "}
                                        <strong className="text-indigo-700">
                                            {c.incomingPayload?.rawScore ?? "—"} ({c.incomingPayload?.percentage ?? "—"}%)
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
                                        Keep Saved Score
                                    </Button>
                                    <Button
                                        size="sm"
                                        disabled={isPending}
                                        onClick={() => handleResolveConflict(c.id, "ACCEPT_INCOMING")}
                                        className="rounded-xl text-xs font-bold h-8 bg-amber-600 hover:bg-amber-700 text-white"
                                    >
                                        Use New Score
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
                        placeholder="Search by student name, admission number, or exam..."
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
                        <option value="">All Exams ({exams.length})</option>
                        {exams.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                                {ex.title} ({ex.examCode})
                            </option>
                        ))}
                    </select>
                </div>
                <div className="sm:col-span-3 flex items-center justify-end">
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as any)}
                        aria-label="Filter sheet status"
                        className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
                    >
                        <option value="ALL">All Results</option>
                        <option value="FLAGGED">Needs Check (Flagged)</option>
                        <option value="REJECTED">Sent Back for Re-scan</option>
                    </select>
                </div>
            </div>

            {/* Grouped Results by Separate Exam Cards */}
            {loading ? (
                <Card className="rounded-3xl border-slate-200 bg-white shadow-xs">
                    <CardContent className="p-12 flex items-center justify-center text-slate-500 text-sm font-semibold">
                        <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading marked sheets...
                    </CardContent>
                </Card>
            ) : examGroups.length === 0 ? (
                <Card className="rounded-3xl border-slate-200 bg-white shadow-xs">
                    <CardContent className="p-12 text-center space-y-2">
                        <FileCheck2 className="h-10 w-10 text-slate-400 mx-auto" />
                        <h3 className="text-sm font-bold text-slate-800">No Marked Sheets Found</h3>
                        <p className="text-xs text-slate-500">
                            Student scores uploaded from the GenAlpha OMR mobile app will appear here grouped under each exam.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-5">
                    {examGroups.map((group) => {
                        const isCollapsed = Boolean(collapsedExams[group.examId]);
                        return (
                            <Card
                                key={group.examId}
                                className="rounded-3xl border-slate-200 bg-white overflow-hidden shadow-xs"
                            >
                                <CardHeader className="border-b border-slate-100 bg-slate-50/70 px-5 sm:px-6 py-4">
                                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                        <div className="space-y-1.5 min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                {group.examCode && (
                                                    <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                        {group.examCode}
                                                    </span>
                                                )}
                                                {(group.subjectName || group.className) && (
                                                    <span className="text-[11px] font-bold text-slate-600">
                                                        {[group.subjectName, group.className].filter(Boolean).join(" • ")}
                                                    </span>
                                                )}
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-200/80 text-slate-800">
                                                    {group.items.length} Student{group.items.length === 1 ? "" : "s"}
                                                </span>
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800">
                                                    Avg: {group.avgPercentage}% • Passed: {group.passedCount}/{group.items.length}
                                                </span>
                                                {group.flaggedCount > 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800">
                                                        {group.flaggedCount} Need Check
                                                    </span>
                                                )}
                                                {group.rejectedCount > 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                                                        {group.rejectedCount} Re-scan Requested
                                                    </span>
                                                )}
                                            </div>
                                            <CardTitle className="text-base sm:text-lg font-black text-slate-900 truncate">
                                                {group.title}
                                            </CardTitle>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => exportCsv(group.items, group.examCode || group.title)}
                                                className="rounded-xl text-xs font-bold h-8 px-3"
                                            >
                                                <Download className="h-3.5 w-3.5 mr-1.5" /> Exam CSV
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => toggleExamCard(group.examId)}
                                                className="rounded-xl text-xs font-bold h-8 px-3"
                                            >
                                                {isCollapsed ? (
                                                    <>
                                                        <ChevronDown className="h-3.5 w-3.5 mr-1" /> Show ({group.items.length})
                                                    </>
                                                ) : (
                                                    <>
                                                        <ChevronUp className="h-3.5 w-3.5 mr-1" /> Hide
                                                    </>
                                                )}
                                            </Button>
                                        </div>
                                    </div>
                                </CardHeader>

                                {!isCollapsed && (
                                    <CardContent className="p-0">
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left border-collapse">
                                                <thead>
                                                    <tr className="border-b border-slate-100 text-[11px] font-black uppercase tracking-wider text-slate-500 bg-slate-50/40">
                                                        <th className="py-3 px-5">Student</th>
                                                        <th className="py-3 px-4">Score</th>
                                                        <th className="py-3 px-4">Answers</th>
                                                        <th className="py-3 px-4">Status</th>
                                                        <th className="py-3 px-5 text-right">Action</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 text-xs">
                                                    {group.items.map((item) => {
                                                        const passed =
                                                            item.percentage >= group.passingScore;
                                                        return (
                                                            <tr key={item.id} className="hover:bg-slate-50/70">
                                                                <td className="py-3.5 px-5">
                                                                    <div className="font-bold text-slate-900">
                                                                        {item.student?.fullName || item.studentIdentifier}
                                                                    </div>
                                                                    {item.student?.fullName && (
                                                                        <div className="font-mono text-[11px] text-slate-500">
                                                                            {item.studentIdentifier}
                                                                        </div>
                                                                    )}
                                                                </td>
                                                                <td className="py-3.5 px-4">
                                                                    <div className="font-black text-sm text-slate-900">
                                                                        {item.rawScore} / {item.totalMarks}{" "}
                                                                        <span
                                                                            className={`ml-1 text-xs font-bold ${passed ? "text-emerald-600" : "text-rose-600"
                                                                                }`}
                                                                        >
                                                                            ({item.percentage}%)
                                                                        </span>
                                                                    </div>
                                                                </td>
                                                                <td className="py-3.5 px-4 text-[11px] whitespace-nowrap">
                                                                    <span className="text-emerald-700 font-bold">
                                                                        {item.correctCount} Right
                                                                    </span>{" "}
                                                                    •{" "}
                                                                    <span className="text-rose-600 font-bold">
                                                                        {item.wrongCount} Wrong
                                                                    </span>{" "}
                                                                    •{" "}
                                                                    <span className="text-slate-500">
                                                                        {item.blankCount} Blank
                                                                    </span>
                                                                    {item.invalidCount > 0 && (
                                                                        <>
                                                                            {" "}
                                                                            •{" "}
                                                                            <span className="text-amber-700 font-bold">
                                                                                {item.invalidCount} Double
                                                                            </span>
                                                                        </>
                                                                    )}
                                                                </td>
                                                                <td className="py-3.5 px-4">
                                                                    {item.status === "REJECTED" ? (
                                                                        <div className="space-y-1">
                                                                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-800">
                                                                                <XCircle className="h-3 w-3" /> Sent for Re-scan
                                                                            </span>
                                                                            {item.rejectionReason && (
                                                                                <div className="text-[10px] text-rose-700 font-semibold max-w-[190px] truncate">
                                                                                    {item.rejectionReason}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    ) : item.flaggedForReview ? (
                                                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-800">
                                                                            <AlertTriangle className="h-3 w-3" /> Needs Check
                                                                        </span>
                                                                    ) : (
                                                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800">
                                                                            <CheckCircle2 className="h-3 w-3" /> Approved
                                                                        </span>
                                                                    )}
                                                                </td>
                                                                <td className="py-3.5 px-5 text-right">
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        onClick={() => {
                                                                            setInspectingItem(item);
                                                                            setAnalysisFilter("all");
                                                                            setRejectionReason(item.rejectionReason || "");
                                                                            setActionError(null);
                                                                        }}
                                                                        className="h-8 rounded-lg text-xs font-bold"
                                                                    >
                                                                        <Eye className="h-3.5 w-3.5 mr-1" /> View Answers
                                                                    </Button>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    </CardContent>
                                )}
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* Student Answer Breakdown & Re-scan Modal */}
            {inspectingItem && (() => {
                const breakdown = buildAdminResultBreakdown(inspectingItem);
                const filteredRows = breakdown.filter((r) => {
                    if (analysisFilter === "all") return true;
                    if (analysisFilter === "blank") {
                        return r.outcome === "blank" || r.outcome === "invalid";
                    }
                    return r.outcome === analysisFilter;
                });

                return (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
                        <div className="w-full max-w-4xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-6">
                            <div className="p-5 sm:p-6 border-b border-slate-100 bg-slate-50 flex items-start justify-between gap-3">
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h2 className="text-base font-black text-slate-900">
                                            Student Answer Breakdown — {inspectingItem.student?.fullName || inspectingItem.studentIdentifier}
                                        </h2>
                                        <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 font-mono text-[11px] font-bold">
                                            {inspectingItem.studentIdentifier}
                                        </span>
                                        {inspectingItem.status === "REJECTED" && (
                                            <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black uppercase">
                                                Sent Back for Re-scan
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-500 mt-1">
                                        {inspectingItem.exam?.title} ({inspectingItem.exam?.examCode}) • Score:{" "}
                                        <strong className="text-slate-900">
                                            {inspectingItem.rawScore}/{inspectingItem.totalMarks} ({inspectingItem.percentage}%)
                                        </strong>
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setInspectingItem(null)}
                                    className="text-slate-400 hover:text-slate-700 font-bold"
                                >
                                    ✕
                                </button>
                            </div>

                            <div className="p-5 sm:p-6 space-y-4 max-h-[72vh] overflow-y-auto">
                                {/* Breakdown Summary & Filters */}
                                <div className="grid grid-cols-4 gap-2 text-center">
                                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2">
                                        <div className="text-[10px] font-bold uppercase text-emerald-700">Correct</div>
                                        <div className="text-base font-black text-emerald-900">{inspectingItem.correctCount}</div>
                                    </div>
                                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-2">
                                        <div className="text-[10px] font-bold uppercase text-rose-700">Wrong</div>
                                        <div className="text-base font-black text-rose-900">{inspectingItem.wrongCount}</div>
                                    </div>
                                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-2">
                                        <div className="text-[10px] font-bold uppercase text-amber-700">Blank / Double</div>
                                        <div className="text-base font-black text-amber-900">
                                            {(inspectingItem.blankCount || 0) + (inspectingItem.invalidCount || 0)}
                                        </div>
                                    </div>
                                    <div className="rounded-xl bg-slate-100 border border-slate-200 p-2">
                                        <div className="text-[10px] font-bold uppercase text-slate-600">Grade</div>
                                        <div className="text-base font-black text-slate-900">{inspectingItem.grade || "-"}</div>
                                    </div>
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                    {(
                                        [
                                            { id: "all", label: `All (${breakdown.length})` },
                                            { id: "wrong", label: `Wrong (${inspectingItem.wrongCount})` },
                                            { id: "correct", label: `Correct (${inspectingItem.correctCount})` },
                                            {
                                                id: "blank",
                                                label: `Blank / Double (${(inspectingItem.blankCount || 0) + (inspectingItem.invalidCount || 0)})`,
                                            },
                                        ] as const
                                    ).map((tab) => (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setAnalysisFilter(tab.id)}
                                            className={`px-3 py-1 rounded-lg text-[11px] font-black uppercase ${analysisFilter === tab.id
                                                    ? "bg-slate-900 text-white"
                                                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                                }`}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>

                                {/* Read-Only Per-Question Grid */}
                                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                                    {filteredRows.map((row) => {
                                        const chosen = row.selectedOptions.join(",") || "—";
                                        const keyText = row.keyOptions.join(",") || "?";
                                        const cardTone =
                                            row.outcome === "correct"
                                                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                                                : row.outcome === "wrong"
                                                    ? "bg-rose-50 border-rose-200 text-rose-900"
                                                    : "bg-amber-50/80 border-amber-200 text-amber-950";

                                        return (
                                            <div
                                                key={row.qNum}
                                                className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-1 text-xs font-mono ${cardTone}`}
                                            >
                                                <span className="font-black">Q{row.qNum}</span>
                                                <span className="flex items-center gap-1 font-bold">
                                                    {row.outcome === "correct" ? (
                                                        <>
                                                            <span>{chosen}</span>
                                                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                                                        </>
                                                    ) : row.outcome === "wrong" ? (
                                                        <>
                                                            <span>{chosen}</span>
                                                            <XIcon className="h-3.5 w-3.5 text-rose-600" />
                                                            <span className="text-[10px] text-emerald-800">
                                                                ({keyText})
                                                            </span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Minus className="h-3.5 w-3.5 text-amber-700" />
                                                            <span className="text-[10px] text-slate-700">
                                                                {chosen === "—" ? "" : `${chosen} `}({keyText})
                                                            </span>
                                                        </>
                                                    )}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* Ask Examiner to Scan Sheet Again */}
                                <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 space-y-3">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                        <div>
                                            <h3 className="text-xs font-black uppercase tracking-wider text-rose-900">
                                                Ask Examiner to Scan Sheet Again
                                            </h3>
                                            <p className="text-[11px] text-rose-800">
                                                Scores cannot be edited by hand. Send this sheet back with a short note so the examiner can scan it again in the mobile app.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5">
                                        {REJECTION_QUICK_REASONS.map((preset) => (
                                            <button
                                                key={preset}
                                                type="button"
                                                onClick={() => setRejectionReason(preset)}
                                                className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-[10px] font-bold text-rose-900 text-left"
                                            >
                                                {preset}
                                            </button>
                                        ))}
                                    </div>

                                    <textarea
                                        rows={2}
                                        value={rejectionReason}
                                        onChange={(e) => {
                                            setRejectionReason(e.target.value);
                                            setActionError(null);
                                        }}
                                        placeholder="Write a short reason explaining why the examiner should scan this sheet again..."
                                        className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-slate-800"
                                    />

                                    {actionError && (
                                        <p className="text-xs font-bold text-rose-700">{actionError}</p>
                                    )}
                                </div>
                            </div>

                            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                                <Button
                                    variant="outline"
                                    onClick={() => setInspectingItem(null)}
                                    className="rounded-xl text-xs font-bold"
                                >
                                    Close
                                </Button>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        variant="outline"
                                        onClick={handleVerifyResult}
                                        disabled={isPending}
                                        className="rounded-xl text-xs font-bold border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                                    >
                                        <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                                        Approve Result
                                    </Button>
                                    <Button
                                        onClick={handleRejectForRegrade}
                                        disabled={isPending}
                                        className="rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white"
                                    >
                                        <XCircle className="h-3.5 w-3.5 mr-1.5" />
                                        {isPending ? "Sending..." : "Ask Examiner to Scan Again"}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
}
