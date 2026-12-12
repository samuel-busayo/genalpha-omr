import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockEnsureExamStudentSheets } = vi.hoisted(() => ({
    mockEnsureExamStudentSheets: vi.fn(async () => []),
}));

vi.mock("@/lib/omr-sheets", () => ({
    normalizeMarkingMode: (mode?: string | null) =>
        mode?.toUpperCase() === "AUTOMATIC" ? "AUTOMATIC" : "MANUAL",
    resolveExamPeriodLabels: (exam: {
        termId?: string | null;
        termName?: string | null;
        session?: {
            name?: string | null;
            terms?: Array<{ id: string; name: string }> | null;
        } | null;
    }) => {
        const sessionName = (exam.session?.name || "").trim();
        const matchedTermName = exam.termId
            ? exam.session?.terms?.find((t) => t.id === exam.termId)?.name
            : undefined;
        const termName = (matchedTermName || exam.termName || "").trim();
        return { sessionName, termName };
    },
    ensureExamStudentSheets: mockEnsureExamStudentSheets,
}));

import {
    OmrExamMutationError,
    buildSuggestedDuplicateExamCode,
    buildSuggestedDuplicateTitle,
    clampDurationMinutes,
    clampQuestionCount,
    copyOmrExamAnswerKeyCore,
    duplicateOmrExamCore,
    isAnswerKeyComplete,
    normalizeOptionsCount,
    sanitizeAnswerKeyForShape,
    updateOmrExamDetailsCore,
} from "../omr-exam-mutations";

function buildCompleteKey(totalQuestions: number, choice = "A"): Record<string, string[]> {
    const key: Record<string, string[]> = {};
    for (let q = 1; q <= totalQuestions; q++) {
        key[String(q)] = [choice];
    }
    return key;
}

describe("omr-exam-mutations pure helpers", () => {
    it("formats duplicate titles cleanly across initial copies and numbered batches", () => {
        expect(buildSuggestedDuplicateTitle("Entrance Mathematics")).toBe(
            "Entrance Mathematics (Copy)"
        );
        expect(buildSuggestedDuplicateTitle("Entrance Mathematics (Copy)")).toBe(
            "Entrance Mathematics (Copy 2)"
        );
        expect(buildSuggestedDuplicateTitle("Entrance Mathematics (Copy 2)")).toBe(
            "Entrance Mathematics (Copy 3)"
        );
        expect(buildSuggestedDuplicateTitle("Entrance Mathematics (Batch 2)")).toBe(
            "Entrance Mathematics (Batch 3)"
        );
    });

    it("formats duplicate exam codes with batch suffixes under 24 characters", () => {
        expect(buildSuggestedDuplicateExamCode("ent-2026")).toBe("ENT-2026-B2");
        expect(buildSuggestedDuplicateExamCode("ENT-2026-B2", 3)).toBe("ENT-2026-B3");
        const longCode = buildSuggestedDuplicateExamCode("VERY-LONG-EXAM-CODE-123456789", 2);
        expect(longCode.length).toBeLessThanOrEqual(24);
        expect(longCode.endsWith("-B2")).toBe(true);
    });

    it("sanitizes answer keys against target question count and option count", () => {
        const sanitized = sanitizeAnswerKeyForShape(
            {
                "1": ["a", "A", "E"],
                "2": ["b"],
                "6": ["C"],
            },
            5,
            4
        );
        expect(sanitized).toEqual({
            "1": ["A"],
            "2": ["B"],
        });
        expect(isAnswerKeyComplete(buildCompleteKey(5, "C"), 5)).toBe(true);
        expect(isAnswerKeyComplete(sanitized, 5)).toBe(false);
    });

    it("validates question range, options count, and duration clamping", () => {
        expect(clampQuestionCount(25)).toBe(25);
        expect(() => clampQuestionCount(3)).toThrowError(OmrExamMutationError);
        expect(() => clampQuestionCount(999)).toThrowError(OmrExamMutationError);
        expect(normalizeOptionsCount(5)).toBe(5);
        expect(normalizeOptionsCount(3, 4)).toBe(4);
        expect(clampDurationMinutes(0)).toBe(1);
        expect(clampDurationMinutes(999)).toBe(600);
    });
});

describe("duplicateOmrExamCore", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    function createMockDb(options?: {
        existingTargetSubject?: { id: string; name: string; code: string | null } | null;
        sourceStatus?: string;
        sourceAnswerKey?: Record<string, string[]>;
        sourceMarkingMode?: string;
    }) {
        const sourceExam = {
            id: "exam-day1",
            schoolId: "school-1",
            title: "Entrance Exam 2026",
            examCode: "ENT-2026",
            status: options?.sourceStatus ?? "PUBLISHED",
            markingMode: options?.sourceMarkingMode ?? "AUTOMATIC",
            classId: "class-1",
            classArmId: null,
            subjectId: "subj-math-1",
            examinerId: "examiner-1",
            sessionId: "sess-1",
            termId: "term-1",
            termName: "First Term",
            totalQuestions: 10,
            optionsCount: 4,
            templateType: "standard_a4",
            totalMarks: 100,
            passingScore: 50,
            marksPerQuestion: 1,
            durationMinutes: 45,
            scoringType: "EXACT_MATCH",
            negativeMarkValue: 0,
            multipleBubbleRule: "INVALIDATE",
            unansweredRule: "ZERO",
            examDate: new Date("2026-10-01T09:00:00Z"),
            examVenue: "Hall A",
            instructions: "Shade cleanly.",
            answerKey: options?.sourceAnswerKey ?? buildCompleteKey(10, "B"),
            subject: { id: "subj-math-1", name: "Mathematics", code: "MTH", category: "Core" },
        };

        let createdExamRecord: any = null;
        const createdSubjectCalls: any[] = [];
        const createdPackages: any[] = [];

        const db: any = {
            omrExam: {
                findFirst: vi.fn(async ({ where }: any) => {
                    if (where?.id === "exam-day1") return sourceExam;
                    if (createdExamRecord && where?.id === createdExamRecord.id) {
                        return {
                            ...createdExamRecord,
                            subject: options?.existingTargetSubject ?? {
                                id: "subj-math-2",
                                name: "Mathematics",
                                code: "MTH",
                            },
                            class: { id: createdExamRecord.classId, name: "Batch 2 Class" },
                            classArm: null,
                            session: {
                                id: "sess-1",
                                name: "2026/2027",
                                terms: [{ id: "term-1", name: "First Term" }],
                            },
                            packages: [],
                        };
                    }
                    return null;
                }),
                create: vi.fn(async ({ data }: any) => {
                    createdExamRecord = { id: "exam-day2", ...data };
                    return createdExamRecord;
                }),
                update: vi.fn(async ({ where, data }: any) => {
                    if (createdExamRecord && where?.id === createdExamRecord.id) {
                        createdExamRecord = { ...createdExamRecord, ...data };
                    }
                    return createdExamRecord;
                }),
            },
            class: {
                findFirst: vi.fn(async ({ where }: any) =>
                    where?.id === "class-2" ? { id: "class-2", name: "Batch 2 Class" } : null
                ),
            },
            classArm: {
                findFirst: vi.fn(async () => null),
            },
            subject: {
                findFirst: vi.fn(async () => null),
                findMany: vi.fn(async () =>
                    options?.existingTargetSubject ? [options.existingTargetSubject] : []
                ),
                create: vi.fn(async ({ data }: any) => {
                    createdSubjectCalls.push(data);
                    return { id: "subj-math-2", name: data.name };
                }),
            },
            academicSession: {
                findFirst: vi.fn(async () => ({
                    id: "sess-1",
                    name: "2026/2027",
                    terms: [{ id: "term-1", name: "First Term" }],
                })),
            },
            examinerProfile: {
                findFirst: vi.fn(async ({ where }: any) =>
                    where?.id === "examiner-1" ? { id: "examiner-1" } : null
                ),
            },
            studentProfile: {
                findMany: vi.fn(async () => [
                    { id: "stu-2a", admissionNumber: "ADM-201", fullName: "Adaeze Obi" },
                ]),
            },
            examPackage: {
                create: vi.fn(async ({ data }: any) => {
                    const rec = { id: `pkg-${createdPackages.length + 1}`, ...data };
                    createdPackages.push(rec);
                    return rec;
                }),
            },
            omrRenderJob: {
                create: vi.fn(async () => ({ id: "render-1" })),
            },
        };
        db.$transaction = vi.fn(async (fn: any) => fn(db));

        return { db, createdSubjectCalls, createdPackages };
    }

    it("auto-creates matching Subject in Target Class 2 when missing and generates automatic sheets", async () => {
        const { db, createdSubjectCalls } = createMockDb({ existingTargetSubject: null });

        const result = await duplicateOmrExamCore(
            db,
            "school-1",
            "exam-day1",
            {
                title: "Entrance Exam Day 2",
                classId: "class-2",
                examVenue: "Hall B",
            },
            "admin-1"
        );

        expect(result.subjectAutoCreated).toBe(true);
        expect(result.targetClassName).toBe("Batch 2 Class");
        expect(result.targetSubjectName).toBe("Mathematics");
        expect(result.exam.examCode).toBe("ENT-2026-B2");
        expect(result.exam.status).toBe("DRAFT");
        expect(createdSubjectCalls).toHaveLength(1);
        expect(createdSubjectCalls[0]).toMatchObject({
            name: "Mathematics",
            code: "MTH",
            classId: "class-2",
            status: "ACTIVE",
        });
        expect(mockEnsureExamStudentSheets).toHaveBeenCalledWith(
            expect.objectContaining({
                id: "exam-day2",
                examCode: "ENT-2026-B2",
                classId: "class-2",
            })
        );
    });

    it("reuses existing matching Subject in Target Class 2 and publishes immediately when answer key is complete", async () => {
        const { db, createdSubjectCalls, createdPackages } = createMockDb({
            existingTargetSubject: { id: "subj-existing-2", name: "mathematics", code: "MTH" },
        });

        const result = await duplicateOmrExamCore(db, "school-1", "exam-day1", {
            classId: "class-2",
            publishImmediately: true,
        });

        expect(result.subjectAutoCreated).toBe(false);
        expect(createdSubjectCalls).toHaveLength(0);
        expect(result.exam.status).toBe("PUBLISHED");
        expect(result.publishedPackage).toMatchObject({
            packageId: "pkg-1",
            version: 1,
        });
        expect(createdPackages).toHaveLength(1);
    });

    it("keeps duplicated exam as DRAFT when publishImmediately is set but answer key is incomplete", async () => {
        const { db, createdPackages } = createMockDb({
            sourceAnswerKey: { "1": ["A"], "2": ["B"] },
        });

        const result = await duplicateOmrExamCore(db, "school-1", "exam-day1", {
            classId: "class-2",
            publishImmediately: true,
        });

        expect(result.exam.status).toBe("DRAFT");
        expect(result.publishedPackage).toBeNull();
        expect(result.publishSkippedReason).toMatch(/Draft/i);
        expect(createdPackages).toHaveLength(0);
    });
});

describe("updateOmrExamDetailsCore & copyOmrExamAnswerKeyCore", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    function buildEditDb(opts: { resultsCount: number; status?: string; totalQuestions?: number }) {
        const existing: any = {
            id: "exam-1",
            schoolId: "school-1",
            title: "Entrance Exam",
            examCode: "ENT-2026",
            status: opts.status ?? "PUBLISHED",
            markingMode: "AUTOMATIC",
            classId: "class-1",
            classArmId: null,
            subjectId: "subj-1",
            examinerId: "ex-1",
            sessionId: "sess-1",
            termId: "term-1",
            termName: "First Term",
            totalQuestions: opts.totalQuestions ?? 10,
            optionsCount: 4,
            totalMarks: 100,
            passingScore: 50,
            durationMinutes: 60,
            scoringType: "EXACT_MATCH",
            negativeMarkValue: 0,
            multipleBubbleRule: "INVALIDATE",
            unansweredRule: "ZERO",
            examDate: new Date("2026-10-01T09:00:00Z"),
            examVenue: "Hall A",
            instructions: "Shade cleanly.",
            answerKey: buildCompleteKey(opts.totalQuestions ?? 10, "C"),
            subject: { id: "subj-1", name: "English", code: "ENG", category: "Core" },
            _count: {
                resultItems: opts.resultsCount,
                studentSheets: 5,
                packages: 1,
            },
        };

        const deletedSheetsWhere: any[] = [];
        const createdPackages: any[] = [];

        const db: any = {
            omrExam: {
                findFirst: vi.fn(async ({ where }: any) => {
                    if (where?.NOT) return null;
                    if (where?.id === "exam-1") {
                        return {
                            ...existing,
                            class: { id: existing.classId, name: "Class" },
                            classArm: null,
                            session: {
                                id: "sess-1",
                                name: "2026/2027",
                                terms: [{ id: "term-1", name: "First Term" }],
                            },
                            packages: [{ version: 1 }],
                        };
                    }
                    if (where?.id === "exam-source") {
                        return {
                            id: "exam-source",
                            title: "Source Exam",
                            examCode: "SRC-1",
                            totalQuestions: 10,
                            optionsCount: 4,
                            answerKey: buildCompleteKey(10, "D"),
                        };
                    }
                    return null;
                }),
                update: vi.fn(async ({ data }: any) => {
                    Object.assign(existing, data);
                    return existing;
                }),
            },
            class: {
                findFirst: vi.fn(async ({ where }: any) => ({ id: where.id, name: where.id })),
            },
            classArm: { findFirst: vi.fn(async () => null) },
            subject: {
                findFirst: vi.fn(async () => null),
                findMany: vi.fn(async () => []),
                create: vi.fn(async ({ data }: any) => ({ id: "subj-2", name: data.name })),
            },
            examinerProfile: {
                findFirst: vi.fn(async ({ where }: any) => ({ id: where.id })),
            },
            studentProfile: {
                findMany: vi.fn(async () => []),
            },
            omrStudentSheet: {
                deleteMany: vi.fn(async (args: any) => {
                    deletedSheetsWhere.push(args.where);
                    return { count: 5 };
                }),
            },
            examPackage: {
                create: vi.fn(async ({ data }: any) => {
                    const pkg = { id: `pkg-v${data.version}`, ...data };
                    createdPackages.push(pkg);
                    return pkg;
                }),
            },
            omrRenderJob: {
                create: vi.fn(async () => ({ id: "render-1" })),
            },
        };
        db.$transaction = vi.fn(async (fn: any) => fn(db));

        return { db, existing, deletedSheetsWhere, createdPackages };
    }

    it("locks structural changes once graded results exist while allowing metadata edits", async () => {
        const { db } = buildEditDb({ resultsCount: 4 });

        await expect(
            updateOmrExamDetailsCore(db, "school-1", "exam-1", {
                classId: "class-2",
            })
        ).rejects.toMatchObject({
            code: "STRUCTURAL_EDIT_LOCKED",
        });

        const safeRes = await updateOmrExamDetailsCore(db, "school-1", "exam-1", {
            title: "Entrance Exam (Revised Timing)",
            durationMinutes: 75,
            examVenue: "Main Hall",
        });

        expect(safeRes.examId).toBe("exam-1");
        expect(safeRes.reprintRecommended).toBe(false);
    });

    it("clears stale ungraded sheets, regenerates sheets, and re-signs published package on pre-grading class swap", async () => {
        const { db, deletedSheetsWhere, createdPackages } = buildEditDb({
            resultsCount: 0,
            status: "PUBLISHED",
        });

        const res = await updateOmrExamDetailsCore(db, "school-1", "exam-1", {
            classId: "class-2",
            examCode: "ENT-2026-B2",
        });

        expect(res.subjectAutoCreated).toBe(true);
        expect(res.reprintRecommended).toBe(true);
        expect(deletedSheetsWhere).toEqual([
            { examId: "exam-1", schoolId: "school-1", status: { not: "GRADED" } },
        ]);
        expect(mockEnsureExamStudentSheets).toHaveBeenCalledTimes(2);
        expect(res.republishedPackage).toMatchObject({
            packageId: "pkg-v2",
            version: 2,
        });
        expect(createdPackages).toHaveLength(1);
    });

    it("copies sanitized answer key from another exam and re-publishes when already live", async () => {
        const { db, createdPackages } = buildEditDb({
            resultsCount: 0,
            status: "PUBLISHED",
        });

        const copied = await copyOmrExamAnswerKeyCore(db, "school-1", "exam-1", "exam-source");
        expect(copied.copiedCount).toBe(10);
        expect(copied.answerKey["1"]).toEqual(["D"]);
        expect(copied.republishedPackage).toMatchObject({ version: 2 });
        expect(createdPackages).toHaveLength(1);
    });
});

