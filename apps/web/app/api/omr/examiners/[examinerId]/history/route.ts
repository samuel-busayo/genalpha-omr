import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authenticateOmrRequest } from "@/lib/omr-token";

export async function GET(
    req: Request,
    context: { params: Promise<{ examinerId: string }> }
) {
    try {
        const { searchParams } = new URL(req.url);
        const requestedSchoolId = String(searchParams.get("schoolId") || "").trim();

        const auth = await authenticateOmrRequest(req, requestedSchoolId || undefined);
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const { examinerId } = await context.params;
        const schoolId = requestedSchoolId || auth.context.user.schoolId;

        let targetUserId = auth.context.user.id;
        if (examinerId && examinerId !== "me") {
            const prof = await (prisma as any).examinerProfile.findFirst({
                where: {
                    schoolId,
                    OR: [{ id: examinerId }, { userId: examinerId }],
                },
                select: { userId: true },
            });
            const resolved = prof?.userId || examinerId;
            if (auth.context.user.role !== "ADMIN" && resolved !== auth.context.user.id) {
                return NextResponse.json(
                    { error: "Forbidden: cannot access another examiner's history." },
                    { status: 403 }
                );
            }
            targetUserId = resolved;
        }

        const items = await (prisma as any).resultItem.findMany({
            where: {
                schoolId,
                resultPackage: { examinerId: targetUserId },
            },
            orderBy: { updatedAt: "desc" },
            take: 100,
            include: {
                exam: {
                    select: {
                        id: true,
                        title: true,
                        examCode: true,
                        subject: { select: { name: true } },
                    },
                },
                student: {
                    select: {
                        fullName: true,
                    },
                },
            },
        });

        return NextResponse.json(
            items.map((ri: any) => ({
                id: ri.id,
                examId: ri.examId,
                examCode: ri.exam?.examCode || "OMR",
                examTitle: ri.exam?.title || "OMR Examination",
                subjectName: ri.exam?.subject?.name || "Subject",
                studentIdentifier: ri.studentIdentifier,
                studentName: ri.student?.fullName || ri.studentIdentifier,
                rawScore: ri.rawScore,
                totalMarks: ri.totalMarks,
                percentage: ri.percentage,
                grade: ri.grade,
                correctCount: ri.correctCount,
                wrongCount: ri.wrongCount,
                blankCount: ri.blankCount,
                invalidCount: ri.invalidCount,
                flaggedForReview: ri.flaggedForReview,
                syncedAt: ri.updatedAt.toISOString(),
            }))
        );
    } catch (error) {
        return NextResponse.json(
            { error: "Failed to fetch examiner history." },
            { status: 500 }
        );
    }
}
