import type { ProcessedOmrSheetResult } from "./OmrVisionPipeline";
import type { GradedSheetResult, OmrExamPackage } from "./ScoringEngine";

/** Details saved for one scanned student sheet. */
export interface SaveSheetParams {
    studentId?: string;
    studentIdentifier: string;
    studentName: string;
    sheetBarcode?: string;
    answers: Record<string, string[]>;
    averageConfidence: number;
    flaggedQuestions: number[];
    isManualOverride: boolean;
}

export type BatchDecision =
    | {
          kind: "ready";
          studentId: string;
          studentIdentifier: string;
          studentName: string;
          sheetBarcode?: string;
      }
    | {
          kind: "review";
          reason: string;
          wrongSheet: boolean;
      };

/** Photos below this clearness level are always shown to the examiner first. */
export const MIN_AUTO_SAVE_CONFIDENCE = 0.75;

/**
 * Decides if a photo from the gallery can be saved on its own, or if the
 * examiner must look at it first. Only clean, correct, new sheets are saved
 * automatically. Anything doubtful goes to the "Needs Check" list.
 */
export function classifyScanForBatch(
    scan: ProcessedOmrSheetResult,
    exam: Pick<OmrExamPackage, "id" | "examCode" | "students"> & {
        gradedStudentIdentifiers?: string[];
    },
    existingSheets: Pick<GradedSheetResult, "examId" | "studentId" | "studentIdentifier">[],
    alreadySeenStudentIds: Set<string>,
    rejected: { examId: string; studentIdentifier: string }[] = []
): BatchDecision {
    if (scan.qrExamMismatch) {
        return { kind: "review", reason: scan.qrExamMismatch, wrongSheet: true };
    }

    const barcode = String(
        scan.detectedBarcode ||
            scan.candidateQrPayload?.studentBarcode ||
            scan.qrPayload?.studentBarcode ||
            ""
    )
        .trim()
        .toUpperCase();
    const ident = String(
        scan.detectedStudentIdentifier || scan.candidateQrPayload?.studentIdentifier || ""
    )
        .trim()
        .toUpperCase();

    const students = exam.students || [];
    const student =
        (barcode
            ? students.find((s) => String(s.sheetBarcode || "").trim().toUpperCase() === barcode)
            : undefined) ||
        (ident
            ? students.find((s) => String(s.admissionNumber || "").trim().toUpperCase() === ident)
            : undefined);

    if (!student) {
        return {
            kind: "review",
            reason:
                barcode || ident
                    ? `Student code "${barcode || ident}" does not match any student in this exam. Please choose the student.`
                    : "Could not tell which student this sheet belongs to. Please choose the student.",
            wrongSheet: false,
        };
    }

    if (alreadySeenStudentIds.has(student.id)) {
        return {
            kind: "review",
            reason: `${student.fullName} appears more than once in this upload.`,
            wrongSheet: false,
        };
    }

    const cleanAdmission = String(student.admissionNumber || "").trim().toLowerCase();
    const rejectedSet = new Set(
        rejected
            .filter((r) => r.examId === exam.id)
            .map((r) => String(r.studentIdentifier || "").trim().toLowerCase())
            .filter(Boolean)
    );
    const cloudGradedSet = new Set(
        (exam.gradedStudentIdentifiers || [])
            .map((id) => String(id || "").trim().toLowerCase())
            .filter(Boolean)
    );
    const isRejectedCandidate = cleanAdmission ? rejectedSet.has(cleanAdmission) : false;

    const alreadyGradedLocal = existingSheets.some(
        (s) =>
            s.examId === exam.id &&
            ((!isRejectedCandidate || (s as { synced?: boolean }).synced === false) &&
                ((s.studentId && s.studentId === student.id) ||
                    (cleanAdmission &&
                        String(s.studentIdentifier || "").trim().toLowerCase() === cleanAdmission)))
    );
    const alreadyGradedCloud =
        !isRejectedCandidate &&
        Boolean(cleanAdmission && cloudGradedSet.has(cleanAdmission));
    if (alreadyGradedLocal || alreadyGradedCloud) {
        return {
            kind: "review",
            reason: `${student.fullName} was already scanned for this exam.`,
            wrongSheet: false,
        };
    }

    if (scan.flaggedQuestions.length > 0) {
        return {
            kind: "review",
            reason: `${scan.flaggedQuestions.length} answer(s) are not clear. Please check them.`,
            wrongSheet: false,
        };
    }

    if (scan.averageConfidence < MIN_AUTO_SAVE_CONFIDENCE) {
        return {
            kind: "review",
            reason: "The photo is not very clear. Please check the answers.",
            wrongSheet: false,
        };
    }

    return {
        kind: "ready",
        studentId: student.id,
        studentIdentifier: student.admissionNumber,
        studentName: student.fullName,
        ...(barcode || student.sheetBarcode
            ? { sheetBarcode: barcode || String(student.sheetBarcode).toUpperCase() }
            : {}),
    };
}

/**
 * Tells how many students in an exam already have a scanned sheet.
 * Students whose sheet was sent back for a re-scan do not count.
 */
export function computeScanProgress(
    exam: Pick<OmrExamPackage, "id" | "students"> & {
        gradedStudentIdentifiers?: string[];
    },
    sheets: (Pick<GradedSheetResult, "examId" | "studentId" | "studentIdentifier"> & {
        synced?: boolean;
    })[],
    rejected: { examId: string; studentIdentifier: string }[] = []
): { scanned: number; total: number; complete: boolean } {
    const students = exam.students || [];
    const total = students.length;
    if (total === 0) return { scanned: 0, total: 0, complete: false };

    const ids = new Set<string>();
    const idents = new Set<string>();
    const pendingIds = new Set<string>();
    const pendingIdents = new Set<string>();
    for (const s of sheets) {
        if (s.examId !== exam.id) continue;
        if (s.studentId) ids.add(s.studentId);
        const clean = String(s.studentIdentifier || "").trim().toLowerCase();
        if (clean) idents.add(clean);
        if (s.synced === false) {
            if (s.studentId) pendingIds.add(s.studentId);
            if (clean) pendingIdents.add(clean);
        }
    }
    const cloudIdents = new Set(
        (exam.gradedStudentIdentifiers || [])
            .map((id) => String(id || "").trim().toLowerCase())
            .filter(Boolean)
    );
    const rejectedIdents = new Set(
        rejected
            .filter((r) => r.examId === exam.id)
            .map((r) => String(r.studentIdentifier || "").trim().toLowerCase())
    );

    let scanned = 0;
    for (const st of students) {
        const clean = String(st.admissionNumber || "").trim().toLowerCase();
        const hasPendingRegrade =
            pendingIds.has(st.id) || (Boolean(clean) && pendingIdents.has(clean));
        if (rejectedIdents.has(clean) && !hasPendingRegrade) continue;
        const hasLocal = ids.has(st.id) || (Boolean(clean) && idents.has(clean));
        if (hasLocal || (Boolean(clean) && cloudIdents.has(clean))) {
            scanned++;
        }
    }
    return { scanned, total, complete: scanned >= total && rejectedIdents.size === 0 };
}

export interface ExamLifecycleState {
    scanned: number;
    total: number;
    rejectedRemaining: number;
    pendingUploadCount: number;
    complete: boolean;
    closed: boolean;
}

/**
 * Full grading lifecycle state for an exam: distinguishes in-progress local/cloud scans,
 * admin-rejected re-scans, and completed-and-submitted exams moved to Completed Exam Grading.
 */
export function computeExamLifecycleState(
    exam: Pick<
        OmrExamPackage,
        | "id"
        | "status"
        | "students"
        | "gradedSheetsCount"
        | "gradedStudentIdentifiers"
        | "rejectedScriptsCount"
        | "gradingClosed"
    >,
    sheets: (Pick<GradedSheetResult, "examId" | "studentId" | "studentIdentifier"> & {
        synced?: boolean;
    })[],
    rejected: { examId: string; studentIdentifier: string }[] = []
): ExamLifecycleState {
    const progress = computeScanProgress(exam, sheets, rejected);
    const examSheets = sheets.filter((s) => s.examId === exam.id);
    const pendingUploadCount = examSheets.filter((s) => s.synced === false).length;
    const syncedLocalIds = new Set<string>();
    for (const s of examSheets) {
        if (s.synced === false) continue;
        const clean = String(s.studentIdentifier || "").trim().toLowerCase();
        if (clean) syncedLocalIds.add(clean);
    }

    const rejectedForExam = rejected.filter((r) => r.examId === exam.id);
    const localIdents = new Set(
        examSheets
            .filter((s) => s.synced === false)
            .map((s) => String(s.studentIdentifier || "").trim().toLowerCase())
            .filter(Boolean)
    );
    const localRejectedRemaining = rejectedForExam.filter((r) => {
        const ident = String(r.studentIdentifier || "").trim().toLowerCase();
        return !ident || !localIdents.has(ident);
    }).length;
    const rejectedRemaining =
        localRejectedRemaining > 0
            ? localRejectedRemaining
            : pendingUploadCount === 0
              ? Math.max(0, exam.rejectedScriptsCount || 0)
              : 0;

    const scanned =
        progress.total > 0
            ? progress.scanned
            : Math.max(
                  examSheets.length,
                  exam.gradedStudentIdentifiers?.length || 0,
                  exam.gradedSheetsCount || 0
              );

    const cloudOrSyncedSet = new Set<string>(syncedLocalIds);
    for (const id of exam.gradedStudentIdentifiers || []) {
        const clean = String(id || "").trim().toLowerCase();
        if (clean) cloudOrSyncedSet.add(clean);
    }
    const allStudentsSubmitted =
        progress.total > 0 &&
        progress.scanned >= progress.total &&
        cloudOrSyncedSet.size >= progress.total;

    const closed =
        pendingUploadCount === 0 &&
        rejectedRemaining === 0 &&
        (Boolean(exam.gradingClosed) ||
            exam.status === "COMPLETED" ||
            allStudentsSubmitted);

    return {
        scanned,
        total: progress.total,
        rejectedRemaining,
        pendingUploadCount,
        complete:
            rejectedRemaining === 0 &&
            ((progress.total > 0 && progress.scanned >= progress.total) || closed),
        closed,
    };
}

/** Reads a photo file into pixels, scaled down so big phone photos stay fast. */
export async function decodeImageFileToFrame(
    file: File,
    maxDim = 2200
): Promise<{ buffer: Uint8ClampedArray; width: number; height: number }> {
    if (file.type && !file.type.startsWith("image/")) {
        throw new Error("This file is not a photo.");
    }
    let bitmap: ImageBitmap;
    try {
        bitmap = await createImageBitmap(file);
    } catch {
        throw new Error("This photo could not be opened.");
    }
    try {
        const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
        const w = Math.max(100, Math.round(bitmap.width * scale));
        const h = Math.max(100, Math.round(bitmap.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Could not read this photo.");
        ctx.drawImage(bitmap, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h);
        return { buffer: new Uint8ClampedArray(data.data), width: w, height: h };
    } finally {
        bitmap.close();
    }
}

