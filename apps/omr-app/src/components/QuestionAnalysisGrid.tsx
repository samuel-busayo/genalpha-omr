import { useMemo, useState } from "react";
import { Check, Minus, X } from "lucide-react";
import { buildQuestionCrossCheck, type OmrExamPackage } from "../lib/omr/ScoringEngine";

interface QuestionAnalysisGridProps {
    answers: Record<string, string[]>;
    exam: Pick<
        OmrExamPackage,
        "totalQuestions" | "answerKey" | "scoringType" | "multipleBubbleRule"
    >;
    correctCount: number;
    wrongCount: number;
    blankCount: number;
    invalidCount: number;
}

type AnalysisFilter = "all" | "wrong" | "correct" | "blank";

export function QuestionAnalysisGrid({
    answers,
    exam,
    correctCount,
    wrongCount,
    blankCount,
    invalidCount,
}: QuestionAnalysisGridProps) {
    const [filter, setFilter] = useState<AnalysisFilter>("all");

    const items = useMemo(
        () => buildQuestionCrossCheck(answers, exam),
        [answers, exam]
    );

    const visibleItems = useMemo(() => {
        if (filter === "all") return items;
        if (filter === "wrong") return items.filter((r) => r.outcome === "wrong");
        if (filter === "correct") return items.filter((r) => r.outcome === "correct");
        return items.filter((r) => r.outcome === "blank" || r.outcome === "invalid");
    }, [filter, items]);

    const otherCount = blankCount + invalidCount;

    return (
        <div className="space-y-2.5">
            {/* Count Breakdown Bar */}
            <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 py-1.5 px-2">
                    <div className="text-[10px] font-bold uppercase text-emerald-700">
                        Correct
                    </div>
                    <div className="text-sm font-black text-emerald-900">{correctCount}</div>
                </div>
                <div className="rounded-xl bg-rose-50 border border-rose-200 py-1.5 px-2">
                    <div className="text-[10px] font-bold uppercase text-rose-700">
                        Wrong
                    </div>
                    <div className="text-sm font-black text-rose-900">{wrongCount}</div>
                </div>
                <div className="rounded-xl bg-slate-100 border border-slate-200 py-1.5 px-2">
                    <div className="text-[10px] font-bold uppercase text-slate-600">
                        Blank / Multi
                    </div>
                    <div className="text-sm font-black text-slate-800">{otherCount}</div>
                </div>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
                {(
                    [
                        { id: "all", label: `All (${items.length})` },
                        { id: "wrong", label: `Wrong (${wrongCount})` },
                        { id: "correct", label: `Correct (${correctCount})` },
                        { id: "blank", label: `Blank/Multi (${otherCount})` },
                    ] as const
                ).map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilter(tab.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-colors ${
                            filter === tab.id
                                ? "bg-slate-900 text-white"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Compact Question-by-Question Cross-Check Grid */}
            {visibleItems.length === 0 ? (
                <div className="py-4 text-center text-[11px] font-semibold text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                    No questions match this filter.
                </div>
            ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-60 overflow-y-auto pr-0.5">
                    {visibleItems.map((row) => {
                        const chosen = row.selectedOptions.join(",") || "—";
                        const expected = row.keyOptions.join(",") || "?";

                        const tone =
                            row.outcome === "correct"
                                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                                : row.outcome === "wrong"
                                ? "bg-rose-50 border-rose-200 text-rose-900"
                                : "bg-amber-50/80 border-amber-200 text-amber-950";

                        return (
                            <div
                                key={row.questionNumber}
                                className={`flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-mono ${tone}`}
                            >
                                <span className="font-black">Q{row.questionNumber}</span>
                                <span className="font-bold flex items-center gap-1">
                                    {row.outcome === "correct" ? (
                                        <>
                                            <span>{chosen}</span>
                                            <Check className="h-3 w-3 text-emerald-700 shrink-0" />
                                        </>
                                    ) : row.outcome === "wrong" ? (
                                        <>
                                            <span>{chosen}</span>
                                            <X className="h-3 w-3 text-rose-600 shrink-0" />
                                            <span className="text-[10px] text-emerald-800">
                                                ({expected})
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <Minus className="h-3 w-3 text-amber-700 shrink-0" />
                                            <span className="text-[10px] text-slate-700">
                                                {chosen === "—" ? "" : `${chosen} `}({expected})
                                            </span>
                                        </>
                                    )}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

