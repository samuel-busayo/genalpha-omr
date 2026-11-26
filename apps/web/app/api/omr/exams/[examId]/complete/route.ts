import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { authenticateOmrRequest } from "@/lib/omr-token";

export async function POST(
    req: Request,
    context: { params: Promise<{ examId: string }> }
) {
    try {
        const { examId } = await context.params;
        const body = await req.json().catch(() => ({}));
        const requestedSchoolId = String(body?.schoolId || "").trim();

        const auth = await authenticateOmrRequest(req, requestedSchoolId || undefined);
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const schoolId = requestedSchoolId || auth.context.user.schoolId;
        const exam = await (prisma as any).omrExam.findFirst({
            where: {
                id: String(examId),
                schoolId,
                status: { in: ["PUBLISHED", "ACTIVE", "COMPLETED"] },
            },
            select: {
                id: true,
                examCode: true,
                status: true,
                examinerId: true,
            },
        });

        if (!exam) {
            return NextResponse.json(
                { error: "OMR examination not found or not available for grading." },
                { status: 404 }
            );
        }

        const role = auth.context.user.role;
        const examinerProfileId = auth.context.user.examinerProfileId;
        const assignedSet = new Set(auth.context.user.assignedExamIds);
        const canCompleteAsExaminer =
            role !== "EXAMINER" ||
            !exam.examinerId ||
            (examinerProfileId &&
                (exam.examinerId === examinerProfileId || assignedSet.has(exam.id)));

        if (!canCompleteAsExaminer) {
            return NextResponse.json(
                { error: "This examination is assigned to a different examiner." },
                { status: 403 }
            );
        }

        const resultItems = await (prisma as any).resultItem.findMany({
            where: { examId: exam.id, schoolId },
            select: { status: true },
        });
        const rejectedCount = resultItems.filter((i: any) => i.status === "REJECTED").length;
        const acceptedCount = resultItems.length - rejectedCount;

        if (rejectedCount > 0) {
            return NextResponse.json(
                {
                    error: `Cannot finish grading while ${rejectedCount} admin-rejected script(s) still require re-grading.`,
                },
                { status: 409 }
            );
        }

        if (acceptedCount === 0) {
            return NextResponse.json(
                {
                    error: "Upload at least one graded script before marking this exam complete.",
                },
                { status: 400 }
            );
        }

        if (exam.status !== "COMPLETED") {
            await (prisma as any).omrExam.update({
                where: { id: exam.id },
                data: { status: "COMPLETED" },
            });
        }

        revalidatePath(`/admin/exams/${exam.id}`);
        revalidatePath("/admin/exams");
        revalidatePath("/examiner");
        revalidatePath("/examiner/exams");
        revalidatePath(`/examiner/exams/${exam.id}`);

        return NextResponse.json({
            success: true,
            examId: exam.id,
            examCode: exam.examCode,
            status: "COMPLETED",
            acceptedCount,
            rejectedCount: 0,
            gradingClosed: true,
        });
    } catch (error) {
        console.error("[Web OMR Exam Complete] Error:", error);
        return NextResponse.json(
            { error: "Failed to finalize exam grading." },
            { status: 500 }
        );
    }
}

