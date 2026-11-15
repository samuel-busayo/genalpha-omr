import type { OmrGradeRuleInput } from "./types.js";

export interface OmrScoringConfig {
    totalQuestions: number;
    totalMarks: number;
    passingScore?: number;
    scoringType?: string;
    negativeMarkValue: number;
    multipleBubbleRule: string;
    unansweredRule: string;
    gradeRules?: OmrGradeRuleInput[];
}

export interface OmrScoreOutcome {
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

const DEFAULT_GRADE_SCALE: readonly OmrGradeRuleInput[] = [
    { minScore: 70, maxScore: 100, grade: "A" },
    { minScore: 60, maxScore: 69.999, grade: "B" },
    { minScore: 50, maxScore: 59.999, grade: "C" },
    { minScore: 45, maxScore: 49.999, grade: "D" },
    { minScore: 40, maxScore: 44.999, grade: "E" },
    { minScore: 0, maxScore: 39.999, grade: "F" },
];

export function resolveGradeFromPercentage(
    percentage: number,
    gradeRules?: OmrGradeRuleInput[]
): string {
    const pct = Math.max(0, Math.min(100, Number(percentage) || 0));
    const scale =
        gradeRules && gradeRules.length > 0
            ? [...gradeRules].sort((a, b) => b.minScore - a.minScore)
            : [...DEFAULT_GRADE_SCALE];

    const matched = scale.find((rule) => pct >= rule.minScore && pct <= rule.maxScore);
    if (matched?.grade) return matched.grade;

    const lowerMatch = scale.find((rule) => pct >= rule.minScore);
    return lowerMatch?.grade || "F";
}

/**
 * Deterministic scoring shared between server actions and the offline mobile OMR app.
 */
export function gradeOmrAnswers(
    studentAnswers: Record<string, string[]>,
    answerKey: Record<string, string[]>,
    config: OmrScoringConfig
): OmrScoreOutcome {
    let correctCount = 0;
    let wrongCount = 0;
    let blankCount = 0;
    let invalidCount = 0;

    const totalQuestions = Math.max(1, Number(config.totalQuestions) || 50);
    const totalMarks = Number(config.totalMarks) > 0 ? Number(config.totalMarks) : 100;
    const marksPerQuestion = totalMarks / totalQuestions;
    const isMultiSelectExam = (config.scoringType || "").toUpperCase() === "MULTI_SELECT";
    const multiRule = (config.multipleBubbleRule || "INVALIDATE").toUpperCase();

    for (let q = 1; q <= totalQuestions; q++) {
        const key = String(q);
        const expected = (answerKey[key] || []).map((s) => s.trim().toUpperCase()).sort();
        const rawActual = (studentAnswers[key] || [])
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean);
        const actual = Array.from(new Set(rawActual)).sort();

        if (actual.length === 0) {
            blankCount++;
            continue;
        }

        if (!isMultiSelectExam && actual.length > 1) {
            if (multiRule === "FIRST" && rawActual[0]) {
                const chosen = [rawActual[0]];
                if (expected.length === 1 && expected[0] === chosen[0]) {
                    correctCount++;
                } else {
                    wrongCount++;
                }
                continue;
            }
            if (multiRule === "ZERO") {
                wrongCount++;
                continue;
            }
            invalidCount++;
            continue;
        }

        const isExactMatch =
            expected.length > 0 &&
            actual.length === expected.length &&
            actual.every((val, idx) => val === expected[idx]);

        if (isExactMatch) {
            correctCount++;
        } else {
            wrongCount++;
        }
    }

    const rawScore = Math.max(
        0,
        correctCount * marksPerQuestion - wrongCount * (Number(config.negativeMarkValue) || 0)
    );
    const percentage =
        totalMarks > 0 ? Number(((rawScore / totalMarks) * 100).toFixed(2)) : 0;
    const grade = resolveGradeFromPercentage(percentage, config.gradeRules);

    return {
        rawScore: Number(rawScore.toFixed(2)),
        totalMarks,
        maxScore: totalMarks,
        percentage,
        grade,
        correctCount,
        wrongCount,
        blankCount,
        invalidCount,
        flaggedForReview: invalidCount > 0,
    };
}

