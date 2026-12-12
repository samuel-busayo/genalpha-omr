import { describe, it, expect, vi, beforeEach } from "vitest";

const {
    mockFetch,
    mockGetStoredAuth,
    mockUpsertExamPackages,
    mockLoadExamPackages,
    mockLoadGradedSheets,
    mockMarkSheetsSyncOutcome,
    mockSaveGradedSheetRecord,
    mockLoadRejectedScripts,
    mockSaveRejectedScripts,
    mockRemoveRejectedScriptForCandidate,
} = vi.hoisted(() => ({
    mockFetch: vi.fn(),
    mockGetStoredAuth: vi.fn(),
    mockUpsertExamPackages: vi.fn(),
    mockLoadExamPackages: vi.fn(),
    mockLoadGradedSheets: vi.fn(),
    mockMarkSheetsSyncOutcome: vi.fn(),
    mockSaveGradedSheetRecord: vi.fn(),
    mockLoadRejectedScripts: vi.fn(),
    mockSaveRejectedScripts: vi.fn(),
    mockRemoveRejectedScriptForCandidate: vi.fn(),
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
        loadPendingGradedSheets: mockLoadGradedSheets,
        markSheetsSyncOutcome: mockMarkSheetsSyncOutcome,
        saveGradedSheetRecord: mockSaveGradedSheetRecord,
        loadRejectedScripts: mockLoadRejectedScripts,
        saveRejectedScripts: mockSaveRejectedScripts,
        removeRejectedScriptForCandidate: mockRemoveRejectedScriptForCandidate,
        appendLocalAuditLog: vi.fn().mockResolvedValue(undefined),
    };
});

import {
    fetchCloudExaminerState,
    pushPendingOmrResults,
    recordOfflineGradedSheet,
    syncExaminerCloudBundle,
    syncOmrPackages,
} from "../omrSync";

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

    it("syncs rejected scripts via fetchCloudExaminerState, filters out already re-graded local drafts, and clears on save", async () => {
        mockLoadRejectedScripts.mockResolvedValue([]);
        mockSaveRejectedScripts.mockResolvedValue(undefined);
        mockLoadGradedSheets.mockResolvedValueOnce([
            {
                id: "local_regrade_1",
                examId: "exam_001",
                examCode: "OMR-2026-1001",
                examTitle: "Midterm Mathematics",
                studentIdentifier: "ADM002",
                studentName: "Bola Ade",
                sheetBarcode: "GA-OMR202-REGRADED",
                answers: { "1": ["B"] },
                extractedAnswers: { "1": ["B"] },
                rawScore: 20,
                totalMarks: 20,
                maxScore: 20,
                percentage: 100,
                correctCount: 1,
                wrongCount: 0,
                blankCount: 0,
                invalidCount: 0,
                confidence: 0.99,
                flaggedForReview: false,
                synced: false,
                scannedAt: "2026-11-16T02:00:00.000Z",
            },
        ]);

        const rejPendingOnServer = {
            id: "item_rej_1",
            examId: "exam_001",
            examCode: "OMR-2026-1001",
            examTitle: "Midterm Mathematics",
            studentIdentifier: "ADM001",
            studentName: "Ada Obi",
            sheetBarcode: "GA-OMR202-8D64E952",
            answers: { "1": ["C"] },
            rawScore: 0,
            totalMarks: 20,
            percentage: 0,
            correctCount: 0,
            wrongCount: 1,
            blankCount: 0,
            invalidCount: 0,
            rejectionReason: "Blurry sheet capture — please re-scan Q1-Q10.",
            rejectedAt: "2026-11-16T01:30:00.000Z",
        };
        const rejAlreadyRegradedLocally = {
            ...rejPendingOnServer,
            id: "item_rej_2",
            studentIdentifier: "ADM002",
            studentName: "Bola Ade",
            sheetBarcode: "GA-OMR202-REGRADED",
        };

        mockFetch.mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                packages: [
                    {
                        id: "pkg_1",
                        examId: "exam_001",
                        examCode: "OMR-2026-1001",
                        examTitle: "Midterm Mathematics",
                        totalSheets: 10,
                        processedSheets: 9,
                        status: "PARTIAL",
                        uploadedAt: "2026-11-16T01:00:00.000Z",
                    },
                ],
                rejectedItems: [rejPendingOnServer, rejAlreadyRegradedLocally],
            }),
        });

        const state = await fetchCloudExaminerState("sch_1", "usr_1");
        expect(state.packages).toHaveLength(1);
        expect(state.rejectedItems).toHaveLength(1);
        expect(state.rejectedItems[0]?.id).toBe("item_rej_1");
        expect(mockSaveRejectedScripts).toHaveBeenCalledWith("sch_1", [rejPendingOnServer]);

        mockSaveGradedSheetRecord.mockResolvedValueOnce([]);
        mockRemoveRejectedScriptForCandidate.mockResolvedValueOnce([]);
        await recordOfflineGradedSheet("sch_1", {
            id: "local_new",
            examId: "exam_001",
            examCode: "OMR-2026-1001",
            examTitle: "Midterm Mathematics",
            studentIdentifier: "ADM001",
            studentName: "Ada Obi",
            sheetBarcode: "GA-OMR202-8D64E952",
            answers: { "1": ["A"] },
            extractedAnswers: { "1": ["A"] },
            rawScore: 20,
            totalMarks: 20,
            maxScore: 20,
            percentage: 100,
            correctCount: 1,
            wrongCount: 0,
            blankCount: 0,
            invalidCount: 0,
            confidence: 0.99,
            flaggedForReview: false,
            synced: false,
            scannedAt: "2026-11-16T02:10:00.000Z",
        });

        expect(mockRemoveRejectedScriptForCandidate).toHaveBeenCalledWith(
            "sch_1",
            "exam_001",
            "ADM001",
            "GA-OMR202-8D64E952"
        );
    });

    it("merges delta unchanged exam responses with cached student rosters & answer keys", async () => {
        mockLoadExamPackages.mockResolvedValueOnce([SAMPLE_PUBLISHED_EXAM]);
        mockFetch.mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                exams: [
                    {
                        id: "exam_001",
                        examCode: "OMR-2026-1001",
                        unchanged: true,
                        status: "PUBLISHED",
                        markingMode: "MANUAL",
                        assignmentScope: "ASSIGNED_TO_YOU",
                        isAssignedToMe: true,
                        gradedSheetsCount: 4,
                        gradedStudentIdentifiers: ["ADM001"],
                        rejectedScriptsCount: 0,
                        gradingClosed: false,
                        packageVersion: 1,
                        packageHash: "abc123hash",
                        signature: "sig123",
                    },
                ],
                count: 1,
            }),
        });

        const exams = await syncOmrPackages("sch_1");
        expect(exams).toHaveLength(1);
        expect(exams[0]?.gradedSheetsCount).toBe(4);
        expect(exams[0]?.isAssignedToMe).toBe(true);
        expect(exams[0]?.answerKey).toEqual({ "1": ["A"] });
        expect(exams[0]?.students).toHaveLength(1);
    });

    it("fetches delta exams, cloud packages, rejected items, and summary in one consolidated syncExaminerCloudBundle request", async () => {
        mockLoadExamPackages.mockResolvedValueOnce([SAMPLE_PUBLISHED_EXAM]);
        mockLoadRejectedScripts.mockResolvedValueOnce([]);
        mockSaveRejectedScripts.mockResolvedValueOnce([]);
        mockFetch.mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                exams: [{ ...SAMPLE_PUBLISHED_EXAM, unchanged: true, gradedSheetsCount: 7 }],
                cloudPackages: [
                    {
                        id: "pkg_10",
                        examId: "exam_001",
                        examTitle: "Midterm Mathematics",
                        examCode: "OMR-2026-1001",
                        totalSheets: 10,
                        processedSheets: 7,
                        conflictsCount: 0,
                        status: "completed",
                        uploadedAt: "2026-12-12T10:00:00.000Z",
                    },
                ],
                rejectedItems: [],
                portalSummary: {
                    publishedExams: 1,
                    assignedToMe: 1,
                    totalGraded: 7,
                    openConflicts: 0,
                },
            }),
        });

        const bundle = await syncExaminerCloudBundle("sch_1", "usr_1");
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(String(mockFetch.mock.calls[0]?.[0] || "")).toContain("includeState=1");
        expect(bundle.exams[0]?.gradedSheetsCount).toBe(7);
        expect(bundle.packages).toHaveLength(1);
        expect(bundle.portalSummary.totalGraded).toBe(7);
    });

    it("uploads >50 pending sheets across parallel batches cleanly", async () => {
        const pendingSheets = Array.from({ length: 65 }, (_, idx) => ({
            id: `sheet_${idx + 1}`,
            examId: "exam_001",
            examCode: "OMR-2026-1001",
            examTitle: "Midterm Mathematics",
            studentId: `stu_${idx + 1}`,
            studentIdentifier: `ADM${String(idx + 1).padStart(3, "0")}`,
            studentName: `Student ${idx + 1}`,
            answers: { "1": ["A"] },
            rawScore: 10,
            totalMarks: 20,
            percentage: 50,
            correctCount: 1,
            wrongCount: 0,
            blankCount: 0,
            invalidCount: 0,
            confidence: 0.99,
            flaggedForReview: false,
            synced: false,
            scannedAt: "2026-12-12T09:00:00.000Z",
        }));
        mockLoadGradedSheets.mockResolvedValueOnce(pendingSheets);
        mockMarkSheetsSyncOutcome.mockResolvedValue(undefined);
        mockFetch.mockImplementation(async (_url: string, init: any) => {
            const parsed = JSON.parse(String(init?.body || "{}"));
            return {
                ok: true,
                status: 201,
                json: async () => ({
                    success: true,
                    batchId: parsed.batchId,
                    ingestedCount: parsed.items.length,
                    conflictsCount: 0,
                }),
            };
        });

        const outcome = await pushPendingOmrResults("sch_1", "exm_1");
        expect(outcome.syncedCount).toBe(65);
        expect(outcome.failedCount).toBe(0);
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });
});

