import {
    AssignmentScope,
    GradedSheetResult,
    MarkingMode,
    OmrExamPackage,
    OmrExamStudent,
    OmrGradeRuleInput,
    gradeOmrAnswers,
    normalizeMarkingMode,
} from "@repo/omr-core";

export type {
    AssignmentScope,
    GradedSheetResult,
    MarkingMode,
    OmrExamPackage,
    OmrExamStudent,
    OmrGradeRuleInput,
};

export interface LocalGradedSheetRecord extends GradedSheetResult {
    averageConfidence?: number;
    flaggedQuestions?: number[];
    isManualOverride?: boolean;
    conflictFlagged?: boolean;
    syncError?: string | null;
    syncedAt?: string | null;
}

export interface OmrScoreSummary {
    answers: Record<string, string[]>;
    rawScore: number;
    totalMarks: number;
    maxScore: number;
    percentage: number;
    grade: string;
    correctCount: number;
    wrongCount: number;
    blankCount: number;
    invalidCount: number;
    flaggedForReview: boolean;
}

export type QuestionCrossCheckOutcome = "correct" | "wrong" | "blank" | "invalid";

export interface QuestionCrossCheckItem {
    questionNumber: number;
    selectedOptions: string[];
    keyOptions: string[];
    outcome: QuestionCrossCheckOutcome;
}

/**
 * Per-question comparison between candidate answers and the official answer key,
 * matching @repo/omr-core's deterministic scoring rules.
 */
export function buildQuestionCrossCheck(
    studentAnswers: Record<string, string[]>,
    exam: Pick<
        OmrExamPackage,
        "totalQuestions" | "answerKey" | "scoringType" | "multipleBubbleRule"
    >
): QuestionCrossCheckItem[] {
    const totalQuestions = Math.max(1, Number(exam.totalQuestions) || 50);
    const isMultiSelectExam = (exam.scoringType || "").toUpperCase() === "MULTI_SELECT";
    const multiRule = (exam.multipleBubbleRule || "INVALIDATE").toUpperCase();
    const rows: QuestionCrossCheckItem[] = [];

    for (let q = 1; q <= totalQuestions; q++) {
        const key = String(q);
        const keyOptions = Array.from(
            new Set(
                (exam.answerKey?.[key] || [])
                    .map((s) => s.trim().toUpperCase())
                    .filter(Boolean)
            )
        ).sort();
        const rawActual = (studentAnswers?.[key] || [])
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean);
        const selectedOptions = Array.from(new Set(rawActual)).sort();

        let outcome: QuestionCrossCheckOutcome;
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

        rows.push({
            questionNumber: q,
            selectedOptions,
            keyOptions,
            outcome,
        });
    }

    return rows;
}

/**
 * Grade a candidate's extracted OMR bubbles deterministically offline using @repo/omr-core.
 * Preserves the exact grading & GradeRule mapping used by the GenAlpha web portal & API.
 */
export function gradeCandidateOmrSheet(
    studentAnswers: Record<string, string[]>,
    exam: OmrExamPackage
): OmrScoreSummary {
    const scored = gradeOmrAnswers(studentAnswers, exam.answerKey || {}, {
        totalQuestions: exam.totalQuestions,
        totalMarks: exam.totalMarks,
        passingScore: exam.passingScore,
        scoringType: exam.scoringType,
        negativeMarkValue: exam.negativeMarkValue || 0,
        multipleBubbleRule: exam.multipleBubbleRule || "INVALIDATE",
        unansweredRule: exam.unansweredRule || "ZERO",
        gradeRules: exam.gradeRules,
    });

    const normalizedAnswers: Record<string, string[]> = {};
    for (let q = 1; q <= exam.totalQuestions; q++) {
        const k = String(q);
        normalizedAnswers[k] = Array.from(
            new Set(
                (studentAnswers[k] || [])
                    .map((s) => s.trim().toUpperCase())
                    .filter(Boolean)
            )
        ).sort();
    }

    return {
        answers: normalizedAnswers,
        rawScore: scored.rawScore,
        totalMarks: scored.totalMarks,
        maxScore: scored.maxScore,
        percentage: scored.percentage,
        grade: scored.grade,
        correctCount: scored.correctCount,
        wrongCount: scored.wrongCount,
        blankCount: scored.blankCount,
        invalidCount: scored.invalidCount,
        flaggedForReview: scored.flaggedForReview,
    };
}

export { normalizeMarkingMode };
