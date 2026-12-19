import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import {
    countConfiguredAnswerKeyQuestions,
    requireCampusPortalAuth,
} from "@/lib/omr-portal-helpers";
import { normalizeMarkingMode, resolveExamPeriodLabels } from "@/lib/omr-sheets";
import { decryptPassword } from "@/lib/password-vault";
import { resolveEffectiveSchoolBranding } from "@/lib/tenant";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;

        const [school, students, examiners, admins, classes, subjects] = await Promise.all([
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
            db.studentProfile.findMany({
                where: { schoolId },
                orderBy: [{ fullName: "asc" }],
                take: 400,
                include: {
                    class: { select: { id: true, name: true } },
                    classArm: { select: { id: true, name: true } },
                },
            }),
            (db as any).examinerProfile.findMany({
                where: { schoolId },
                orderBy: { createdAt: "desc" },
                include: {
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            isActive: true,
                            encryptedPassword: true,
                            lastLoginAt: true,
                            createdAt: true,
                        },
                    },
                    _count: { select: { assignedExams: true } },
                },
            }),
            db.user.findMany({
                where: { schoolId, role: "ADMIN" },
                orderBy: { createdAt: "desc" },
                include: { adminProfile: true },
            }),
            db.class.findMany({
                where: { schoolId },
                orderBy: { name: "asc" },
                include: {
                    arms: { orderBy: { name: "asc" } },
                    _count: { select: { students: true, subjects: true } },
                },
            }),
            db.subject.findMany({
                where: { class: { schoolId } },
                orderBy: { name: "asc" },
                include: {
                    class: { select: { id: true, name: true } },
                    classArm: { select: { id: true, name: true } },
                },
            }),
        ]);

        if (!school) return omrJson({ error: "School not found." }, { status: 404 });

        const [sessions, gradingSystems, exams, resultItems, conflicts, resultPackages] =
            await Promise.all([
                db.academicSession.findMany({
                    where: { schoolId },
                    orderBy: { createdAt: "desc" },
                    include: { terms: { orderBy: { startDate: "asc" } } },
                }),
                db.gradingSystem.findMany({
                    where: { schoolId },
                    include: { rules: { orderBy: { minScore: "desc" } } },
                }),
                (db as any).omrExam.findMany({
                    where: { schoolId },
                    orderBy: { createdAt: "desc" },
                    include: {
                        subject: { select: { id: true, name: true, code: true } },
                        class: { select: { id: true, name: true } },
                        classArm: { select: { id: true, name: true } },
                        examiner: {
                            select: {
                                id: true,
                                examinerCode: true,
                                firstName: true,
                                lastName: true,
                            },
                        },
                        session: {
                            select: {
                                id: true,
                                name: true,
                                terms: { select: { id: true, name: true } },
                            },
                        },
                        packages: {
                            orderBy: { version: "desc" },
                            take: 1,
                            select: { version: true },
                        },
                        _count: { select: { resultItems: true, studentSheets: true } },
                    },
                }),
                (db as any).resultItem.findMany({
                    where: { schoolId },
                    orderBy: { updatedAt: "desc" },
                    take: 300,
                    include: {
                        exam: {
                            select: {
                                id: true,
                                title: true,
                                examCode: true,
                                totalQuestions: true,
                                passingScore: true,
                                scoringType: true,
                                multipleBubbleRule: true,
                                subject: { select: { name: true } },
                                class: { select: { name: true } },
                            },
                        },
                        student: { select: { id: true, admissionNumber: true, fullName: true } },
                        resultPackage: {
                            select: {
                                id: true,
                                batchId: true,
                                deviceId: true,
                                syncedAt: true,
                                examiner: { select: { id: true, name: true } },
                            },
                        },
                    },
                }),
                (db as any).resultConflict.findMany({
                    where: { schoolId },
                    orderBy: { createdAt: "desc" },
                    take: 100,
                    include: {
                        exam: { select: { id: true, title: true, examCode: true } },
                        student: { select: { fullName: true, admissionNumber: true } },
                    },
                }),
                (db as any).resultPackage.findMany({
                    where: { schoolId },
                    orderBy: { syncedAt: "desc" },
                    take: 30,
                    include: {
                        exam: { select: { title: true, examCode: true } },
                        examiner: { select: { name: true } },
                    },
                }),
            ]);

        const answerKeysByExam: Record<string, unknown> = {};
        for (const ex of exams) {
            answerKeysByExam[ex.id] = ex.answerKey || {};
        }

        const activeSession = sessions.find((s) => s.isActive) || null;
        const activeTerm = activeSession?.terms?.find((t) => t.isActive) || activeSession?.terms?.[0] || null;
        const activeClasses = classes.filter((c) => c.status === "ACTIVE");
        const activeSubjects = subjects.filter((s) => s.status === "ACTIVE");
        const activeExaminersCount = examiners.filter((ex: any) => ex.user?.isActive).length;
        const publishedExamsCount = exams.filter((e: any) =>
            ["PUBLISHED", "ACTIVE", "COMPLETED"].includes(e.status)
        ).length;
        const openConflictsList = conflicts.filter((c: any) => c.status === "OPEN");
        const flaggedResultsCount = resultItems.filter(
            (r: any) => r.flaggedForReview && r.status !== "REJECTED"
        ).length;
        const rejectedResultsCount = resultItems.filter((r: any) => r.status === "REJECTED").length;

        return omrJson({
            success: true,
            overview: {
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
                          activeTerm: activeTerm ? { id: activeTerm.id, name: activeTerm.name } : null,
                      }
                    : null,
                kpis: {
                    studentsCount: students.length,
                    examinersCount: activeExaminersCount,
                    classesCount: activeClasses.length,
                    subjectsCount: activeSubjects.length,
                    examsCount: exams.length,
                    publishedExamsCount,
                    openConflictsCount: openConflictsList.length,
                    flaggedResultsCount,
                    rejectedResultsCount,
                },
                checklist: {
                    hasAcademicSetup: Boolean(
                        activeSession && activeClasses.length > 0 && activeSubjects.length > 0
                    ),
                    hasStudents: students.length > 0,
                    hasExaminers: activeExaminersCount > 0,
                    hasPublishedExam: publishedExamsCount > 0,
                },
                recentExams: exams.slice(0, 15).map((e: any) => ({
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
                recentResults: resultItems.slice(0, 15).map((r: any) => ({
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
            },
            exams: {
                success: true,
                exams: exams.map((e: any) => {
                    const { sessionName, termName } = resolveExamPeriodLabels(e);
                    const keyCount = countConfiguredAnswerKeyQuestions(
                        e.answerKey,
                        e.totalQuestions
                    );
                    return {
                        id: e.id,
                        title: e.title,
                        examCode: e.examCode,
                        status: e.status,
                        markingMode: normalizeMarkingMode(e.markingMode),
                        sessionId: e.sessionId || null,
                        sessionName,
                        termId: e.termId || null,
                        termName,
                        totalQuestions: e.totalQuestions,
                        optionsCount: e.optionsCount,
                        totalMarks: e.totalMarks,
                        passingScore: e.passingScore,
                        durationMinutes: e.durationMinutes,
                        scoringType: e.scoringType || "EXACT_MATCH",
                        negativeMarkValue: e.negativeMarkValue ?? 0,
                        multipleBubbleRule: e.multipleBubbleRule || "INVALIDATE",
                        unansweredRule: e.unansweredRule || "ZERO",
                        examVenue: e.examVenue || null,
                        instructions: e.instructions || null,
                        subjectId: e.subjectId,
                        subjectName: e.subject?.name || "General",
                        classId: e.classId,
                        className: e.class?.name || "",
                        classArmId: e.classArmId,
                        classArmName: e.classArm?.name || null,
                        examinerId: e.examinerId,
                        examinerName: e.examiner
                            ? `${e.examiner.firstName} ${e.examiner.lastName}`.trim()
                            : null,
                        answerKeyConfiguredCount: keyCount,
                        keyReady: keyCount >= e.totalQuestions,
                        latestVersion: e.packages?.[0]?.version || 0,
                        resultsCount: e._count?.resultItems || 0,
                        issuedSheetsCount: e._count?.studentSheets || 0,
                        examDate: e.examDate?.toISOString() || null,
                        createdAt: e.createdAt.toISOString(),
                    };
                }),
                lookups: {
                    classes: activeClasses.map((c) => ({
                        id: c.id,
                        name: c.name,
                        arms: c.arms.map((a) => ({ id: a.id, name: a.name })),
                    })),
                    subjects: activeSubjects.map((s) => ({
                        id: s.id,
                        name: s.name,
                        code: s.code,
                        classId: s.classId,
                        classArmId: s.classArmId,
                    })),
                    examiners: examiners.map((ex: any) => ({
                        id: ex.id,
                        examinerCode: ex.examinerCode,
                        name: ex.user?.name || `${ex.firstName} ${ex.lastName}`.trim(),
                        isActive: ex.user?.isActive ?? true,
                    })),
                    sessions: sessions.map((s) => ({
                        id: s.id,
                        name: s.name,
                        isActive: s.isActive,
                        terms: s.terms.map((t) => ({ id: t.id, name: t.name, isActive: t.isActive })),
                    })),
                },
            },
            results: {
                success: true,
                answerKeysByExam,
                resultItems: resultItems.map((ri: any) => ({
                    id: ri.id,
                    examId: ri.examId,
                    examTitle: ri.exam?.title || "",
                    examCode: ri.exam?.examCode || "",
                    totalQuestions: ri.exam?.totalQuestions || 50,
                    passingScore: ri.exam?.passingScore || 50,
                    scoringType: ri.exam?.scoringType || "EXACT_MATCH",
                    multipleBubbleRule: ri.exam?.multipleBubbleRule || "INVALIDATE",
                    subjectName: ri.exam?.subject?.name || "",
                    className: ri.exam?.class?.name || "",
                    studentId: ri.studentId,
                    studentName: ri.student?.fullName || ri.studentIdentifier || "Candidate",
                    admissionNumber: ri.student?.admissionNumber || ri.studentIdentifier,
                    answers: ri.answers || {},
                    correctCount: ri.correctCount,
                    wrongCount: ri.wrongCount,
                    blankCount: ri.blankCount,
                    invalidCount: ri.invalidCount,
                    rawScore: ri.rawScore,
                    maxScore: ri.maxScore,
                    percentage: ri.percentage,
                    grade: ri.grade,
                    confidence: ri.confidence,
                    flaggedForReview: ri.flaggedForReview,
                    status: ri.status,
                    rejectionReason: ri.rejectionReason || null,
                    rejectedByName: ri.rejectedByName || null,
                    deviceId: ri.resultPackage?.deviceId || null,
                    examinerName: ri.resultPackage?.examiner?.name || null,
                    updatedAt: ri.updatedAt.toISOString(),
                })),
                conflicts: conflicts.map((c: any) => ({
                    id: c.id,
                    examId: c.examId,
                    examTitle: c.exam?.title || "",
                    examCode: c.exam?.examCode || "",
                    studentIdentifier: c.studentIdentifier,
                    studentName: c.student?.fullName || c.studentIdentifier,
                    conflictType: c.conflictType,
                    status: c.status,
                    conflictingScore: c.conflictingScore,
                    existingPayload: c.existingPayload || null,
                    incomingPayload: c.incomingPayload || null,
                    resolution: c.resolution,
                    createdAt: c.createdAt.toISOString(),
                })),
                resultPackages: resultPackages.map((rp: any) => ({
                    id: rp.id,
                    examTitle: rp.exam?.title || "",
                    examCode: rp.exam?.examCode || "",
                    examinerName: rp.examiner?.name || "Examiner",
                    deviceId: rp.deviceId,
                    totalSheets: rp.totalSheets,
                    processedSheets: rp.processedSheets,
                    flaggedSheets: rp.flaggedSheets,
                    status: rp.status,
                    syncedAt: rp.syncedAt.toISOString(),
                })),
                exams: exams.map((e: any) => ({
                    id: e.id,
                    title: e.title,
                    examCode: e.examCode,
                    status: e.status,
                    subject: e.subject,
                    class: e.class,
                })),
            },
            students: {
                success: true,
                classes: classes.map((c) => ({
                    id: c.id,
                    name: c.name,
                    arms: c.arms.map((a) => ({ id: a.id, name: a.name })),
                })),
                students: students.map((s) => ({
                    id: s.id,
                    fullName: s.fullName,
                    admissionNumber: s.admissionNumber,
                    sex: s.sex,
                    status: s.status,
                    classId: s.classId,
                    className: s.class?.name || "",
                    classArmId: s.classArmId,
                    classArmName: s.classArm?.name || null,
                    enrollmentDate: s.enrollmentDate.toISOString(),
                })),
            },
            academics: {
                success: true,
                sessions: sessions.map((s) => ({
                    id: s.id,
                    name: s.name,
                    startDate: s.startDate.toISOString(),
                    endDate: s.endDate.toISOString(),
                    isActive: s.isActive,
                    terms: s.terms.map((t) => ({
                        id: t.id,
                        name: t.name,
                        startDate: t.startDate.toISOString(),
                        endDate: t.endDate.toISOString(),
                        isActive: t.isActive,
                    })),
                })),
                classes: classes.map((c) => ({
                    id: c.id,
                    name: c.name,
                    status: c.status,
                    studentsCount: c._count.students,
                    subjectsCount: c._count.subjects,
                    arms: c.arms.map((a) => ({ id: a.id, name: a.name })),
                })),
                subjects: subjects.map((sub) => ({
                    id: sub.id,
                    name: sub.name,
                    code: sub.code,
                    category: sub.category,
                    status: sub.status,
                    classId: sub.classId,
                    className: sub.class?.name || "",
                    classArmId: sub.classArmId,
                    classArmName: sub.classArm?.name || null,
                })),
                gradingSystems: gradingSystems.map((g) => ({
                    id: g.id,
                    name: g.name,
                    isDefault: g.isDefault,
                    rules: g.rules,
                })),
            },
            staff: {
                success: true,
                examiners: examiners.map((ex: any) => ({
                    id: ex.id,
                    userId: ex.userId,
                    examinerCode: ex.examinerCode,
                    firstName: ex.firstName,
                    lastName: ex.lastName,
                    middleName: ex.middleName,
                    name: ex.user?.name || `${ex.firstName} ${ex.lastName}`.trim(),
                    email: ex.user?.email || "",
                    phone: ex.phone || null,
                    gender: ex.gender || null,
                    isActive: ex.user?.isActive ?? true,
                    assignedExamsCount: ex._count?.assignedExams || 0,
                    revealedPassword: decryptPassword(ex.user?.encryptedPassword) || null,
                    lastLoginAt: ex.user?.lastLoginAt?.toISOString() || null,
                })),
                admins: admins.map((a) => ({
                    id: a.id,
                    profileId: a.adminProfile?.id || null,
                    name: a.name,
                    email: a.email,
                    roleTitle: a.adminProfile?.roleTitle || "Campus Admin",
                    isApproved: a.adminProfile?.isApproved ?? true,
                    isActive: a.isActive,
                    lastLoginAt: a.lastLoginAt?.toISOString() || null,
                })),
            },
        });
    } catch (error) {
        console.error("[Admin Bootstrap GET] Error:", error);
        return omrJson({ error: "Failed to load campus portal." }, { status: 500 });
    }
}

