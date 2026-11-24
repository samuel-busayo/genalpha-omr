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
    exam: Pick<OmrExamPackage, "id" | "examCode" | "students">,
    existingSheets: Pick<GradedSheetResult, "examId" | "studentId" | "studentIdentifier">[],
    alreadySeenStudentIds: Set<string>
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
    const alreadyGraded = existingSheets.some(
        (s) =>
            s.examId === exam.id &&
            ((s.studentId && s.studentId === student.id) ||
                (cleanAdmission &&
                    String(s.studentIdentifier || "").trim().toLowerCase() === cleanAdmission))
    );
    if (alreadyGraded) {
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
    exam: Pick<OmrExamPackage, "id" | "students">,
    sheets: Pick<GradedSheetResult, "examId" | "studentId" | "studentIdentifier">[],
    rejected: { examId: string; studentIdentifier: string }[] = []
): { scanned: number; total: number; complete: boolean } {
    const students = exam.students || [];
    const total = students.length;
    if (total === 0) return { scanned: 0, total: 0, complete: false };

    const ids = new Set<string>();
    const idents = new Set<string>();
    for (const s of sheets) {
        if (s.examId !== exam.id) continue;
        if (s.studentId) ids.add(s.studentId);
        const clean = String(s.studentIdentifier || "").trim().toLowerCase();
        if (clean) idents.add(clean);
    }
    const rejectedIdents = new Set(
        rejected
            .filter((r) => r.examId === exam.id)
            .map((r) => String(r.studentIdentifier || "").trim().toLowerCase())
    );

    let scanned = 0;
    for (const st of students) {
        const clean = String(st.admissionNumber || "").trim().toLowerCase();
        if (rejectedIdents.has(clean)) continue;
        if (ids.has(st.id) || (clean && idents.has(clean))) scanned++;
    }
    return { scanned, total, complete: scanned >= total };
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

