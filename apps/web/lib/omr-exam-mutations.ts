import crypto from "crypto";
import {
    buildStandardSheetGeometry,
    chooseOmrGridColumns,
    MAX_OMR_QUESTIONS,
    OMR_FIDUCIAL_CENTERS_MM,
} from "@repo/omr-core";
import {
    ensureExamStudentSheets,
    normalizeMarkingMode,
    resolveExamPeriodLabels,
    type MarkingMode,
} from "@/lib/omr-sheets";

export class OmrExamMutationError extends Error {
    status: number;
    code: string;

    constructor(code: string, message: string, status = 400) {
        super(message);
        this.name = "OmrExamMutationError";
        this.code = code;
        this.status = status;
    }
}

export interface DuplicateOmrExamInput {
    title?: string;
    examCode?: string;
    classId?: string;
    classArmId?: string | null;
    subjectId?: string | null;
    autoCreateSubject?: boolean;
    sessionId?: string | null;
    termId?: string | null;
    termName?: string | null;
    examinerId?: string | null;
    totalQuestions?: number;
    optionsCount?: number;
    totalMarks?: number;
    passingScore?: number;
    durationMinutes?: number;
    scoringType?: string;
    negativeMarkValue?: number;
    multipleBubbleRule?: string;
    unansweredRule?: string;
    markingMode?: string;
    examDate?: string | null;
    examVenue?: string | null;
    instructions?: string | null;
    copyAnswerKey?: boolean;
    publishImmediately?: boolean;
}

export interface UpdateOmrExamDetailsInput {
    title?: string;
    examCode?: string;
    classId?: string;
    classArmId?: string | null;
    subjectId?: string | null;
    autoCreateSubject?: boolean;
    sessionId?: string | null;
    termId?: string | null;
    termName?: string | null;
    examinerId?: string | null;
    totalQuestions?: number;
    optionsCount?: number;
    totalMarks?: number;
    passingScore?: number;
    durationMinutes?: number;
    scoringType?: string;
    negativeMarkValue?: number;
    multipleBubbleRule?: string;
    unansweredRule?: string;
    markingMode?: string;
    examDate?: string | null;
    examVenue?: string | null;
    instructions?: string | null;
}

export function clampQuestionCount(raw: unknown, fallback = 50): number {
    const num = Number(raw);
    if (!Number.isFinite(num)) return fallback;
    if (num < 5 || num > MAX_OMR_QUESTIONS) {
        throw new OmrExamMutationError(
            "INVALID_QUESTIONS_RANGE",
            `Total questions must be between 5 and ${MAX_OMR_QUESTIONS}.`,
            400
        );
    }
    return Math.min(MAX_OMR_QUESTIONS, Math.max(5, Math.round(num)));
}

export function normalizeOptionsCount(raw: unknown, fallback = 4): 4 | 5 {
    const num = Number(raw);
    if (num === 5) return 5;
    if (num === 4) return 4;
    return fallback === 5 ? 5 : 4;
}

export function clampDurationMinutes(raw: unknown, fallback = 60): number {
    const num = Number(raw);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(600, Math.max(1, Math.round(num)));
}

export function buildLayoutConfigSnapshot(totalQuestions: number, optionsCount: 4 | 5) {
    const geo = buildStandardSheetGeometry({
        headerHeightMm: 34,
        totalQuestions,
        optionsCount,
    });
    return {
        paperSize: "A4",
        singlePage: true,
        maxQuestions: MAX_OMR_QUESTIONS,
        columns: chooseOmrGridColumns(totalQuestions, geo.availHeightPage1Mm, geo.minRowPitchMm),
        options: optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"],
        fiducialMarkers: true,
        fiducials: OMR_FIDUCIAL_CENTERS_MM,
        qrHeader: true,
    };
}

export function sanitizeAnswerKeyForShape(
    rawKey: unknown,
    totalQuestions: number,
    optionsCount: number
): Record<string, string[]> {
    if (!rawKey || typeof rawKey !== "object") return {};
    const validOptions = new Set(optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"]);
    const cleaned: Record<string, string[]> = {};
    for (let q = 1; q <= totalQuestions; q++) {
        const entry = (rawKey as Record<string, unknown>)[String(q)];
        if (!Array.isArray(entry)) continue;
        const filtered = entry
            .map((v) => String(v || "").trim().toUpperCase())
            .filter((v) => validOptions.has(v));
        if (filtered.length > 0) {
            cleaned[String(q)] = Array.from(new Set(filtered));
        }
    }
    return cleaned;
}

export function isAnswerKeyComplete(
    answerKey: Record<string, string[]>,
    totalQuestions: number
): boolean {
    for (let q = 1; q <= totalQuestions; q++) {
        const ans = answerKey[String(q)];
        if (!Array.isArray(ans) || ans.length === 0) return false;
    }
    return true;
}

export function buildSuggestedDuplicateTitle(sourceTitle: string): string {
    const trimmed = String(sourceTitle || "").trim() || "OMR Examination";
    if (/\(Batch\s*\d+\)$/i.test(trimmed)) {
        return trimmed.replace(/\(Batch\s*(\d+)\)$/i, (_, num) => `(Batch ${Number(num) + 1})`);
    }
    if (/\(Copy(?:\s*\d+)?\)$/i.test(trimmed)) {
        return trimmed.replace(/\(Copy(?:\s*(\d+))?\)$/i, (_, num) =>
            num ? `(Copy ${Number(num) + 1})` : "(Copy 2)"
        );
    }
    return `${trimmed} (Copy)`;
}

export function buildSuggestedDuplicateExamCode(sourceCode: string, batchIndex = 2): string {
    const cleaned = String(sourceCode || "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, "");
    const stripped = cleaned.replace(/-B\d+$/i, "");
    const suffix = `-B${Math.max(2, batchIndex)}`;
    const maxBase = Math.max(4, 24 - suffix.length);
    const base = stripped ? stripped.slice(0, maxBase) : `OMR-${new Date().getFullYear()}`;
    return `${base}${suffix}`;
}

export async function generateUniqueExamCode(
    db: any,
    schoolId: string,
    sourceCode: string
): Promise<string> {
    for (let idx = 2; idx <= 30; idx++) {
        const candidate = buildSuggestedDuplicateExamCode(sourceCode, idx);
        const existing = await db.omrExam.findFirst({
            where: { schoolId, examCode: { equals: candidate, mode: "insensitive" } },
            select: { id: true },
        });
        if (!existing) return candidate;
    }
    for (let attempt = 0; attempt < 15; attempt++) {
        const candidate = `OMR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const existing = await db.omrExam.findFirst({
            where: { schoolId, examCode: { equals: candidate, mode: "insensitive" } },
            select: { id: true },
        });
        if (!existing) return candidate;
    }
    return `OMR-${Date.now().toString().slice(-6)}`;
}

async function resolveOrCreateSubjectForTargetClass(params: {
    db: any;
    schoolId: string;
    sourceSubject: { id?: string; name: string; code?: string | null; category?: string | null } | null;
    targetClassId: string;
    preferredSubjectId?: string | null;
    autoCreateSubject?: boolean;
}): Promise<{ subjectId: string; subjectName: string; subjectAutoCreated: boolean }> {
    const { db, schoolId, sourceSubject, targetClassId, preferredSubjectId, autoCreateSubject = true } =
        params;

    const cleanPreferred = String(preferredSubjectId || "").trim();
    if (cleanPreferred) {
        const matchedPreferred = await db.subject.findFirst({
            where: {
                id: cleanPreferred,
                classId: targetClassId,
                class: { schoolId },
            },
            select: { id: true, name: true },
        });
        if (matchedPreferred) {
            return {
                subjectId: matchedPreferred.id,
                subjectName: matchedPreferred.name,
                subjectAutoCreated: false,
            };
        }
    }

    const sourceName = String(sourceSubject?.name || "").trim();
    const sourceCode = String(sourceSubject?.code || "").trim();
    if (sourceName || sourceCode) {
        const classSubjects = await db.subject.findMany({
            where: { classId: targetClassId, class: { schoolId } },
            select: { id: true, name: true, code: true, status: true },
            orderBy: { name: "asc" },
        });
        const byExactName = classSubjects.find(
            (s: any) => s.name.trim().toLowerCase() === sourceName.toLowerCase()
        );
        if (byExactName) {
            return {
                subjectId: byExactName.id,
                subjectName: byExactName.name,
                subjectAutoCreated: false,
            };
        }
        if (sourceCode) {
            const byCode = classSubjects.find(
                (s: any) => String(s.code || "").trim().toLowerCase() === sourceCode.toLowerCase()
            );
            if (byCode) {
                return {
                    subjectId: byCode.id,
                    subjectName: byCode.name,
                    subjectAutoCreated: false,
                };
            }
        }

        if (autoCreateSubject && sourceName) {
            const createdSubject = await db.subject.create({
                data: {
                    name: sourceName,
                    code: sourceCode || null,
                    category: String(sourceSubject?.category || "Core").trim() || "Core",
                    classId: targetClassId,
                    status: "ACTIVE",
                },
                select: { id: true, name: true },
            });
            return {
                subjectId: createdSubject.id,
                subjectName: createdSubject.name,
                subjectAutoCreated: true,
            };
        }
    }

    throw new OmrExamMutationError(
        "SUBJECT_REQUIRED",
        "No matching Subject found in the target class. Select a subject or enable automatic subject setup.",
        400
    );
}

export async function resolveAcademicPeriodForExam(
    db: any,
    schoolId: string,
    input: {
        sessionId?: string | null;
        termId?: string | null;
        termName?: string | null;
    }
): Promise<{
    sessionId: string | null;
    termId: string | null;
    termName: string;
}> {
    const cleanSessionId = String(input.sessionId || "").trim();
    const targetSession = cleanSessionId
        ? await db.academicSession.findFirst({
              where: { id: cleanSessionId, schoolId },
              include: { terms: { orderBy: [{ startDate: "asc" }] } },
          })
        : (await db.academicSession.findFirst({
              where: { schoolId, isActive: true },
              include: { terms: { orderBy: [{ startDate: "asc" }] } },
          })) ||
          (await db.academicSession.findFirst({
              where: { schoolId },
              orderBy: { createdAt: "desc" },
              include: { terms: { orderBy: [{ startDate: "asc" }] } },
          }));

    const cleanTermId = String(input.termId || "").trim();
    let matchedTerm = cleanTermId
        ? targetSession?.terms?.find((t: any) => t.id === cleanTermId) ||
          (await db.academicTerm.findFirst({
              where: { id: cleanTermId, schoolId },
          }))
        : null;

    if (!matchedTerm && targetSession?.terms?.length) {
        const cleanTermName = String(input.termName || "").trim().toLowerCase();
        matchedTerm =
            (cleanTermName
                ? targetSession.terms.find((t: any) => t.name.trim().toLowerCase() === cleanTermName)
                : null) ||
            targetSession.terms.find((t: any) => t.isActive) ||
            targetSession.terms[0] ||
            null;
    }

    return {
        sessionId: targetSession?.id || null,
        termId: matchedTerm?.id || null,
        termName: matchedTerm?.name || String(input.termName || "First Term").trim() || "First Term",
    };
}

function resolvePackageSigningSecret(): string {
    const configured =
        process.env.OMR_PACKAGE_SIGNING_KEY?.trim() ||
        process.env.PACKAGE_SIGNING_SECRET?.trim() ||
        process.env.NEXTAUTH_SECRET?.trim();
    if (configured) return configured;
    if (process.env.NODE_ENV === "production") {
        throw new Error(
            "Security configuration error: OMR_PACKAGE_SIGNING_KEY or NEXTAUTH_SECRET must be configured in production."
        );
    }
    return "genalpha-omr-ed25519-signing-key";
}

export async function publishOmrExamCore(db: any, schoolId: string, examId: string) {
    const exam = await db.omrExam.findFirst({
        where: { id: examId, schoolId },
        include: {
            subject: true,
            class: true,
            classArm: true,
            session: {
                select: {
                    id: true,
                    name: true,
                    terms: { select: { id: true, name: true } },
                },
            },
            packages: { orderBy: { version: "desc" }, take: 1 },
        },
    });

    if (!exam) {
        throw new OmrExamMutationError("NOT_FOUND", "OMR Exam not found.", 404);
    }

    const answerKey = (exam.answerKey || {}) as Record<string, string[]>;
    for (let q = 1; q <= exam.totalQuestions; q++) {
        const ans = answerKey[String(q)];
        if (!ans || ans.length === 0) {
            throw new OmrExamMutationError(
                "INCOMPLETE_ANSWER_KEY",
                `Question ${q} is missing a valid answer in the Answer Key.`,
                400
            );
        }
    }

    const studentWhere: any = { schoolId, classId: exam.classId };
    if (exam.classArmId) studentWhere.classArmId = exam.classArmId;

    const students = await db.studentProfile.findMany({
        where: studentWhere,
        orderBy: [{ fullName: "asc" }],
        select: {
            id: true,
            admissionNumber: true,
            fullName: true,
        },
    });

    const markingMode: MarkingMode = normalizeMarkingMode(exam.markingMode);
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
        roster: students.map((s: any) => ({
            studentId: s.id,
            admissionNumber: s.admissionNumber,
            fullName: s.fullName,
            ...(barcodeByStudentId.has(s.id) ? { sheetBarcode: barcodeByStudentId.get(s.id) } : {}),
        })),
    };

    const packageHash = crypto
        .createHash("sha256")
        .update(JSON.stringify(manifestPayload))
        .digest("hex");
    const signature = crypto
        .createHmac("sha256", resolvePackageSigningSecret())
        .update(packageHash)
        .digest("hex");

    const pkg = await db.$transaction(async (tx: any) => {
        await tx.omrExam.update({
            where: { id: examId },
            data: { status: "PUBLISHED" },
        });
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

    return {
        packageId: pkg.id,
        version: pkg.version,
        packageHash: pkg.packageHash,
    };
}

export async function duplicateOmrExamCore(
    db: any,
    schoolId: string,
    sourceExamId: string,
    input: DuplicateOmrExamInput,
    createdBy?: string | null
) {
    const source = await db.omrExam.findFirst({
        where: { id: sourceExamId, schoolId },
        include: {
            subject: { select: { id: true, name: true, code: true, category: true } },
        },
    });
    if (!source) {
        throw new OmrExamMutationError("NOT_FOUND", "Source OMR exam not found.", 404);
    }

    const title = String(input.title || buildSuggestedDuplicateTitle(source.title)).trim();
    if (!title) {
        throw new OmrExamMutationError("TITLE_REQUIRED", "Examination title is required.", 400);
    }

    const targetClassId = String(input.classId || source.classId || "").trim();
    if (!targetClassId) {
        throw new OmrExamMutationError("CLASS_REQUIRED", "Target class is required.", 400);
    }
    const targetClass = await db.class.findFirst({
        where: { id: targetClassId, schoolId },
        select: { id: true, name: true },
    });
    if (!targetClass) {
        throw new OmrExamMutationError("INVALID_CLASS", "Selected target class does not exist.", 400);
    }

    let targetClassArmId: string | null =
        input.classArmId !== undefined
            ? input.classArmId
                ? String(input.classArmId).trim()
                : null
            : targetClassId === source.classId
              ? source.classArmId || null
              : null;
    if (targetClassArmId) {
        const arm = await db.classArm.findFirst({
            where: { id: targetClassArmId, classId: targetClassId },
            select: { id: true },
        });
        if (!arm) targetClassArmId = null;
    }

    let examCode = String(input.examCode || "").trim().toUpperCase();
    if (!examCode) {
        examCode = await generateUniqueExamCode(db, schoolId, source.examCode);
    } else {
        const dup = await db.omrExam.findFirst({
            where: { schoolId, examCode: { equals: examCode, mode: "insensitive" } },
            select: { id: true },
        });
        if (dup) {
            throw new OmrExamMutationError(
                "DUPLICATE_EXAM_CODE",
                `Exam code ${examCode} is already in use.`,
                400
            );
        }
    }

    const totalQuestions = clampQuestionCount(input.totalQuestions, source.totalQuestions || 50);
    const optionsCount = normalizeOptionsCount(input.optionsCount, source.optionsCount || 4);
    const durationMinutes = clampDurationMinutes(
        input.durationMinutes,
        source.durationMinutes || 60
    );
    const totalMarks = Math.max(
        1,
        Number(input.totalMarks ?? source.totalMarks ?? 100) || 100
    );
    const passingScore = Math.min(
        100,
        Math.max(1, Number(input.passingScore ?? source.passingScore ?? 50) || 50)
    );
    const negativeMarkValue = Math.max(
        0,
        Number(input.negativeMarkValue ?? source.negativeMarkValue ?? 0) || 0
    );
    const markingMode = normalizeMarkingMode(input.markingMode ?? source.markingMode);

    const { subjectId, subjectName, subjectAutoCreated } =
        await resolveOrCreateSubjectForTargetClass({
            db,
            schoolId,
            sourceSubject: source.subject,
            targetClassId,
            preferredSubjectId: input.subjectId,
            autoCreateSubject: input.autoCreateSubject !== false,
        });

    const period = await resolveAcademicPeriodForExam(db, schoolId, {
        sessionId: input.sessionId !== undefined ? input.sessionId : source.sessionId,
        termId: input.termId !== undefined ? input.termId : source.termId,
        termName: input.termName !== undefined ? input.termName : source.termName,
    });

    const rawExaminerId =
        input.examinerId !== undefined ? input.examinerId : source.examinerId;
    let resolvedExaminerId: string | null = rawExaminerId ? String(rawExaminerId).trim() : null;
    if (resolvedExaminerId) {
        const examinerExists = await db.examinerProfile.findFirst({
            where: { id: resolvedExaminerId, schoolId },
            select: { id: true },
        });
        if (!examinerExists) resolvedExaminerId = null;
    }

    const shouldCopyKey = input.copyAnswerKey !== false;
    const clonedAnswerKey = shouldCopyKey
        ? sanitizeAnswerKeyForShape(source.answerKey, totalQuestions, optionsCount)
        : {};

    const created = await db.omrExam.create({
        data: {
            schoolId,
            title,
            examCode,
            status: "DRAFT",
            markingMode,
            classId: targetClassId,
            classArmId: targetClassArmId,
            subjectId,
            examinerId: resolvedExaminerId,
            sessionId: period.sessionId,
            termId: period.termId,
            termName: period.termName,
            totalQuestions,
            optionCount: optionsCount,
            optionsCount,
            templateType: source.templateType || "standard_a4",
            totalMarks,
            passingScore,
            passingPercentage: passingScore,
            marksPerQuestion: source.marksPerQuestion || 1.0,
            durationMinutes,
            scoringType: String(input.scoringType || source.scoringType || "EXACT_MATCH"),
            negativeMarking: negativeMarkValue,
            negativeMarkValue,
            multipleBubbleRule: String(
                input.multipleBubbleRule || source.multipleBubbleRule || "INVALIDATE"
            ),
            unansweredRule: String(input.unansweredRule || source.unansweredRule || "ZERO"),
            examDate:
                input.examDate !== undefined
                    ? input.examDate
                        ? new Date(input.examDate)
                        : null
                    : source.examDate || new Date(),
            examVenue:
                input.examVenue !== undefined
                    ? input.examVenue
                        ? String(input.examVenue).trim()
                        : null
                    : source.examVenue || null,
            instructions:
                input.instructions !== undefined
                    ? input.instructions
                        ? String(input.instructions).trim()
                        : null
                    : source.instructions || null,
            answerKey: clonedAnswerKey,
            layoutConfig: buildLayoutConfigSnapshot(totalQuestions, optionsCount),
            ...(createdBy ? { createdBy } : {}),
        },
    });

    if (markingMode === "AUTOMATIC") {
        await ensureExamStudentSheets({
            id: created.id,
            examCode,
            schoolId,
            classId: targetClassId,
            classArmId: targetClassArmId,
        });
    }

    let publishedPackage: { packageId: string; version: number; packageHash: string } | null = null;
    let publishSkippedReason: string | null = null;
    if (input.publishImmediately) {
        if (isAnswerKeyComplete(clonedAnswerKey, totalQuestions)) {
            publishedPackage = await publishOmrExamCore(db, schoolId, created.id);
        } else {
            publishSkippedReason =
                "Saved as Draft because some questions are still missing answers in the Answer Key.";
        }
    }

    return {
        exam: {
            ...created,
            status: publishedPackage ? "PUBLISHED" : "DRAFT",
        },
        subjectAutoCreated,
        targetClassName: targetClass.name,
        targetSubjectName: subjectName,
        publishedPackage,
        publishSkippedReason,
    };
}

export async function updateOmrExamDetailsCore(
    db: any,
    schoolId: string,
    examId: string,
    input: UpdateOmrExamDetailsInput
) {
    const existing = await db.omrExam.findFirst({
        where: { id: examId, schoolId },
        include: {
            subject: { select: { id: true, name: true, code: true, category: true } },
            _count: { select: { resultItems: true, studentSheets: true, packages: true } },
        },
    });
    if (!existing) {
        throw new OmrExamMutationError("NOT_FOUND", "OMR Exam not found.", 404);
    }

    const resultsCount = existing._count?.resultItems || 0;
    const issuedSheetsCount = existing._count?.studentSheets || 0;

    const nextTitle =
        input.title !== undefined ? String(input.title).trim() : String(existing.title);
    if (!nextTitle) {
        throw new OmrExamMutationError("TITLE_REQUIRED", "Examination title cannot be empty.", 400);
    }

    const nextExamCode =
        input.examCode !== undefined
            ? String(input.examCode).trim().toUpperCase()
            : String(existing.examCode).trim().toUpperCase();
    if (!nextExamCode) {
        throw new OmrExamMutationError("CODE_REQUIRED", "Exam code cannot be empty.", 400);
    }

    const nextClassId =
        input.classId !== undefined ? String(input.classId).trim() : existing.classId;
    const targetClass = await db.class.findFirst({
        where: { id: nextClassId, schoolId },
        select: { id: true, name: true },
    });
    if (!targetClass) {
        throw new OmrExamMutationError("INVALID_CLASS", "Selected class does not exist.", 400);
    }

    let nextClassArmId: string | null =
        input.classArmId !== undefined
            ? input.classArmId
                ? String(input.classArmId).trim()
                : null
            : nextClassId === existing.classId
              ? existing.classArmId || null
              : null;
    if (nextClassArmId) {
        const arm = await db.classArm.findFirst({
            where: { id: nextClassArmId, classId: nextClassId },
            select: { id: true },
        });
        if (!arm) nextClassArmId = null;
    }

    const nextTotalQuestions =
        input.totalQuestions !== undefined
            ? clampQuestionCount(input.totalQuestions, existing.totalQuestions)
            : existing.totalQuestions;
    const nextOptionsCount =
        input.optionsCount !== undefined
            ? normalizeOptionsCount(input.optionsCount, existing.optionsCount)
            : normalizeOptionsCount(existing.optionsCount, 4);

    const classChanged = nextClassId !== existing.classId;
    const armChanged = (nextClassArmId || null) !== (existing.classArmId || null);
    const codeChanged = nextExamCode.toUpperCase() !== String(existing.examCode).toUpperCase();
    const questionsChanged = nextTotalQuestions !== existing.totalQuestions;
    const optionsChanged = nextOptionsCount !== existing.optionsCount;
    const structuralSheetChanged =
        classChanged || armChanged || codeChanged || questionsChanged || optionsChanged;

    if (resultsCount > 0 && structuralSheetChanged) {
        throw new OmrExamMutationError(
            "STRUCTURAL_EDIT_LOCKED",
            "Cannot change Class, Arm, Exam Code, Question count, or Choices after sheets have been graded. Use Duplicate Exam to create a batch for another class.",
            400
        );
    }

    if (codeChanged) {
        const codeDup = await db.omrExam.findFirst({
            where: {
                schoolId,
                examCode: { equals: nextExamCode, mode: "insensitive" },
                NOT: { id: examId },
            },
            select: { id: true },
        });
        if (codeDup) {
            throw new OmrExamMutationError(
                "DUPLICATE_EXAM_CODE",
                `Exam code ${nextExamCode} is already used by another exam.`,
                400
            );
        }
    }

    let subjectId = existing.subjectId;
    let subjectAutoCreated = false;
    if (classChanged || (input.subjectId && input.subjectId !== existing.subjectId)) {
        const resolvedSub = await resolveOrCreateSubjectForTargetClass({
            db,
            schoolId,
            sourceSubject: existing.subject,
            targetClassId: nextClassId,
            preferredSubjectId: input.subjectId,
            autoCreateSubject: input.autoCreateSubject !== false,
        });
        subjectId = resolvedSub.subjectId;
        subjectAutoCreated = resolvedSub.subjectAutoCreated;
    }

    const nextMarkingMode: MarkingMode =
        input.markingMode !== undefined
            ? normalizeMarkingMode(input.markingMode)
            : normalizeMarkingMode(existing.markingMode);
    const markingModeChanged = nextMarkingMode !== normalizeMarkingMode(existing.markingMode);

    const period =
        input.sessionId !== undefined || input.termId !== undefined || input.termName !== undefined
            ? await resolveAcademicPeriodForExam(db, schoolId, {
                  sessionId: input.sessionId !== undefined ? input.sessionId : existing.sessionId,
                  termId: input.termId !== undefined ? input.termId : existing.termId,
                  termName: input.termName !== undefined ? input.termName : existing.termName,
              })
            : {
                  sessionId: existing.sessionId,
                  termId: existing.termId,
                  termName: existing.termName,
              };

    const nextDurationMinutes =
        input.durationMinutes !== undefined
            ? clampDurationMinutes(input.durationMinutes, existing.durationMinutes || 60)
            : existing.durationMinutes;
    const nextTotalMarks =
        input.totalMarks !== undefined
            ? Math.max(1, Number(input.totalMarks) || 100)
            : existing.totalMarks;
    const nextPassingScore =
        input.passingScore !== undefined
            ? Math.min(100, Math.max(1, Number(input.passingScore) || 50))
            : existing.passingScore;
    const nextNegativeMark =
        input.negativeMarkValue !== undefined
            ? Math.max(0, Number(input.negativeMarkValue) || 0)
            : existing.negativeMarkValue;

    let nextExaminerId: string | null =
        input.examinerId !== undefined
            ? input.examinerId
                ? String(input.examinerId).trim()
                : null
            : existing.examinerId;
    if (nextExaminerId) {
        const examinerOk = await db.examinerProfile.findFirst({
            where: { id: nextExaminerId, schoolId },
            select: { id: true },
        });
        if (!examinerOk) nextExaminerId = null;
    }

    const updatedAnswerKey =
        questionsChanged || optionsChanged
            ? sanitizeAnswerKeyForShape(existing.answerKey, nextTotalQuestions, nextOptionsCount)
            : ((existing.answerKey || {}) as Record<string, string[]>);

    let nextStatus = existing.status;
    let movedToDraftReason: string | null = null;
    if (
        existing.status === "PUBLISHED" &&
        (questionsChanged || optionsChanged) &&
        !isAnswerKeyComplete(updatedAnswerKey, nextTotalQuestions)
    ) {
        nextStatus = "DRAFT";
        movedToDraftReason =
            "Moved back to Draft because question/choice count changed and the Answer Key needs review before re-publishing.";
    }

    await db.omrExam.update({
        where: { id: examId },
        data: {
            title: nextTitle,
            examCode: nextExamCode,
            status: nextStatus,
            markingMode: nextMarkingMode,
            classId: nextClassId,
            classArmId: nextClassArmId,
            subjectId,
            examinerId: nextExaminerId,
            sessionId: period.sessionId,
            termId: period.termId,
            termName: period.termName,
            totalQuestions: nextTotalQuestions,
            optionCount: nextOptionsCount,
            optionsCount: nextOptionsCount,
            totalMarks: nextTotalMarks,
            passingScore: nextPassingScore,
            passingPercentage: nextPassingScore,
            durationMinutes: nextDurationMinutes,
            scoringType: String(input.scoringType ?? existing.scoringType ?? "EXACT_MATCH"),
            negativeMarking: nextNegativeMark,
            negativeMarkValue: nextNegativeMark,
            multipleBubbleRule: String(
                input.multipleBubbleRule ?? existing.multipleBubbleRule ?? "INVALIDATE"
            ),
            unansweredRule: String(input.unansweredRule ?? existing.unansweredRule ?? "ZERO"),
            examDate:
                input.examDate !== undefined
                    ? input.examDate
                        ? new Date(input.examDate)
                        : null
                    : existing.examDate,
            examVenue:
                input.examVenue !== undefined
                    ? input.examVenue
                        ? String(input.examVenue).trim()
                        : null
                    : existing.examVenue,
            instructions:
                input.instructions !== undefined
                    ? input.instructions
                        ? String(input.instructions).trim()
                        : null
                    : existing.instructions,
            ...(questionsChanged || optionsChanged
                ? {
                      answerKey: updatedAnswerKey,
                      layoutConfig: buildLayoutConfigSnapshot(nextTotalQuestions, nextOptionsCount),
                  }
                : {}),
        },
    });

    // Clear stale ungraded barcodes if class, arm, or examCode changed before grading started
    if ((classChanged || armChanged || codeChanged) && resultsCount === 0 && issuedSheetsCount > 0) {
        await db.omrStudentSheet.deleteMany({
            where: {
                examId,
                schoolId,
                status: { not: "GRADED" },
            },
        });
    }

    if (nextMarkingMode === "AUTOMATIC" && (classChanged || armChanged || codeChanged || markingModeChanged)) {
        await ensureExamStudentSheets({
            id: examId,
            examCode: nextExamCode,
            schoolId,
            classId: nextClassId,
            classArmId: nextClassArmId,
        });
    }

    let republishedPackage: { packageId: string; version: number; packageHash: string } | null = null;
    if (nextStatus === "PUBLISHED" && isAnswerKeyComplete(updatedAnswerKey, nextTotalQuestions)) {
        republishedPackage = await publishOmrExamCore(db, schoolId, examId);
    }

    return {
        examId,
        status: nextStatus,
        subjectAutoCreated,
        republishedPackage,
        movedToDraftReason,
        reprintRecommended:
            (classChanged || armChanged || codeChanged || questionsChanged || optionsChanged || markingModeChanged) &&
            (issuedSheetsCount > 0 || existing.status === "PUBLISHED"),
    };
}

export async function copyOmrExamAnswerKeyCore(
    db: any,
    schoolId: string,
    targetExamId: string,
    sourceExamId: string
) {
    if (targetExamId === sourceExamId) {
        throw new OmrExamMutationError("SAME_EXAM", "Select a different source exam.", 400);
    }
    const [target, source] = await Promise.all([
        db.omrExam.findFirst({
            where: { id: targetExamId, schoolId },
            select: { id: true, totalQuestions: true, optionsCount: true, status: true },
        }),
        db.omrExam.findFirst({
            where: { id: sourceExamId, schoolId },
            select: {
                id: true,
                title: true,
                examCode: true,
                totalQuestions: true,
                optionsCount: true,
                answerKey: true,
            },
        }),
    ]);

    if (!target || !source) {
        throw new OmrExamMutationError("NOT_FOUND", "Exam not found.", 404);
    }

    const copiedKey = sanitizeAnswerKeyForShape(
        source.answerKey,
        target.totalQuestions,
        target.optionsCount
    );
    const copiedCount = Object.keys(copiedKey).length;
    if (copiedCount === 0) {
        throw new OmrExamMutationError(
            "EMPTY_SOURCE_KEY",
            `"${source.title}" has no configured answers matching this exam's questions/options.`,
            400
        );
    }

    await db.omrExam.update({
        where: { id: targetExamId },
        data: { answerKey: copiedKey },
    });

    let republishedPackage: { packageId: string; version: number; packageHash: string } | null = null;
    if (target.status === "PUBLISHED" && isAnswerKeyComplete(copiedKey, target.totalQuestions)) {
        republishedPackage = await publishOmrExamCore(db, schoolId, targetExamId);
    }

    return {
        answerKey: copiedKey,
        copiedCount,
        totalQuestions: target.totalQuestions,
        sourceTitle: source.title,
        sourceExamCode: source.examCode,
        republishedPackage,
    };
}

