export interface GradeRule {
    minScore: number;
    maxScore: number;
    grade: string;
    remark: string;
}

export interface GradingSystem {
    id: string;
    name: string;
    rules: GradeRule[];
}

/**
 * Maps a numerical score to a grade and remark based on the provided grading system.
 */
export function calculateGrade(score: number, gradingSystem: GradingSystem | null) {
    if (!gradingSystem || !gradingSystem.rules || gradingSystem.rules.length === 0) {
        return { grade: "-", remark: "N/A" };
    }

    // Sort rules by minScore descending to find the first match
    const sortedRules = [...gradingSystem.rules].sort((a, b) => b.minScore - a.minScore);

    for (const rule of sortedRules) {
        if (score >= rule.minScore) {
            return {
                grade: rule.grade,
                remark: rule.remark
            };
        }
    }

    return { grade: "F", remark: "FAIL" }; // Default fallback
}

/**
 * Groups scores by subject for a consistent report breakdown.
 */
export function formatReportBreakdown(scores: any[], gradingSystem: GradingSystem | null) {
    return scores.map(score => {
        const total = (score.ca1 || 0) + (score.ca2 || 0) + (score.exam || 0);
        const { grade, remark } = calculateGrade(total, gradingSystem);
        
        return {
            subject: score.subject?.name || "Unknown",
            ca1: score.ca1,
            ca2: score.ca2,
            exam: score.exam,
            total,
            grade,
            remark
        };
    });
}
