import crypto from "crypto";
import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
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
                sessionName,
                termName,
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
                subject: exam.subject,
                class: exam.class,
                classArm: exam.classArm,
                examinerId: exam.examinerId,
                examiner: exam.examiner,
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
            include: {
                subject: true,
                class: true,
                classArm: true,
                session: { select: { id: true, name: true, terms: { select: { id: true, name: true } } } },
                packages: { orderBy: { version: "desc" }, take: 1 },
            },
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
            const answerKey = (exam.answerKey || {}) as Record<string, string[]>;
            for (let q = 1; q <= exam.totalQuestions; q++) {
                const ans = answerKey[String(q)];
                if (!ans || ans.length === 0) {
                    return omrJson(
                        { error: `Question ${q} is missing a valid answer in the Answer Key.` },
                        { status: 400 }
                    );
                }
            }

            const studentWhere: any = { schoolId, classId: exam.classId };
            if (exam.classArmId) studentWhere.classArmId = exam.classArmId;
            const students = await db.studentProfile.findMany({
                where: studentWhere,
                orderBy: { fullName: "asc" },
                select: { id: true, admissionNumber: true, fullName: true },
            });

            const markingMode = normalizeMarkingMode(exam.markingMode);
            const studentSheets =
                markingMode === "AUTOMATIC"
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
            const barcodeByStudentId = new Map(
                studentSheets.map((s: any) => [s.studentId, s.barcode])
            );

            const nextVersion = (exam.packages?.[0]?.version || 0) + 1;
            const periodLabels = resolveExamPeriodLabels(exam);

            const manifestPayload = {
                schemaVersion: "2.0.0",
                packageType: "GENALPHA_OMR_PACKAGE",
                generatedAt: new Date().toISOString(),
                version: nextVersion,
                schoolId,
                exam: {
                    id: exam.id,
                    examCode: exam.examCode,
                    title: exam.title,
                    markingMode,
                    sessionName: periodLabels.sessionName || null,
                    termName: periodLabels.termName || "First Term",
                    durationMinutes: exam.durationMinutes || 60,
                    subjectName: exam.subject?.name || "General",
                    subjectCode: exam.subject?.code || "GEN",
                    className: exam.class?.name || "",
                    classArmName: exam.classArm?.name || null,
                    totalQuestions: exam.totalQuestions,
                    optionsCount: exam.optionsCount,
                    totalMarks: exam.totalMarks,
                    passingScore: exam.passingScore,
                    scoringType: exam.scoringType,
                    negativeMarkValue: exam.negativeMarkValue,
                    multipleBubbleRule: exam.multipleBubbleRule,
                    unansweredRule: exam.unansweredRule,
                    layoutConfig: exam.layoutConfig || {},
                    answerKey,
                },
                roster: students.map((s) => ({
                    studentId: s.id,
                    admissionNumber: s.admissionNumber,
                    fullName: s.fullName,
                    ...(barcodeByStudentId.has(s.id)
                        ? { sheetBarcode: barcodeByStudentId.get(s.id) }
                        : {}),
                })),
            };

            const packageHash = crypto
                .createHash("sha256")
                .update(JSON.stringify(manifestPayload))
                .digest("hex");
            const signingSecret =
                process.env.OMR_PACKAGE_SIGNING_KEY?.trim() ||
                process.env.PACKAGE_SIGNING_SECRET?.trim() ||
                process.env.NEXTAUTH_SECRET?.trim() ||
                "genalpha-omr-ed25519-signing-key";
            const signature = crypto
                .createHmac("sha256", signingSecret)
                .update(packageHash)
                .digest("hex");

            const pkg = await db.$transaction(async (tx: any) => {
                await tx.omrExam.update({ where: { id: examId }, data: { status: "PUBLISHED" } });
                const createdPkg = await tx.examPackage.create({
                    data: {
                        version: nextVersion,
                        packageHash,
                        signature,
                        manifestJson: manifestPayload,
                        examId: exam.id,
                        schoolId,
                    },
                });
                await tx.omrRenderJob.create({
                    data: {
                        status: "COMPLETED",
                        totalSheets: students.length || 1,
                        processedSheets: students.length || 1,
                        completedAt: new Date(),
                        examId: exam.id,
                        schoolId,
                    },
                });
                return createdPkg;
            });

            return omrJson({
                success: true,
                status: "PUBLISHED",
                packageId: pkg.id,
                version: pkg.version,
                packageHash: pkg.packageHash,
            });
        }

        // Update answer key or exam settings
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
    } catch (error) {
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

