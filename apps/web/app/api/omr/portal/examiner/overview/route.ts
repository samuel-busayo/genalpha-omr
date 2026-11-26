import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import {
    countConfiguredAnswerKeyQuestions,
    requireCampusPortalAuth,
} from "@/lib/omr-portal-helpers";
import { normalizeMarkingMode, resolveExamPeriodLabels } from "@/lib/omr-sheets";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, [
            "EXAMINER",
            "ADMIN",
            "DIRECTOR",
            "SUPERADMIN",
        ]);
        if (!auth.ok) return auth.response;
        const { schoolId, context } = auth;
        const userId = context.user.id;

        const [
            examinerProfile,
            school,
            exams,
            students,
            resultItems,
            resultPackages,
            conflicts,
            studentSheets,
        ] = await Promise.all([
            (db as any).examinerProfile.findUnique({
                where: { userId },
                include: { user: { select: { name: true, email: true } } },
            }),
            db.school.findUnique({
                where: { id: schoolId },
                include: { group: true },
            }),
            (db as any).omrExam.findMany({
                where: { schoolId, status: { in: ["PUBLISHED", "ACTIVE", "COMPLETED"] } },
                orderBy: { createdAt: "desc" },
                include: {
                    subject: { select: { id: true, name: true, code: true } },
                    class: { select: { id: true, name: true } },
                    classArm: { select: { id: true, name: true } },
                    session: {
                        select: { id: true, name: true, terms: { select: { id: true, name: true } } },
                    },
                    examiner: {
                        select: { id: true, examinerCode: true, firstName: true, lastName: true },
                    },
                    packages: {
                        orderBy: { version: "desc" },
                        take: 1,
                        select: { id: true, version: true, packageHash: true, createdAt: true },
                    },
                },
            }),
            db.studentProfile.findMany({
                where: { schoolId },
                select: { id: true, classId: true, classArmId: true },
            }),
            (db as any).resultItem.findMany({
                where: { schoolId },
                orderBy: { updatedAt: "desc" },
                take: 300,
                include: {
                    exam: { select: { id: true, title: true, examCode: true } },
                    student: { select: { id: true, fullName: true, admissionNumber: true } },
                    resultPackage: {
                        select: {
                            id: true,
                            batchId: true,
                            deviceId: true,
                            examinerId: true,
                            syncedAt: true,
                        },
                    },
                },
            }),
            (db as any).resultPackage.findMany({
                where: { schoolId },
                orderBy: { syncedAt: "desc" },
                take: 50,
                include: {
                    exam: { select: { id: true, title: true, examCode: true, subject: { select: { name: true } } } },
                    examiner: { select: { id: true, name: true, email: true } },
                    _count: { select: { items: true, conflicts: true } },
                },
            }),
            (db as any).resultConflict.findMany({
                where: { schoolId, status: "OPEN" },
                orderBy: { createdAt: "desc" },
                take: 50,
                include: { exam: { select: { id: true, title: true, examCode: true } } },
            }),
            (db as any).omrStudentSheet.findMany({
                where: { schoolId },
                select: { examId: true, status: true },
            }),
        ]);

        const countByClass = new Map<string, number>();
        const countByClassArm = new Map<string, number>();
        for (const s of students) {
            countByClass.set(s.classId, (countByClass.get(s.classId) || 0) + 1);
            if (s.classArmId) {
                const k = `${s.classId}:${s.classArmId}`;
                countByClassArm.set(k, (countByClassArm.get(k) || 0) + 1);
            }
        }

        const assignedSet = new Set<string>(
            Array.isArray(examinerProfile?.assignedExamIds) ? examinerProfile.assignedExamIds : []
        );

        const resultStatsByExam = new Map<
            string,
            { graded: number; rejected: number; flagged: number; passed: number }
        >();
        const passThresholdMap = new Map<string, number>(
            exams.map((e: any) => [e.id, Number(e.passingScore) || 50])
        );
        for (const ri of resultItems) {
            const curr = resultStatsByExam.get(ri.examId) || {
                graded: 0,
                rejected: 0,
                flagged: 0,
                passed: 0,
            };
            if (ri.status === "REJECTED") curr.rejected += 1;
            else {
                curr.graded += 1;
                if (ri.flaggedForReview) curr.flagged += 1;
                if (Number(ri.percentage) >= (passThresholdMap.get(ri.examId) ?? 50)) {
                    curr.passed += 1;
                }
            }
            resultStatsByExam.set(ri.examId, curr);
        }

        const enrichedExams = exams.map((e: any) => {
            const { sessionName, termName } = resolveExamPeriodLabels(e);
            const enrolledCount = e.classArmId
                ? countByClassArm.get(`${e.classId}:${e.classArmId}`) || 0
                : countByClass.get(e.classId) || 0;
            const keyCount = countConfiguredAnswerKeyQuestions(e.answerKey, e.totalQuestions);
            const rStats = resultStatsByExam.get(e.id) || {
                graded: 0,
                rejected: 0,
                flagged: 0,
                passed: 0,
            };
            const isAssignedToMe = Boolean(
                examinerProfile && (e.examinerId === examinerProfile.id || assignedSet.has(e.id))
            );
            return {
                id: e.id,
                title: e.title,
                examCode: e.examCode,
                status: e.status,
                markingMode: normalizeMarkingMode(e.markingMode),
                sessionName,
                termName,
                subject: e.subject,
                class: e.class,
                classArm: e.classArm,
                totalQuestions: e.totalQuestions,
                optionsCount: e.optionsCount,
                enrolledCount,
                keyReady: keyCount >= e.totalQuestions,
                isAssignedToMe,
                gradedSheetsCount: rStats.graded,
                rejectedSheetsCount: rStats.rejected,
                flaggedSheetsCount: rStats.flagged,
                passedSheetsCount: rStats.passed,
                gradingClosed: e.status === "COMPLETED" && rStats.rejected === 0,
                latestPackage: e.packages?.[0] || null,
            };
        });

        const totalGraded = enrichedExams.reduce((acc: number, e: any) => acc + e.gradedSheetsCount, 0);
        const totalRejected = enrichedExams.reduce(
            (acc: number, e: any) => acc + e.rejectedSheetsCount,
            0
        );
        const myPackages = resultPackages.filter((rp: any) => rp.examinerId === userId);

        return omrJson({
            success: true,
            school: school
                ? {
                      id: school.id,
                      name: school.name,
                      campusName: school.campusName,
                      subdomain: school.group?.subdomain || school.subdomain,
                  }
                : null,
            summary: {
                publishedExams: enrichedExams.length,
                assignedToMe: enrichedExams.filter((e: any) => e.isAssignedToMe).length,
                totalGraded,
                totalRejected,
                openConflicts: conflicts.length,
                myUploadedBatches: myPackages.length,
                totalIssuedSheets: studentSheets.length,
            },
            exams: enrichedExams,
            syncBatches: resultPackages.map((rp: any) => ({
                id: rp.id,
                examId: rp.examId,
                examTitle: rp.exam?.title || "",
                examCode: rp.exam?.examCode || "",
                deviceId: rp.deviceId,
                examinerName: rp.examiner?.name || "Examiner",
                totalSheets: rp.totalSheets,
                processedSheets: rp.processedSheets,
                flaggedSheets: rp.flaggedSheets,
                status: rp.status,
                syncedAt: rp.syncedAt.toISOString(),
                isMine: rp.examinerId === userId,
            })),
            conflicts: conflicts.map((c: any) => ({
                id: c.id,
                examId: c.examId,
                examTitle: c.exam?.title || "",
                examCode: c.exam?.examCode || "",
                studentIdentifier: c.studentIdentifier,
                conflictType: c.conflictType,
                createdAt: c.createdAt.toISOString(),
            })),
        });
    } catch (error) {
        console.error("[Examiner Portal Overview API] Error:", error);
        return omrJson({ error: "Failed to load examiner overview." }, { status: 500 });
    }
}

