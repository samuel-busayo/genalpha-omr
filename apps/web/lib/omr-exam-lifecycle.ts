/**
 * Shared lifecycle helper for OMR exam completion and admin-rejection reopening.
 */

export interface ExamCompletionSyncResult {
    status: string;
    acceptedCount: number;
    rejectedCount: number;
    enrolledCount: number;
    gradingClosed: boolean;
}

/**
 * Recomputes exam grading completion from enrolled candidates and active vs rejected scripts.
 * Automatically closes PUBLISHED/ACTIVE exams to COMPLETED once all enrolled scripts are graded
 * with zero rejections, and reopens COMPLETED exams back to PUBLISHED if any script is rejected.
 */
export async function syncExamCompletionStatus(
    db: any,
    examId: string,
    schoolId: string
): Promise<ExamCompletionSyncResult | null> {
    const exam = await db.omrExam.findFirst({
        where: { id: examId, schoolId },
        select: { id: true, status: true, classId: true, classArmId: true },
    });
    if (!exam) return null;

    const studentWhere: any = { schoolId, classId: exam.classId };
    if (exam.classArmId) {
        studentWhere.classArmId = exam.classArmId;
    }

    const [enrolledCount, resultItems] = await Promise.all([
        db.studentProfile.count({ where: studentWhere }),
        db.resultItem.findMany({
            where: { examId, schoolId },
            select: { status: true },
        }),
    ]);

    const rejectedCount = resultItems.filter((item: any) => item.status === "REJECTED").length;
    const acceptedCount = resultItems.length - rejectedCount;

    let nextStatus: string = exam.status;
    if (rejectedCount > 0 && exam.status === "COMPLETED") {
        nextStatus = "PUBLISHED";
    } else if (
        enrolledCount > 0 &&
        acceptedCount >= enrolledCount &&
        rejectedCount === 0 &&
        (exam.status === "PUBLISHED" || exam.status === "ACTIVE")
    ) {
        nextStatus = "COMPLETED";
    }

    if (nextStatus !== exam.status) {
        await db.omrExam.update({
            where: { id: exam.id },
            data: { status: nextStatus },
        });
    }

    return {
        status: nextStatus,
        acceptedCount,
        rejectedCount,
        enrolledCount,
        gradingClosed: nextStatus === "COMPLETED" && rejectedCount === 0,
    };
}

