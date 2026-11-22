import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authenticateOmrRequest } from "@/lib/omr-token";
import {
    ensureExamStudentSheets,
    normalizeMarkingMode,
    resolveExamPeriodLabels,
} from "@/lib/omr-sheets";

export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const requestedSchoolId = String(searchParams.get("schoolId") || "").trim();

        const auth = await authenticateOmrRequest(req, requestedSchoolId || undefined);
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const schoolId = requestedSchoolId || auth.context.user.schoolId;
        const examinerProfileId = auth.context.user.examinerProfileId;
        const assignedSet = new Set(auth.context.user.assignedExamIds);

        const defaultGrading =
            (await (prisma as any).gradingSystem.findFirst({
                where: { schoolId, isDefault: true },
                include: { rules: { orderBy: { minScore: "desc" } } },
            })) ||
            (await (prisma as any).gradingSystem.findFirst({
                where: { schoolId },
                include: { rules: { orderBy: { minScore: "desc" } } },
            }));

        const gradeRules = (defaultGrading?.rules || []).map((r: any) => ({
            minScore: Number(r.minScore),
            maxScore: Number(r.maxScore),
            grade: String(r.grade),
            remark: r.remark ? String(r.remark) : undefined,
        }));

        const exams = await (prisma as any).omrExam.findMany({
            where: {
                schoolId,
                status: { in: ["PUBLISHED", "ACTIVE"] },
            },
            orderBy: { createdAt: "desc" },
            include: {
                subject: { select: { id: true, name: true, code: true } },
                class: { select: { id: true, name: true } },
                classArm: { select: { id: true, name: true } },
                examiner: { select: { id: true, firstName: true, lastName: true } },
                session: {
                    select: {
                        id: true,
                        name: true,
                        terms: { select: { id: true, name: true } },
                    },
                },
                packages: { orderBy: { version: "desc" }, take: 1 },
                _count: { select: { resultItems: true } },
            },
        });

        const enriched = await Promise.all(
            exams.map(async (exam: any) => {
                const studentWhere: any = { schoolId, classId: exam.classId };
                if (exam.classArmId) studentWhere.classArmId = exam.classArmId;

                const students = await (prisma as any).studentProfile.findMany({
                    where: studentWhere,
                    orderBy: [{ fullName: "asc" }],
                    select: {
                        id: true,
                        admissionNumber: true,
                        fullName: true,
                    },
                });

                const latestPkg = exam.packages?.[0] || null;
                const markingMode = normalizeMarkingMode(exam.markingMode);
                const periodLabels = resolveExamPeriodLabels(exam);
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
                const barcodeByStudentId = new Map<string, string>(
                    studentSheets.map((sheet: any) => [sheet.studentId, sheet.barcode])
                );

                const isAssignedToMe = Boolean(
                    examinerProfileId &&
                        (exam.examinerId === examinerProfileId || assignedSet.has(exam.id))
                );
                const assignmentScope = isAssignedToMe
                    ? "ASSIGNED_TO_YOU"
                    : !exam.examinerId
                      ? "OPEN_CAMPUS"
                      : "ASSIGNED_TO_OTHER";

                return {
                    id: exam.id,
                    examCode: exam.examCode,
                    title: exam.title,
                    status: exam.status,
                    markingMode,
                    assignmentScope,
                    isAssignedToMe,
                    assignedExaminerId: exam.examinerId || null,
                    assignedExaminerName: exam.examiner
                        ? `${exam.examiner.firstName} ${exam.examiner.lastName}`.trim()
                        : null,
                    sessionName: periodLabels.sessionName || null,
                    termName: periodLabels.termName || "First Term",
                    durationMinutes: exam.durationMinutes || 60,
                    subjectName: exam.subject?.name || "General",
                    subjectCode: exam.subject?.code || "GEN",
                    className: exam.class?.name || "Class",
                    classArmName: exam.classArm?.name || null,
                    totalQuestions: exam.totalQuestions,
                    optionsCount: exam.optionsCount,
                    totalMarks: exam.totalMarks,
                    passingScore: exam.passingScore,
                    scoringType: exam.scoringType,
                    negativeMarkValue: exam.negativeMarkValue,
                    multipleBubbleRule: exam.multipleBubbleRule,
                    unansweredRule: exam.unansweredRule,
                    answerKey: exam.answerKey || {},
                    layoutConfig: exam.layoutConfig || {},
                    gradeRules,
                    gradedSheetsCount: exam._count?.resultItems || 0,
                    packageVersion: latestPkg?.version || 1,
                    packageHash: latestPkg?.packageHash || "",
                    signature: latestPkg?.signature || "",
                    packageManifest: latestPkg?.manifestJson || null,
                    students: students.map((s: any) => ({
                        id: s.id,
                        admissionNumber: s.admissionNumber,
                        fullName: s.fullName,
                        ...(barcodeByStudentId.has(s.id)
                            ? { sheetBarcode: barcodeByStudentId.get(s.id) }
                            : {}),
                    })),
                };
            })
        );

        return NextResponse.json({
            exams: enriched,
            count: enriched.length,
        });
    } catch (error) {
        console.error("[Web OMR Exams] Error:", error);
        return NextResponse.json(
            { error: "Failed to fetch OMR examinations." },
            { status: 500 }
        );
    }
}
