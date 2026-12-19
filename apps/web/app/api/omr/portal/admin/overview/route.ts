import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import { requireCampusPortalAuth } from "@/lib/omr-portal-helpers";
import { resolveEffectiveSchoolBranding } from "@/lib/tenant";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;

        const [
            school,
            studentsCount,
            examinersCount,
            classesCount,
            subjectsCount,
            activeSession,
            exams,
            recentResults,
            openConflictsCount,
            flaggedResultsCount,
            rejectedResultsCount,
        ] = await Promise.all([
            db.school.findUnique({
                where: { id: schoolId },
                include: {
                    group: {
                        select: {
                            name: true,
                            subdomain: true,
                            logoUrl: true,
                            themePrimary: true,
                            themeSecondary: true,
                        },
                    },
                },
            }),
            db.studentProfile.count({ where: { schoolId } }),
            db.user.count({ where: { schoolId, role: "EXAMINER", isActive: true } }),
            db.class.count({ where: { schoolId, status: "ACTIVE" } }),
            db.subject.count({ where: { class: { schoolId }, status: "ACTIVE" } }),
            db.academicSession.findFirst({
                where: { schoolId, isActive: true },
                include: { terms: { where: { isActive: true }, take: 1 } },
            }),
            (db as any).omrExam.findMany({
                where: { schoolId },
                orderBy: { createdAt: "desc" },
                take: 15,
                include: {
                    subject: { select: { name: true } },
                    class: { select: { name: true } },
                    classArm: { select: { name: true } },
                    _count: { select: { resultItems: true, packages: true } },
                },
            }),
            (db as any).resultItem.findMany({
                where: { schoolId },
                orderBy: { updatedAt: "desc" },
                take: 15,
                include: {
                    exam: { select: { id: true, title: true, examCode: true } },
                    student: { select: { fullName: true, admissionNumber: true } },
                },
            }),
            (db as any).resultConflict.count({ where: { schoolId, status: "OPEN" } }),
            (db as any).resultItem.count({
                where: { schoolId, flaggedForReview: true, status: { not: "REJECTED" } },
            }),
            (db as any).resultItem.count({ where: { schoolId, status: "REJECTED" } }),
        ]);

        if (!school) return omrJson({ error: "School not found." }, { status: 404 });

        const publishedExamsCount = exams.filter((e: any) =>
            ["PUBLISHED", "ACTIVE", "COMPLETED"].includes(e.status)
        ).length;

        return omrJson({
            success: true,
            school: {
                id: school.id,
                name: school.name,
                campusName: school.campusName || null,
                subdomain: school.group?.subdomain || school.subdomain,
                ...resolveEffectiveSchoolBranding(school, school.group),
                status: school.status,
                email: school.email,
                phone: school.phone,
                address: school.address,
                slogan: school.slogan,
            },
            activeSession: activeSession
                ? {
                      id: activeSession.id,
                      name: activeSession.name,
                      activeTerm: activeSession.terms[0]
                          ? { id: activeSession.terms[0].id, name: activeSession.terms[0].name }
                          : null,
                  }
                : null,
            kpis: {
                studentsCount,
                examinersCount,
                classesCount,
                subjectsCount,
                examsCount: exams.length,
                publishedExamsCount,
                openConflictsCount,
                flaggedResultsCount,
                rejectedResultsCount,
            },
            checklist: {
                hasAcademicSetup: Boolean(activeSession && classesCount > 0 && subjectsCount > 0),
                hasStudents: studentsCount > 0,
                hasExaminers: examinersCount > 0,
                hasPublishedExam: publishedExamsCount > 0,
            },
            recentExams: exams.map((e: any) => ({
                id: e.id,
                examCode: e.examCode,
                title: e.title,
                status: e.status,
                markingMode: e.markingMode,
                totalQuestions: e.totalQuestions,
                optionsCount: e.optionsCount,
                subjectName: e.subject?.name || "General",
                className: e.class?.name || "",
                classArmName: e.classArm?.name || null,
                resultsCount: e._count?.resultItems || 0,
                createdAt: e.createdAt.toISOString(),
            })),
            recentResults: recentResults.map((r: any) => ({
                id: r.id,
                examId: r.examId,
                examTitle: r.exam?.title || "",
                examCode: r.exam?.examCode || "",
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
        console.error("[Admin Overview API] Error:", error);
        return omrJson({ error: "Failed to load campus overview." }, { status: 500 });
    }
}

