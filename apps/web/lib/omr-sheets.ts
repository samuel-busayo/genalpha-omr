import crypto from "crypto";
import { prisma as db } from "@/lib/db";

export type MarkingMode = "MANUAL" | "AUTOMATIC";

export function normalizeMarkingMode(mode?: string | null): MarkingMode {
    return mode?.toUpperCase() === "AUTOMATIC" ? "AUTOMATIC" : "MANUAL";
}

export function resolveExamPeriodLabels(exam: {
    termId?: string | null;
    termName?: string | null;
    session?: {
        name?: string | null;
        terms?: Array<{ id: string; name: string }> | null;
    } | null;
}): { sessionName: string; termName: string } {
    const sessionName = (exam.session?.name || "").trim();
    const matchedTermName = exam.termId
        ? exam.session?.terms?.find((t) => t.id === exam.termId)?.name
        : undefined;
    const termName = (matchedTermName || exam.termName || "").trim();
    return { sessionName, termName };
}

export function buildStudentSheetBarcode(
    examCode: string,
    examId: string,
    studentId: string
): string {
    const cleanCode =
        (examCode || "OMR")
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "")
            .slice(0, 6) || "OMR";
    const digest = crypto
        .createHash("sha256")
        .update(`${examId}:${studentId}`)
        .digest("hex")
        .slice(0, 8)
        .toUpperCase();
    return `GA-${cleanCode}-${digest}`;
}

export interface SheetCandidateRecord {
    id: string;
    admissionNumber: string;
    fullName: string;
}

/**
 * Ensures every enrolled student in the exam's class/arm has a persisted
 * OmrStudentSheet with a unique barcode when Automatic Marking Mode is active.
 */
export async function ensureExamStudentSheets(
    exam: {
        id: string;
        examCode: string;
        schoolId: string;
        classId: string;
        classArmId?: string | null;
    },
    students?: SheetCandidateRecord[]
) {
    const enrolled =
        students ||
        (await (db as any).studentProfile.findMany({
            where: {
                schoolId: exam.schoolId,
                classId: exam.classId,
                ...(exam.classArmId ? { classArmId: exam.classArmId } : {}),
            },
            orderBy: [{ fullName: "asc" }],
            select: {
                id: true,
                admissionNumber: true,
                fullName: true,
            },
        }));

    const existingSheets = await (db as any).omrStudentSheet.findMany({
        where: { examId: exam.id, schoolId: exam.schoolId },
        orderBy: [{ studentName: "asc" }],
    });

    const sheetByStudentId = new Map<string, any>(
        existingSheets.map((s: any) => [s.studentId, s])
    );

    const missingStudents = enrolled.filter((s: any) => !sheetByStudentId.has(s.id));
    if (missingStudents.length > 0) {
        const existingResults = await (db as any).resultItem.findMany({
            where: { examId: exam.id, schoolId: exam.schoolId },
            select: { studentId: true, studentIdentifier: true, createdAt: true },
        });
        const gradedByStudentId = new Map<string, Date>();
        const gradedByIdentifier = new Map<string, Date>();
        for (const r of existingResults) {
            if (r.studentId) gradedByStudentId.set(r.studentId, r.createdAt);
            if (r.studentIdentifier) {
                gradedByIdentifier.set(r.studentIdentifier.toUpperCase(), r.createdAt);
            }
        }

        const createRows = missingStudents.map((s: any) => {
            const fullName = String(s.fullName || "").trim();
            const gradedAt =
                gradedByStudentId.get(s.id) ||
                gradedByIdentifier.get((s.admissionNumber || "").toUpperCase()) ||
                null;
            return {
                schoolId: exam.schoolId,
                examId: exam.id,
                studentId: s.id,
                studentIdentifier: s.admissionNumber,
                studentName: fullName || s.admissionNumber,
                barcode: buildStudentSheetBarcode(exam.examCode, exam.id, s.id),
                status: gradedAt ? "GRADED" : "ISSUED",
                gradedAt,
            };
        });

        await (db as any).omrStudentSheet.createMany({
            data: createRows,
            skipDuplicates: true,
        });

        return await (db as any).omrStudentSheet.findMany({
            where: { examId: exam.id, schoolId: exam.schoolId },
            orderBy: [{ studentName: "asc" }],
        });
    }

    return existingSheets;
}

