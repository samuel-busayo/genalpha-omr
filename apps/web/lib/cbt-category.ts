export type AssessmentCategory = "CBT" | "CBP" | "CBE";

export interface CategoryCheckable {
    assessmentType?: string | null;
    allowFileUpload?: boolean | null;
    questions?: { questionType?: string | null }[];
    answers?: { question?: { questionType?: string | null }; openAnswer?: string | null; fileUploadUrl?: string | null }[];
}

/**
 * Robustly resolves the assessment category across CBT, CBP, and CBE formats.
 * Supports all assignment variations (ASSIGNMENT, ASSIGNMENT_CBP, ASSIGNMENT_CBE, ASSIGNMENT_CBT)
 * and inspection of practical question contents.
 */
export function resolveAssessmentCategory(item: CategoryCheckable): AssessmentCategory {
    const raw = (item.assessmentType || "").toUpperCase().trim();

    // 1. Explicit CBE
    if (raw.endsWith("_CBE") || raw === "CBE" || raw.includes("COMBINED")) {
        return "CBE";
    }

    const questions = item.questions || [];
    const answers = item.answers || [];

    const hasPracticalQuestion = questions.some(q => (q.questionType || "").toUpperCase() === "PRACTICAL") ||
        answers.some(a => (a.question?.questionType || "").toUpperCase() === "PRACTICAL" || !!a.openAnswer || !!a.fileUploadUrl);

    const hasObjectiveQuestion = questions.some(q => (q.questionType || "MCQ").toUpperCase() !== "PRACTICAL") ||
        answers.some(a => (a.question?.questionType || "MCQ").toUpperCase() !== "PRACTICAL" && !a.openAnswer && !a.fileUploadUrl);

    // 2. Hybrid question mix: both practical and objective present
    if (hasPracticalQuestion && hasObjectiveQuestion && !raw.endsWith("_CBP") && raw !== "CBP") {
        return "CBE";
    }

    // 3. Explicit or implicit CBP (Practical)
    if (
        raw.endsWith("_CBP") ||
        raw === "CBP" ||
        raw.includes("CBP") ||
        raw.includes("PRACTICAL") ||
        raw === "ASSIGNMENT" ||
        (raw.startsWith("ASSIGNMENT") && !raw.endsWith("_CBT")) ||
        (item.allowFileUpload && !raw.endsWith("_CBT") && raw !== "CBT") ||
        (hasPracticalQuestion && !hasObjectiveQuestion)
    ) {
        return "CBP";
    }

    // 4. Pure CBT (Objective)
    return "CBT";
}

export function isManualGradingRequired(item: CategoryCheckable): boolean {
    const cat = resolveAssessmentCategory(item);
    return cat === "CBP" || cat === "CBE";
}

// ── CBE Dual-Engine Score Allocation Helpers ───────────────────────────────

export interface CbeScoreConfig {
    cbtScore: number;
    practicalScore: number;
    totalScore: number;
}

const CBE_SCORE_TAG_REGEX = /<!--CBE_SCORES:\{"cbt":\s*(\d+(?:\.\d+)?),\s*"practical":\s*(\d+(?:\.\d+)?)\s*\}-->/;

/**
 * Extracts allocated scores for CBE assessments.
 * If not explicitly configured, defaults to a balanced 50/50 split of the total score.
 */
export function extractCbeScores(exam: { totalScore?: number | null; instructions?: string | null }): CbeScoreConfig {
    const total = Number(exam?.totalScore) > 0 ? Number(exam.totalScore) : 100;
    const match = (exam?.instructions || "").match(CBE_SCORE_TAG_REGEX);
    if (match && match[1] !== undefined && match[2] !== undefined) {
        const cbt = parseFloat(match[1]);
        const practical = parseFloat(match[2]);
        if (!isNaN(cbt) && !isNaN(practical) && cbt >= 0 && practical >= 0) {
            return {
                cbtScore: cbt,
                practicalScore: practical,
                totalScore: parseFloat((cbt + practical).toFixed(2)),
            };
        }
    }
    // Default: 50% CBT, 50% Practical
    const half = parseFloat((total / 2).toFixed(2));
    const remainder = parseFloat((total - half).toFixed(2));
    return {
        cbtScore: half,
        practicalScore: remainder,
        totalScore: total,
    };
}

/**
 * Injects or updates the CBE score allocation tag within the assessment instructions string.
 */
export function injectCbeScores(instructions: string | null | undefined, cbtScore: number, practicalScore: number): string {
    const raw = (instructions || "").replace(CBE_SCORE_TAG_REGEX, "").trim();
    const tag = `<!--CBE_SCORES:{"cbt":${cbtScore},"practical":${practicalScore}}-->`;
    return raw ? `${raw}\n\n${tag}` : tag;
}

/**
 * Strips the internal CBE score configuration tag for student display and plain text rendering.
 */
export function stripCbeConfig(text: string | null | undefined): string {
    if (!text) return "";
    return text.replace(CBE_SCORE_TAG_REGEX, "").trim();
}
