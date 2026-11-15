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
