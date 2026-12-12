import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import { requireCampusPortalAuth } from "@/lib/omr-portal-helpers";
import { syncExamCompletionStatus } from "@/lib/omr-exam-lifecycle";
import { sendOmrScriptRejectedEmail } from "@/lib/email";
import { gradeOmrAnswers } from "@repo/omr-core";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;

        const examId = String(new URL(req.url).searchParams.get("examId") || "").trim();
        const itemWhere: any = { schoolId };
        const conflictWhere: any = { schoolId };
        if (examId) {
            itemWhere.examId = examId;
            conflictWhere.examId = examId;
        }

        const [resultItems, conflicts, resultPackages, exams] = await Promise.all([
            (db as any).resultItem.findMany({
                where: itemWhere,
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
                where: conflictWhere,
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
            (db as any).omrExam.findMany({
                where: { schoolId },
                orderBy: { createdAt: "desc" },
                select: {
                    id: true,
                    title: true,
                    examCode: true,
                    status: true,
                    answerKey: true,
                    subject: { select: { name: true } },
                    class: { select: { name: true } },
                },
            }),
        ]);

        const answerKeysByExam: Record<string, unknown> = {};
        const slimExams = exams.map((e: any) => {
            answerKeysByExam[e.id] = e.answerKey || {};
            const { answerKey: _dropKey, ...rest } = e;
            return rest;
        });

        return omrJson({
            success: true,
            answerKeysByExam,
            resultItems: resultItems.map((ri: any) => ({
                id: ri.id,
                examId: ri.examId,
                examTitle: ri.exam?.title || "",
                examCode: ri.exam?.examCode || "",
                subjectName: ri.exam?.subject?.name || "",
                className: ri.exam?.class?.name || "",
                studentId: ri.studentId,
                studentName: ri.student?.fullName || ri.studentIdentifier || "Candidate",
                admissionNumber: ri.student?.admissionNumber || ri.studentIdentifier,
                totalQuestions: ri.exam?.totalQuestions || 50,
                passingScore: ri.exam?.passingScore || 50,
                scoringType: ri.exam?.scoringType || "EXACT_MATCH",
                multipleBubbleRule: ri.exam?.multipleBubbleRule || "INVALIDATE",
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
            exams: slimExams,
        });
    } catch (error) {
        console.error("[Admin Results GET] Error:", error);
        return omrJson({ error: "Failed to load OMR results." }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId, context } = auth;

        const body = await req.json();
        const action = String(body?.action || "").trim();

        if (action === "verify") {
            const itemId = String(body?.itemId || "").trim();
            const item = await (db as any).resultItem.findFirst({
                where: { id: itemId, schoolId },
                select: { id: true, examId: true },
            });
            if (!item) return omrJson({ error: "Result item not found." }, { status: 404 });

            await (db as any).resultItem.update({
                where: { id: itemId },
                data: {
                    status: "VERIFIED",
                    flaggedForReview: false,
                    rejectionReason: null,
                    rejectedAt: null,
                    rejectedById: null,
                    rejectedByName: null,
                },
            });
            await syncExamCompletionStatus(db, item.examId, schoolId);
            return omrJson({ success: true });
        }

        if (action === "reject") {
            const itemId = String(body?.itemId || "").trim();
            const reason = String(body?.reason || "").trim();
            if (!reason) {
                return omrJson({ error: "Rejection reason is required." }, { status: 400 });
            }

            const item = await (db as any).resultItem.findFirst({
                where: { id: itemId, schoolId },
                select: {
                    id: true,
                    examId: true,
                    studentId: true,
                    studentIdentifier: true,
                    school: { select: { name: true, subdomain: true, group: { select: { subdomain: true } } } },
                    exam: { select: { title: true, examCode: true } },
                    student: { select: { fullName: true } },
                    resultPackage: { select: { examiner: { select: { name: true, email: true } } } },
                },
            });
            if (!item) return omrJson({ error: "Result item not found." }, { status: 404 });

            const rejectedByName = context.user.name || "Administrator";
            await db.$transaction(async (tx: any) => {
                await tx.resultItem.update({
                    where: { id: itemId },
                    data: {
                        status: "REJECTED",
                        rejectionReason: reason,
                        rejectedAt: new Date(),
                        rejectedById: context.user.id,
                        rejectedByName,
                        flaggedForReview: true,
                    },
                });
                await tx.omrStudentSheet.updateMany({
                    where: {
                        examId: item.examId,
                        schoolId,
                        OR: [
                            ...(item.studentId ? [{ studentId: item.studentId }] : []),
                            ...(item.studentIdentifier ? [{ studentIdentifier: item.studentIdentifier }] : []),
                        ],
                    },
                    data: { status: "REJECTED", gradedAt: null },
                });
                await tx.omrExam.updateMany({
                    where: { id: item.examId, schoolId, status: "COMPLETED" },
                    data: { status: "PUBLISHED" },
                });
            });

            const examinerEmail = item.resultPackage?.examiner?.email;
            const subdomain = item.school?.group?.subdomain || item.school?.subdomain;
            if (examinerEmail && subdomain) {
                await sendOmrScriptRejectedEmail({
                    examinerName: item.resultPackage?.examiner?.name || "Examiner",
                    examinerEmail,
                    schoolName: item.school.name,
                    subdomain,
                    examTitle: item.exam?.title || "OMR Examination",
                    examCode: item.exam?.examCode || item.examId,
                    studentName: item.student?.fullName || item.studentIdentifier || "Candidate",
                    studentIdentifier: item.studentIdentifier || "—",
                    reason,
                    rejectedByName,
                }).catch(() => {});
            }

            return omrJson({ success: true });
        }

        if (action === "resolve_conflict") {
            const conflictId = String(body?.conflictId || "").trim();
            const resolution = String(body?.resolution || "ACCEPT_EXISTING").trim();
            const conflict = await (db as any).resultConflict.findFirst({
                where: { id: conflictId, schoolId },
            });
            if (!conflict) return omrJson({ error: "Conflict record not found." }, { status: 404 });

            const exam = await (db as any).omrExam.findFirst({
                where: { id: conflict.examId, schoolId },
            });
            if (!exam) return omrJson({ error: "Associated exam not found." }, { status: 404 });

            if (resolution === "ACCEPT_INCOMING") {
                const incomingPayload = (conflict.incomingPayload || {}) as any;
                const chosenAnswers = (incomingPayload.answers || conflict.conflictingAnswers || {}) as Record<
                    string,
                    string[]
                >;
                const scored = gradeOmrAnswers(chosenAnswers, (exam.answerKey || {}) as Record<string, string[]>, {
                    totalQuestions: exam.totalQuestions,
                    totalMarks: exam.totalMarks,
                    negativeMarkValue: exam.negativeMarkValue,
                    multipleBubbleRule: exam.multipleBubbleRule,
                    unansweredRule: exam.unansweredRule,
                });
                await (db as any).resultItem.updateMany({
                    where: {
                        examId: conflict.examId,
                        studentIdentifier: conflict.studentIdentifier,
                        schoolId,
                    },
                    data: {
                        answers: chosenAnswers,
                        extractedAnswers: chosenAnswers,
                        rawScore: scored.rawScore,
                        percentage: scored.percentage,
                        correctCount: scored.correctCount,
                        wrongCount: scored.wrongCount,
                        blankCount: scored.blankCount,
                        invalidCount: scored.invalidCount,
                        flaggedForReview: false,
                        status: "VERIFIED",
                    },
                });
            }

            await (db as any).resultConflict.update({
                where: { id: conflictId },
                data: {
                    status: "RESOLVED",
                    resolution,
                    resolvedBy: context.user.name || "Administrator",
                    resolvedById: context.user.id,
                    resolvedAt: new Date(),
                },
            });
            return omrJson({ success: true });
        }

        return omrJson({ error: "Unsupported results action." }, { status: 400 });
    } catch (error) {
        console.error("[Admin Results POST] Error:", error);
        return omrJson({ error: "Failed to process result action." }, { status: 500 });
    }
}

