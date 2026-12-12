import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import {
    countConfiguredAnswerKeyQuestions,
    requireCampusPortalAuth,
} from "@/lib/omr-portal-helpers";
import {
    ensureExamStudentSheets,
    normalizeMarkingMode,
    resolveExamPeriodLabels,
} from "@/lib/omr-sheets";
import {
    buildStandardSheetGeometry,
    chooseOmrGridColumns,
    MAX_OMR_QUESTIONS,
} from "@repo/omr-core";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;

        const [exams, classes, subjects, examiners, sessions] = await Promise.all([
            (db as any).omrExam.findMany({
                where: { schoolId },
                orderBy: { createdAt: "desc" },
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
                    packages: {
                        orderBy: { version: "desc" },
                        take: 1,
                        select: { version: true },
                    },
                    _count: { select: { resultItems: true, studentSheets: true } },
                },
            }),
            db.class.findMany({
                where: { schoolId, status: "ACTIVE" },
                orderBy: { name: "asc" },
                include: { arms: { orderBy: { name: "asc" } } },
            }),
            db.subject.findMany({
                where: { class: { schoolId }, status: "ACTIVE" },
                orderBy: { name: "asc" },
                select: { id: true, name: true, code: true, classId: true, classArmId: true },
            }),
            (db as any).examinerProfile.findMany({
                where: { schoolId },
                include: { user: { select: { name: true, isActive: true } } },
                orderBy: { createdAt: "desc" },
            }),
            db.academicSession.findMany({
                where: { schoolId },
                orderBy: { createdAt: "desc" },
                include: { terms: { orderBy: { startDate: "asc" } } },
            }),
        ]);

        return omrJson({
            success: true,
            exams: exams.map((e: any) => {
                const { sessionName, termName } = resolveExamPeriodLabels(e);
                const keyCount = countConfiguredAnswerKeyQuestions(e.answerKey, e.totalQuestions);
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
                classes: classes.map((c) => ({
                    id: c.id,
                    name: c.name,
                    arms: c.arms.map((a) => ({ id: a.id, name: a.name })),
                })),
                subjects,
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
        });
    } catch (error) {
        console.error("[Admin Exams GET] Error:", error);
        return omrJson({ error: "Failed to load OMR exams." }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;

        const body = await req.json();
        const title = String(body?.title || "").trim();
        const classId = String(body?.classId || "").trim();
        const subjectId = String(body?.subjectId || "").trim();
        if (!title || !classId || !subjectId) {
            return omrJson({ error: "Title, class, and subject are required." }, { status: 400 });
        }

        const reqQuestions = Number(body?.totalQuestions) || 50;
        if (reqQuestions < 5 || reqQuestions > MAX_OMR_QUESTIONS) {
            return omrJson(
                { error: `Total questions must be between 5 and ${MAX_OMR_QUESTIONS}.` },
                { status: 400 }
            );
        }

        const totalQuestions = Math.min(MAX_OMR_QUESTIONS, Math.max(5, Math.round(reqQuestions)));
        const optionsCount = [4, 5].includes(Number(body?.optionsCount)) ? Number(body.optionsCount) : 4;
        const durationMinutes = Math.min(600, Math.max(1, Math.round(Number(body?.durationMinutes) || 60)));

        let examCode = String(body?.examCode || "").trim().toUpperCase();
        if (!examCode) {
            examCode = `OMR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        }
        const dup = await (db as any).omrExam.findFirst({
            where: { schoolId, examCode: { equals: examCode, mode: "insensitive" } },
        });
        if (dup) return omrJson({ error: `Exam code ${examCode} is already in use.` }, { status: 400 });

        const targetSession = body?.sessionId
            ? await db.academicSession.findFirst({
                  where: { id: body.sessionId, schoolId },
                  include: { terms: { orderBy: { startDate: "asc" } } },
              })
            : (await db.academicSession.findFirst({
                  where: { schoolId, isActive: true },
                  include: { terms: { orderBy: { startDate: "asc" } } },
              })) ||
              (await db.academicSession.findFirst({
                  where: { schoolId },
                  orderBy: { createdAt: "desc" },
                  include: { terms: { orderBy: { startDate: "asc" } } },
              }));

        let matchedTerm = body?.termId
            ? targetSession?.terms.find((t) => t.id === body.termId) ||
              (await db.academicTerm.findFirst({ where: { id: body.termId, schoolId } }))
            : null;
        if (!matchedTerm && targetSession?.terms.length) {
            matchedTerm =
                targetSession.terms.find((t) => t.isActive) || targetSession.terms[0] || null;
        }

        const geo = buildStandardSheetGeometry({
            headerHeightMm: 34,
            totalQuestions,
            optionsCount,
        });

        const resolvedMarkingMode = normalizeMarkingMode(body?.markingMode);
        const created = await (db as any).omrExam.create({
            data: {
                schoolId,
                title,
                examCode,
                status: "DRAFT",
                markingMode: resolvedMarkingMode,
                classId,
                classArmId: body?.classArmId || null,
                subjectId,
                examinerId: body?.examinerId || null,
                sessionId: targetSession?.id || null,
                termId: matchedTerm?.id || null,
                termName: matchedTerm?.name || String(body?.termName || "First Term"),
                totalQuestions,
                optionCount: optionsCount,
                optionsCount,
                totalMarks: Number(body?.totalMarks) || 100,
                passingScore: Number(body?.passingScore) || 50,
                durationMinutes,
                scoringType: String(body?.scoringType || "EXACT_MATCH"),
                negativeMarkValue: Number(body?.negativeMarkValue) || 0,
                multipleBubbleRule: String(body?.multipleBubbleRule || "INVALIDATE"),
                unansweredRule: String(body?.unansweredRule || "ZERO"),
                examDate: body?.examDate ? new Date(body.examDate) : new Date(),
                answerKey: {},
                layoutConfig: {
                    paperSize: "A4",
                    singlePage: true,
                    maxQuestions: MAX_OMR_QUESTIONS,
                    columns: chooseOmrGridColumns(
                        totalQuestions,
                        geo.availHeightPage1Mm,
                        geo.minRowPitchMm
                    ),
                    options: optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"],
                    fiducialMarkers: true,
                    qrHeader: true,
                },
            },
        });

        if (resolvedMarkingMode === "AUTOMATIC") {
            await ensureExamStudentSheets({
                id: created.id,
                examCode,
                schoolId,
                classId,
                classArmId: body?.classArmId || null,
            });
        }

        return omrJson({ success: true, exam: created }, { status: 201 });
    } catch (error) {
        console.error("[Admin Exams POST] Error:", error);
        return omrJson({ error: "Failed to create OMR exam." }, { status: 500 });
    }
}
