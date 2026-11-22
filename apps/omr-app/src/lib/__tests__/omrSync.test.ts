import { describe, it, expect, vi, beforeEach } from "vitest";

const {
    mockFetch,
    mockGetStoredAuth,
    mockUpsertExamPackages,
    mockLoadExamPackages,
    mockLoadGradedSheets,
    mockMarkSheetsSyncOutcome,
} = vi.hoisted(() => ({
    mockFetch: vi.fn(),
    mockGetStoredAuth: vi.fn(),
    mockUpsertExamPackages: vi.fn(),
    mockLoadExamPackages: vi.fn(),
    mockLoadGradedSheets: vi.fn(),
    mockMarkSheetsSyncOutcome: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-http", () => ({
    fetch: mockFetch,
}));

vi.mock("../auth", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../auth")>();
    return {
        ...actual,
        getStoredAuth: mockGetStoredAuth,
    };
});

vi.mock("../db", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../db")>();
    return {
        ...actual,
        upsertExamPackages: mockUpsertExamPackages,
        loadExamPackages: mockLoadExamPackages,
        loadGradedSheets: mockLoadGradedSheets,
        markSheetsSyncOutcome: mockMarkSheetsSyncOutcome,
        appendLocalAuditLog: vi.fn().mockResolvedValue(undefined),
    };
});

import { pushPendingOmrResults, syncOmrPackages } from "../omrSync";

const SAMPLE_PUBLISHED_EXAM = {
    id: "exam_001",
    examCode: "OMR-2026-1001",
    title: "Midterm Mathematics",
    status: "PUBLISHED",
    markingMode: "MANUAL",
    assignmentScope: "OPEN_CAMPUS",
    isAssignedToMe: false,
    subjectName: "Mathematics",
    subjectCode: "MTH",
    className: "JSS 1",
    totalQuestions: 20,
    optionsCount: 4,
    totalMarks: 20,
    passingScore: 50,
    scoringType: "EQUAL",
    negativeMarkValue: 0,
    multipleBubbleRule: "INVALIDATE",
    unansweredRule: "ZERO",
    answerKey: { "1": ["A"] },
    layoutConfig: {},
    gradeRules: [],
    gradedSheetsCount: 0,
    packageVersion: 1,
    packageHash: "abc123hash",
    signature: "sig123",
    students: [{ id: "stu_1", admissionNumber: "ADM001", fullName: "Ada Obi" }],
};

describe("syncOmrPackages", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetStoredAuth.mockResolvedValue({
            token: "test-token",
            examiner: {
                id: "exm_1",
                userId: "usr_1",
                name: "Examiner One",
                email: "examiner@school.test",
                examinerCode: "EXM-01",
                role: "EXAMINER",
                schoolName: "Test School",
                schoolId: "sch_1",
            },
            hasOfflinePin: false,
        });
        mockUpsertExamPackages.mockResolvedValue(undefined);
        mockLoadExamPackages.mockResolvedValue([SAMPLE_PUBLISHED_EXAM]);
    });

    it("syncs published exams when API returns a wrapped { exams: [...] } payload", async () => {
        mockFetch.mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({ exams: [SAMPLE_PUBLISHED_EXAM], count: 1 }),
        });

        const exams = await syncOmrPackages("sch_1");
        expect(mockUpsertExamPackages).toHaveBeenCalledTimes(1);
        expect(mockUpsertExamPackages.mock.calls[0]?.[1]).toHaveLength(1);
        expect(exams).toHaveLength(1);
        expect(exams[0]?.examCode).toBe("OMR-2026-1001");
    });

    it("syncs published exams when API returns a legacy top-level array payload", async () => {
        mockFetch.mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => [SAMPLE_PUBLISHED_EXAM],
        });

        const exams = await syncOmrPackages("sch_1");
        expect(mockUpsertExamPackages).toHaveBeenCalledTimes(1);
        expect(mockUpsertExamPackages.mock.calls[0]?.[1]).toHaveLength(1);
        expect(exams[0]?.id).toBe("exam_001");
    });

    it("does not wipe cached exams when returned packages fail signature integrity verification", async () => {
        mockFetch.mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                exams: [{ ...SAMPLE_PUBLISHED_EXAM, packageHash: "", signature: "" }],
            }),
        });

        await expect(syncOmrPackages("sch_1")).rejects.toThrow("SYNC_PACKAGE_INVALID");
        expect(mockUpsertExamPackages).not.toHaveBeenCalled();
    });

    it("uploads pending sheets with batchId, examId, and items[] required by /api/omr/results/ingest", async () => {
        mockLoadGradedSheets.mockResolvedValueOnce([
            {
                id: "sheet_1001",
                examId: "exam_001",
                examCode: "OMR-2026-1001",
                studentId: "stu_1",
                studentIdentifier: "ADM001",
                studentName: "Ada Obi",
                sheetBarcode: "GA-OMR202-8D64E952",
                answers: { "1": ["A"], "2": ["C"] },
                extractedAnswers: { "1": ["A"], "2": ["C"] },
                rawScore: 10,
                totalMarks: 20,
                maxScore: 20,
                percentage: 50,
                grade: "C6",
                correctCount: 1,
                wrongCount: 1,
                blankCount: 0,
                invalidCount: 0,
                confidence: 0.96,
                flaggedForReview: false,
                synced: false,
                scannedAt: "2026-11-16T01:00:00.000Z",
            },
        ]);
        mockMarkSheetsSyncOutcome.mockResolvedValueOnce([]);
        mockFetch.mockResolvedValueOnce({
            ok: true,
            status: 201,
            json: async () => ({
                success: true,
                batchId: "batch_exam_001_sheet_1001_1",
                ingestedCount: 1,
                conflictsCount: 0,
            }),
        });

        const outcome = await pushPendingOmrResults("sch_1", "exm_1");
        expect(outcome.syncedCount).toBe(1);
        expect(outcome.failedCount).toBe(0);

        const fetchCall = mockFetch.mock.calls[0];
        const parsedBody = JSON.parse(String(fetchCall?.[1]?.body || "{}"));
        expect(parsedBody.batchId).toBe("batch_exam_001_sheet_1001_1");
        expect(parsedBody.examId).toBe("exam_001");
        expect(Array.isArray(parsedBody.items)).toBe(true);
        expect(parsedBody.items).toHaveLength(1);
        expect(parsedBody.items[0].totalMarks).toBe(20);
        expect(parsedBody.items[0].flaggedForReview).toBe(false);
    });
});

