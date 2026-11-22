import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user) {
            return NextResponse.json({ rejectedCount: 0, rejectedItems: [] });
        }

        const user = session.user as any;
        const schoolId = user.schoolId as string | undefined;
        const userId = user.id as string | undefined;
        const role = String(user.role || "").toUpperCase();
        if (!schoolId || !userId) {
            return NextResponse.json({ rejectedCount: 0, rejectedItems: [] });
        }

        let examinerProfileId: string | null = null;
        if (role === "EXAMINER") {
            const prof = await (prisma as any).examinerProfile.findUnique({
                where: { userId },
                select: { id: true },
            });
            examinerProfileId = prof?.id || null;
        }

        const whereClause: any = {
            schoolId,
            status: "REJECTED",
        };
        if (role === "EXAMINER") {
            whereClause.OR = [
                { resultPackage: { examinerId: userId } },
                ...(examinerProfileId ? [{ exam: { examinerId: examinerProfileId } }] : []),
                { exam: { examinerId: null } },
            ];
        }

        const rejected = await (prisma as any).resultItem.findMany({
            where: whereClause,
            orderBy: [{ rejectedAt: "desc" }, { updatedAt: "desc" }],
            take: 15,
            include: {
                exam: { select: { id: true, title: true, examCode: true } },
                student: { select: { fullName: true } },
            },
        });

        return NextResponse.json({
            rejectedCount: rejected.length,
            rejectedItems: rejected.map((r: any) => ({
                id: r.id,
                examId: r.examId,
                examCode: r.exam?.examCode || "OMR",
                examTitle: r.exam?.title || "OMR Exam",
                studentIdentifier: r.studentIdentifier,
                studentName: r.student?.fullName || r.studentIdentifier,
                rejectionReason: r.rejectionReason || "Rejected for re-grading",
                rejectedByName: r.rejectedByName || "Administrator",
                rejectedAt: (r.rejectedAt || r.updatedAt).toISOString(),
            })),
        });
    } catch {
        return NextResponse.json({ rejectedCount: 0, rejectedItems: [] });
    }
}

