import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import {
    copyOmrExamAnswerKeyCore,
    OmrExamMutationError,
    publishOmrExamCore,
    updateOmrExamDetailsCore,
} from "@/lib/omr-exam-mutations";
import { requireCampusPortalAuth } from "@/lib/omr-portal-helpers";
import {
    ensureExamStudentSheets,
    normalizeMarkingMode,
    resolveExamPeriodLabels,
} from "@/lib/omr-sheets";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(
    req: Request,
    context: { params: Promise<{ examId: string }> }
) {
    try {
        const auth = await requireCampusPortalAuth(req, [
            "EXAMINER",
            "ADMIN",
            "DIRECTOR",
            "SUPERADMIN",
        ]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;
        const { examId } = await context.params;

        const [exam, school, examiners] = await Promise.all([
            (db as any).omrExam.findFirst({
                where: { id: examId, schoolId },
                include: {
                    subject: { select: { id: true, name: true, code: true } },
                    class: { select: { id: true, name: true } },
                    classArm: { select: { id: true, name: true } },
                    examiner: {
                        select: { id: true, examinerCode: true, firstName: true, lastName: true },
                    },
                    session: {
                        select: { id: true, name: true, terms: { select: { id: true, name: true } } },
                    },
                    packages: { orderBy: { version: "desc" }, take: 5 },
                    resultItems: {
                        orderBy: { updatedAt: "desc" },
                        include: {
                            student: { select: { id: true, fullName: true, admissionNumber: true } },
                        },
                    },
                    _count: { select: { resultItems: true, studentSheets: true } },
                },
            }),
            db.school.findUnique({
                where: { id: schoolId },
                include: { group: { select: { logoUrl: true, themePrimary: true, themeSecondary: true } } },
            }),
            (db as any).examinerProfile.findMany({
                where: { schoolId },
                include: { user: { select: { name: true, isActive: true } } },
            }),
        ]);

        if (!exam || !school) return omrJson({ error: "OMR Exam not found." }, { status: 404 });

        const studentWhere: any = { schoolId, classId: exam.classId };
        if (exam.classArmId) studentWhere.classArmId = exam.classArmId;
        const students = await db.studentProfile.findMany({
            where: studentWhere,
            orderBy: { fullName: "asc" },
            select: { id: true, fullName: true, admissionNumber: true },
        });

        const markingMode = normalizeMarkingMode(exam.markingMode);
        const studentSheets =
            markingMode === "AUTOMATIC" && students.length > 0
                ? await ensureExamStudentSheets(
                      {
                          id: exam.id,
                          examCode: exam.examCode,
                          schoolId,
                          classId: exam.classId,
                          classArmId: exam.classArmId,
                      },
                      students
                  )
                : [];
        const sheetBarcodeMap = new Map(studentSheets.map((s: any) => [s.studentId, s.barcode]));
        const { sessionName, termName } = resolveExamPeriodLabels(exam);

        return omrJson({
            success: true,
            exam: {
                id: exam.id,
                title: exam.title,
                examCode: exam.examCode,
                status: exam.status,
                markingMode,
                sessionId: exam.sessionId || null,
                sessionName,
                termId: exam.termId || null,
                termName,
                examDate: exam.examDate ? exam.examDate.toISOString() : null,
                examVenue: exam.examVenue || null,
                instructions: exam.instructions || null,
                totalQuestions: exam.totalQuestions,
                optionsCount: exam.optionsCount,
                totalMarks: exam.totalMarks,
                passingScore: exam.passingScore,
                durationMinutes: exam.durationMinutes,
                scoringType: exam.scoringType,
                negativeMarkValue: exam.negativeMarkValue,
                multipleBubbleRule: exam.multipleBubbleRule,
                unansweredRule: exam.unansweredRule,
                answerKey: exam.answerKey || {},
                classId: exam.classId,
                classArmId: exam.classArmId,
                subjectId: exam.subjectId,
                subject: exam.subject,
                class: exam.class,
                classArm: exam.classArm,
                examinerId: exam.examinerId,
                examiner: exam.examiner,
                resultsCount: exam._count?.resultItems ?? exam.resultItems.length,
                issuedSheetsCount: exam._count?.studentSheets ?? studentSheets.length,
                packages: exam.packages,
                results: exam.resultItems.map((ri: any) => ({
                    id: ri.id,
                    studentId: ri.studentId,
                    studentName: ri.student?.fullName || ri.studentIdentifier || "Candidate",
                    admissionNumber: ri.student?.admissionNumber || ri.studentIdentifier,
                    rawScore: ri.rawScore,
                    maxScore: ri.maxScore,
                    percentage: ri.percentage,
                    grade: ri.grade,
                    status: ri.status,
                    flaggedForReview: ri.flaggedForReview,
                    rejectionReason: ri.rejectionReason,
                    updatedAt: ri.updatedAt.toISOString(),
                })),
            },
            candidates: students.map((s) => ({
                id: s.id,
                fullName: s.fullName,
                admissionNumber: s.admissionNumber,
                barcode: sheetBarcodeMap.get(s.id) || "",
            })),
            schoolInfo: {
                name: school.campusName ? `${school.name} (${school.campusName})` : school.name,
                address: school.address || undefined,
                email: school.email || undefined,
                phone: school.phone || undefined,
                slogan: school.slogan || undefined,
                logoUrl: school.logoUrl || school.group?.logoUrl || undefined,
                themePrimary: school.themePrimary || school.group?.themePrimary || undefined,
                themeSecondary: school.themeSecondary || school.group?.themeSecondary || undefined,
            },
            examiners: examiners.map((ex: any) => ({
                id: ex.id,
                examinerCode: ex.examinerCode,
                name: ex.user?.name || `${ex.firstName} ${ex.lastName}`.trim(),
            })),
        });
    } catch (error) {
        console.error("[Admin Exam Detail GET] Error:", error);
        return omrJson({ error: "Failed to load exam details." }, { status: 500 });
    }
}

export async function PATCH(
    req: Request,
    context: { params: Promise<{ examId: string }> }
) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;
        const { examId } = await context.params;

        const body = await req.json();
        const action = String(body?.action || "update").trim();

        const exam = await (db as any).omrExam.findFirst({
            where: { id: examId, schoolId },
            select: { id: true },
        });
        if (!exam) return omrJson({ error: "OMR Exam not found." }, { status: 404 });

        if (action === "unpublish") {
            await (db as any).omrExam.update({
                where: { id: examId },
                data: { status: "UNPUBLISHED" },
            });
            return omrJson({ success: true, status: "UNPUBLISHED" });
        }

        if (action === "publish") {
            const published = await publishOmrExamCore(db, schoolId, examId);
            return omrJson({
                success: true,
                status: "PUBLISHED",
                ...published,
            });
        }

        if (action === "update_details") {
            const result = await updateOmrExamDetailsCore(db, schoolId, examId, body);
            return omrJson({ success: true, ...result });
        }

        if (action === "copy_answer_key") {
            const sourceExamId = String(body?.sourceExamId || "").trim();
            if (!sourceExamId) {
                return omrJson({ error: "sourceExamId is required." }, { status: 400 });
            }
            const copied = await copyOmrExamAnswerKeyCore(db, schoolId, examId, sourceExamId);
            return omrJson({ success: true, ...copied });
        }

        // Default quick update (answer key / markingMode / examinerId / scoring thresholds)
        const hasMetadataUpdates =
            body?.title !== undefined ||
            body?.examCode !== undefined ||
            body?.classId !== undefined ||
            body?.classArmId !== undefined ||
            body?.subjectId !== undefined ||
            body?.sessionId !== undefined ||
            body?.termId !== undefined ||
            body?.termName !== undefined ||
            body?.totalQuestions !== undefined ||
            body?.optionsCount !== undefined ||
            body?.durationMinutes !== undefined ||
            body?.examDate !== undefined;

        if (hasMetadataUpdates) {
            const result = await updateOmrExamDetailsCore(db, schoolId, examId, body);
            return omrJson({ success: true, ...result });
        }

        const updateData: Record<string, any> = {};
        if (body?.answerKey && typeof body.answerKey === "object") {
            updateData.answerKey = body.answerKey;
        }
        if (body?.markingMode !== undefined) {
            updateData.markingMode = normalizeMarkingMode(body.markingMode);
        }
        if (body?.examinerId !== undefined) updateData.examinerId = body.examinerId || null;
        if (body?.totalMarks !== undefined) updateData.totalMarks = Number(body.totalMarks);
        if (body?.passingScore !== undefined) updateData.passingScore = Number(body.passingScore);
        if (body?.negativeMarkValue !== undefined) {
            updateData.negativeMarkValue = Number(body.negativeMarkValue);
        }
        if (body?.multipleBubbleRule !== undefined) {
            updateData.multipleBubbleRule = String(body.multipleBubbleRule);
        }

        await (db as any).omrExam.update({ where: { id: examId }, data: updateData });
        return omrJson({ success: true });
    } catch (error: any) {
        if (error instanceof OmrExamMutationError) {
            return omrJson(
                { error: error.message, code: error.code },
                { status: error.status }
            );
        }
        console.error("[Admin Exam Detail PATCH] Error:", error);
        return omrJson({ error: "Failed to update OMR exam." }, { status: 500 });
    }
}

export async function DELETE(
    req: Request,
    context: { params: Promise<{ examId: string }> }
) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { examId } = await context.params;
        await (db as any).omrExam.deleteMany({ where: { id: examId, schoolId: auth.schoolId } });
        return omrJson({ success: true });
    } catch (error) {
        return omrJson({ error: "Failed to delete OMR exam." }, { status: 500 });
    }
}
