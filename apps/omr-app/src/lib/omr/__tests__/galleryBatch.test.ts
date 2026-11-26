import { describe, expect, it } from "vitest";
import type { ProcessedOmrSheetResult } from "../OmrVisionPipeline";
import {
    classifyScanForBatch,
    computeExamLifecycleState,
    computeScanProgress,
} from "../galleryBatch";

const exam = {
    id: "exam-1",
    examCode: "OMR-2026-0001",
    students: [
        { id: "s1", admissionNumber: "ADM/001", fullName: "Ada Obi", sheetBarcode: "GA-OMR202-AAAA1111" },
        { id: "s2", admissionNumber: "ADM/002", fullName: "Tunde Bello", sheetBarcode: "GA-OMR202-BBBB2222" },
        { id: "s3", admissionNumber: "ADM/003", fullName: "Chi Eze", sheetBarcode: "GA-OMR202-CCCC3333" },
    ],
};

function scan(overrides: Partial<ProcessedOmrSheetResult> = {}): ProcessedOmrSheetResult {
    return {
        ok: true,
        qrExamMismatch: null,
        detectedBarcode: "GA-OMR202-AAAA1111",
        detectedStudentIdentifier: null,
        flaggedQuestions: [],
        averageConfidence: 0.95,
        answers: {},
        ...overrides,
    } as unknown as ProcessedOmrSheetResult;
}

describe("classifyScanForBatch", () => {
    it("saves a clear, new sheet automatically", () => {
        const res = classifyScanForBatch(scan(), exam, [], new Set());
        expect(res.kind).toBe("ready");
        if (res.kind === "ready") {
            expect(res.studentId).toBe("s1");
            expect(res.studentName).toBe("Ada Obi");
            expect(res.sheetBarcode).toBe("GA-OMR202-AAAA1111");
        }
    });

    it("finds the student from the candidate QR when no barcode is read", () => {
        const res = classifyScanForBatch(
            scan({
                detectedBarcode: null,
                candidateQrPayload: { studentIdentifier: "adm/002" },
            } as Partial<ProcessedOmrSheetResult>),
            exam,
            [],
            new Set()
        );
        expect(res.kind).toBe("ready");
        if (res.kind === "ready") expect(res.studentId).toBe("s2");
    });

    it("blocks a wrong exam sheet and marks it as wrong", () => {
        const res = classifyScanForBatch(
            scan({ qrExamMismatch: "Wrong OMR-Sheet! Different exam." }),
            exam,
            [],
            new Set()
        );
        expect(res.kind).toBe("review");
        if (res.kind === "review") expect(res.wrongSheet).toBe(true);
    });

    it("sends sheets with no known student to review", () => {
        const none = classifyScanForBatch(scan({ detectedBarcode: null }), exam, [], new Set());
        expect(none.kind).toBe("review");
        const unknown = classifyScanForBatch(
            scan({ detectedBarcode: "GA-OMR202-ZZZZ9999" }),
            exam,
            [],
            new Set()
        );
        expect(unknown.kind).toBe("review");
    });

    it("sends a student who was already scanned to review", () => {
        const res = classifyScanForBatch(
            scan(),
            exam,
            [{ examId: "exam-1", studentId: "s1", studentIdentifier: "ADM/001" }],
            new Set()
        );
        expect(res.kind).toBe("review");
    });

    it("does not save the same student twice in one upload", () => {
        const res = classifyScanForBatch(scan(), exam, [], new Set(["s1"]));
        expect(res.kind).toBe("review");
    });

    it("sends unclear or flagged sheets to review", () => {
        expect(
            classifyScanForBatch(scan({ flaggedQuestions: [3, 9] }), exam, [], new Set()).kind
        ).toBe("review");
        expect(
            classifyScanForBatch(scan({ averageConfidence: 0.5 }), exam, [], new Set()).kind
        ).toBe("review");
    });
});

describe("computeScanProgress", () => {
    const sheet = (studentId: string, ident: string, examId = "exam-1") => ({
        examId,
        studentId,
        studentIdentifier: ident,
    });

    it("is not complete until every student is scanned", () => {
        const p = computeScanProgress(exam, [sheet("s1", "ADM/001"), sheet("s2", "ADM/002")]);
        expect(p).toEqual({ scanned: 2, total: 3, complete: false });
    });

    it("is complete when all students are scanned", () => {
        const p = computeScanProgress(exam, [
            sheet("s1", "ADM/001"),
            sheet("", "adm/002"),
            sheet("s3", "ADM/003"),
            sheet("s3", "ADM/003"),
        ]);
        expect(p).toEqual({ scanned: 3, total: 3, complete: true });
    });

    it("ignores sheets from other exams and sheets sent back for re-scan", () => {
        const sheets = [
            sheet("s1", "ADM/001"),
            sheet("s2", "ADM/002"),
            sheet("s3", "ADM/003", "other-exam"),
        ];
        expect(computeScanProgress(exam, sheets).complete).toBe(false);
        const all = [...sheets.slice(0, 2), sheet("s3", "ADM/003")];
        expect(
            computeScanProgress(exam, all, [{ examId: "exam-1", studentIdentifier: "ADM/003" }])
                .complete
        ).toBe(false);
    });

    it("is never complete for an exam with no students", () => {
        expect(computeScanProgress({ id: "x", students: [] }, []).complete).toBe(false);
    });

    it("merges cloud-graded identifiers and re-allows admin-rejected scripts", () => {
        const cloudExam = {
            ...exam,
            gradedStudentIdentifiers: ["ADM/001", "ADM/002", "ADM/003"],
        };
        expect(computeScanProgress(cloudExam, [], []).complete).toBe(true);
        // Admin rejected ADM/002 -> drops back to incomplete and permits batch re-scan
        const rejectedList = [{ examId: "exam-1", studentIdentifier: "ADM/002" }];
        expect(computeScanProgress(cloudExam, [], rejectedList)).toEqual({
            scanned: 2,
            total: 3,
            complete: false,
        });
        const decisionBlocked = classifyScanForBatch(scan({ detectedStudentIdentifier: "ADM/001" }), cloudExam, [], new Set(), rejectedList);
        expect(decisionBlocked.kind).toBe("review");
        const decisionAllowed = classifyScanForBatch(
            scan({ detectedBarcode: undefined, detectedStudentIdentifier: "ADM/002" }),
            cloudExam,
            [{ examId: "exam-1", studentId: "s2", studentIdentifier: "ADM/002", synced: true } as any],
            new Set(),
            rejectedList
        );
        expect(decisionAllowed.kind).toBe("ready");
    });
});

describe("computeExamLifecycleState", () => {
    it("moves an exam to closed after full grading and upload, and reopens on admin rejection", () => {
        const baseExam = {
            ...exam,
            status: "PUBLISHED",
            gradedSheetsCount: 0,
            gradedStudentIdentifiers: [] as string[],
            rejectedScriptsCount: 0,
            gradingClosed: false,
        };
        // All 3 scanned offline, not yet uploaded -> stays open
        const offlineAll = [
            { examId: "exam-1", studentId: "s1", studentIdentifier: "ADM/001", synced: false },
            { examId: "exam-1", studentId: "s2", studentIdentifier: "ADM/002", synced: false },
            { examId: "exam-1", studentId: "s3", studentIdentifier: "ADM/003", synced: false },
        ];
        const pendingState = computeExamLifecycleState(baseExam, offlineAll, []);
        expect(pendingState.complete).toBe(true);
        expect(pendingState.closed).toBe(false);

        // Submitted & synced -> closes and moves to Completed Exam Grading
        const uploadedAll = offlineAll.map((s) => ({ ...s, synced: true }));
        const closedState = computeExamLifecycleState(
            { ...baseExam, status: "COMPLETED", gradingClosed: true },
            uploadedAll,
            []
        );
        expect(closedState.closed).toBe(true);

        // Admin rejects 1 script -> reopens immediately
        const reopenedState = computeExamLifecycleState(
            { ...baseExam, status: "PUBLISHED", rejectedScriptsCount: 1, gradingClosed: false },
            uploadedAll,
            [{ examId: "exam-1", studentIdentifier: "ADM/002" }]
        );
        expect(reopenedState.closed).toBe(false);
        expect(reopenedState.rejectedRemaining).toBe(1);
    });
});

