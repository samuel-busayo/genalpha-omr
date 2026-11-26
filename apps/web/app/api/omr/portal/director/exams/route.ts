import { prisma as db } from "@/lib/db";
import { authenticatePortalApiRequest } from "@/lib/omr-token";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await authenticatePortalApiRequest(req, ["DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return omrJson({ error: auth.error }, { status: auth.status });

        const groupId = auth.context.user.groupId;
        if (!groupId) return omrJson({ error: "Group ID missing." }, { status: 400 });

        const url = new URL(req.url);
        const filterCampusId = String(url.searchParams.get("campusId") || "").trim();

        const campuses = await db.school.findMany({
            where: { groupId },
            select: { id: true, name: true, campusName: true },
            orderBy: { createdAt: "asc" },
        });
        const campusIds = filterCampusId
            ? campuses.filter((c) => c.id === filterCampusId).map((c) => c.id)
            : campuses.map((c) => c.id);

        if (campusIds.length === 0) {
            return omrJson({ success: true, campuses, exams: [], recentResults: [] });
        }

        const [exams, recentResults] = await Promise.all([
            (db as any).omrExam.findMany({
                where: { schoolId: { in: campusIds } },
                orderBy: { createdAt: "desc" },
                take: 100,
                include: {
                    school: { select: { id: true, campusName: true } },
                    subject: { select: { name: true, code: true } },
                    class: { select: { name: true } },
                    classArm: { select: { name: true } },
                    _count: { select: { resultItems: true, packages: true } },
                },
            }),
            (db as any).resultItem.findMany({
                where: { schoolId: { in: campusIds } },
                orderBy: { updatedAt: "desc" },
                take: 60,
                include: {
                    school: { select: { id: true, campusName: true } },
                    exam: { select: { id: true, title: true, examCode: true } },
                    student: { select: { fullName: true, admissionNumber: true } },
                },
            }),
        ]);

        return omrJson({
            success: true,
            campuses,
            exams: exams.map((e: any) => ({
                id: e.id,
                schoolId: e.schoolId,
                campusName: e.school?.campusName || "Main Campus",
                examCode: e.examCode,
                title: e.title,
                status: e.status,
                markingMode: e.markingMode,
                totalQuestions: e.totalQuestions,
                optionsCount: e.optionsCount,
                totalMarks: e.totalMarks,
                subjectName: e.subject?.name || "General",
                className: e.class?.name || "",
                classArmName: e.classArm?.name || null,
                resultsCount: e._count?.resultItems || 0,
                packagesCount: e._count?.packages || 0,
                createdAt: e.createdAt.toISOString(),
            })),
            recentResults: recentResults.map((r: any) => ({
                id: r.id,
                examId: r.examId,
                examTitle: r.exam?.title || "",
                examCode: r.exam?.examCode || "",
                campusName: r.school?.campusName || "Main Campus",
                studentName: r.student?.fullName || r.studentIdentifier || "Candidate",
                admissionNumber: r.student?.admissionNumber || r.studentIdentifier,
                rawScore: r.rawScore,
                maxScore: r.maxScore,
                percentage: r.percentage,
                grade: r.grade,
                status: r.status,
                flaggedForReview: r.flaggedForReview,
                updatedAt: r.updatedAt.toISOString(),
            })),
        });
    } catch (error) {
        console.error("[Director Exams GET] Error:", error);
        return omrJson({ error: "Failed to load cross-campus exam oversight." }, { status: 500 });
    }
}

