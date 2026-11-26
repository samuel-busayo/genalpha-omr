import { NextResponse } from "next/server";
import crypto from "crypto";
import { normalizeMarkingMode, resolveGradeFromPercentage } from "@repo/omr-core";
import { prisma } from "@/lib/db";
import { authenticateOmrRequest } from "@/lib/omr-token";
import { syncExamCompletionStatus } from "@/lib/omr-exam-lifecycle";

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { batchId, examId, schoolId: rawSchoolId, examinerId, deviceId, items } = body || {};

        const requestedSchoolId = String(rawSchoolId || "").trim();
        const auth = await authenticateOmrRequest(req, requestedSchoolId || undefined);
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const schoolId = requestedSchoolId || auth.context.user.schoolId;

        if (!batchId || !examId || !Array.isArray(items)) {
            return NextResponse.json(
                { error: "batchId, examId, and items[] are required." },
                { status: 400 }
            );
        }

        const exam = await (prisma as any).omrExam.findFirst({
            where: { id: String(examId), schoolId },
            select: {
                id: true,
                examCode: true,
                markingMode: true,
                totalMarks: true,
                status: true,
            },
        });
        if (!exam) {
            return NextResponse.json(
                { error: "Exam does not exist in your campus." },
                { status: 404 }
            );
        }

        const existingBatch = await (prisma as any).resultPackage.findUnique({
            where: { batchId: String(batchId) },
        });
        if (existingBatch) {
            return NextResponse.json({
                success: true,
                deduplicated: true,
                batchId,
                resultPackageId: existingBatch.id,
            });
        }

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
        }));

        const payloadHash = crypto
            .createHash("sha256")
            .update(JSON.stringify(items))
            .digest("hex");

        const flaggedCount = items.filter((i: any) => Boolean(i.flaggedForReview)).length;
        const resolvedUserId = auth.context.user.id || (examinerId ? String(examinerId) : null);
        const cleanDeviceId = String(deviceId || "GENALPHA-OMR-MOBILE");

        const resultPkg = await (prisma as any).resultPackage.create({
            data: {
                batchId: String(batchId),
                deviceId: cleanDeviceId,
                examinerId: resolvedUserId,
                totalSheets: items.length,
                flaggedSheets: flaggedCount,
                payloadHash,
                packageHash: payloadHash,
                status: "processing",
                examId: String(examId),
                schoolId,
            },
        });

        let ingestedCount = 0;
        let conflictsCount = 0;

        for (const item of items) {
            const rawBarcode = String(item.sheetBarcode || "").trim().toUpperCase();
            let resolvedStudentIdentifier = String(item.studentIdentifier || "").trim();
            let resolvedStudentId: string | null = item.studentId ? String(item.studentId) : null;
            let matchedSheetId: string | null = null;

            const scannedExamCode = String(
                (item.scanMetadata && typeof item.scanMetadata === "object"
                    ? (item.scanMetadata as any).scannedExamCode
                    : "") || ""
            )
                .trim()
                .toUpperCase();
            const expectedExamCode = String(exam.examCode || "").trim().toUpperCase();

            // Guard 1: Reject wrong-exam sheet codes submitted in scanMetadata
            if (scannedExamCode && expectedExamCode && scannedExamCode !== expectedExamCode) {
                conflictsCount++;
                await (prisma as any).resultConflict.create({
                    data: {
                        examId: String(examId),
                        studentId: resolvedStudentId,
                        studentIdentifier: resolvedStudentIdentifier || "UNKNOWN-SHEET",
                        conflictType: "WRONG_OMR_SHEET",
                        conflictingPackageId: resultPkg.id,
                        conflictingAnswers: item.answers || {},
                        conflictingScore: Number(item.rawScore) || 0,
                        conflictingExaminerId: resolvedUserId,
                        conflictingDeviceId: cleanDeviceId,
                        status: "OPEN",
                        incomingPayload: {
                            scannedExamCode,
                            expectedExamCode,
                            ...(rawBarcode ? { sheetBarcode: rawBarcode } : {}),
                            reason: `Scanned OMR sheet belongs to "${scannedExamCode}", not "${expectedExamCode}".`,
                        },
                        schoolId,
                    },
                });
                continue;
            }

            if (rawBarcode) {
                const matchedSheet = await (prisma as any).omrStudentSheet.findFirst({
                    where: { schoolId, barcode: rawBarcode },
                });
                if (!matchedSheet) {
                    // Guard 2: Dedicated barcode does not belong to any issued sheet in this school/exam (e.g. previous/deleted exam)
                    conflictsCount++;
                    await (prisma as any).resultConflict.create({
                        data: {
                            examId: String(examId),
                            studentId: resolvedStudentId,
                            studentIdentifier: resolvedStudentIdentifier || rawBarcode,
                            conflictType: "WRONG_OMR_SHEET",
                            conflictingPackageId: resultPkg.id,
                            conflictingAnswers: item.answers || {},
                            conflictingScore: Number(item.rawScore) || 0,
                            conflictingExaminerId: resolvedUserId,
                            conflictingDeviceId: cleanDeviceId,
                            status: "OPEN",
                            incomingPayload: {
                                sheetBarcode: rawBarcode,
                                expectedExamId: String(examId),
                                expectedExamCode,
                                reason: `Dedicated sheet barcode "${rawBarcode}" does not belong to exam "${expectedExamCode}".`,
                            },
                            schoolId,
                        },
                    });
                    continue;
                }
                if (matchedSheet.examId !== String(examId)) {
                    conflictsCount++;
                    await (prisma as any).resultConflict.create({
                        data: {
                            examId: String(examId),
                            studentId: matchedSheet.studentId,
                            studentIdentifier:
                                resolvedStudentIdentifier || matchedSheet.studentIdentifier,
                            conflictType: "BARCODE_EXAM_MISMATCH",
                            conflictingPackageId: resultPkg.id,
                            conflictingAnswers: item.answers || {},
                            conflictingScore: Number(item.rawScore) || 0,
                            conflictingExaminerId: resolvedUserId,
                            conflictingDeviceId: cleanDeviceId,
                            status: "OPEN",
                            incomingPayload: {
                                sheetBarcode: rawBarcode,
                                expectedExamId: String(examId),
                                sheetExamId: matchedSheet.examId,
                                rawScore: Number(item.rawScore) || 0,
                                answers: item.answers || {},
                            },
                            schoolId,
                        },
                    });
                    continue;
                }
                matchedSheetId = matchedSheet.id;
                resolvedStudentId = matchedSheet.studentId;
                resolvedStudentIdentifier =
                    matchedSheet.studentIdentifier || resolvedStudentIdentifier;
            } else if (normalizeMarkingMode(exam.markingMode) === "AUTOMATIC") {
                // Guard 3: Automatic-mode exams require a valid issued candidate sheet for this exam
                const issuedForStudent = await (prisma as any).omrStudentSheet.findFirst({
                    where: {
                        examId: String(examId),
                        schoolId,
                        OR: [
                            ...(resolvedStudentId ? [{ studentId: resolvedStudentId }] : []),
                            ...(resolvedStudentIdentifier
                                ? [
                                      {
                                          studentIdentifier: {
                                              equals: resolvedStudentIdentifier,
                                              mode: "insensitive",
                                          },
                                      },
                                  ]
                                : []),
                        ],
                    },
                });
                if (!issuedForStudent) {
                    conflictsCount++;
                    await (prisma as any).resultConflict.create({
                        data: {
                            examId: String(examId),
                            studentId: resolvedStudentId,
                            studentIdentifier: resolvedStudentIdentifier || "UNVERIFIED-SHEET",
                            conflictType: "WRONG_OMR_SHEET",
                            conflictingPackageId: resultPkg.id,
                            conflictingAnswers: item.answers || {},
                            conflictingScore: Number(item.rawScore) || 0,
                            conflictingExaminerId: resolvedUserId,
                            conflictingDeviceId: cleanDeviceId,
                            status: "OPEN",
                            incomingPayload: {
                                expectedExamId: String(examId),
                                expectedExamCode,
                                reason: `Candidate has no issued OMR sheet in exam "${expectedExamCode}".`,
                            },
                            schoolId,
                        },
                    });
                    continue;
                }
                matchedSheetId = issuedForStudent.id;
                resolvedStudentId = issuedForStudent.studentId;
            }

            if (!resolvedStudentIdentifier) continue;

            const existingItem = await (prisma as any).resultItem.findUnique({
                where: {
                    examId_studentIdentifier: {
                        examId: String(examId),
                        studentIdentifier: resolvedStudentIdentifier,
                    },
                },
            });

            if (exam.status === "COMPLETED" && existingItem?.status !== "REJECTED") {
                conflictsCount++;
                await (prisma as any).resultConflict.create({
                    data: {
                        examId: String(examId),
                        studentId: resolvedStudentId,
                        studentIdentifier: resolvedStudentIdentifier,
                        conflictType: "EXAM_GRADING_CLOSED",
                        existingResultItemId: existingItem?.id || null,
                        conflictingPackageId: resultPkg.id,
                        conflictingAnswers: item.answers || {},
                        conflictingScore: Number(item.rawScore) || 0,
                        conflictingExaminerId: resolvedUserId,
                        conflictingDeviceId: cleanDeviceId,
                        status: "OPEN",
                        incomingPayload: {
                            rawScore: Number(item.rawScore) || 0,
                            percentage: Number(item.percentage) || 0,
                            answers: item.answers || {},
                            reason:
                                "This exam has completed grading and submission. Only scripts rejected by an admin can be re-graded.",
                        },
                        schoolId,
                    },
                });
                continue;
            }

            if (existingItem && existingItem.status !== "REJECTED") {
                const existingAnswersStr = JSON.stringify(existingItem.answers || {});
                const incomingAnswersStr = JSON.stringify(item.answers || {});

                if (existingAnswersStr !== incomingAnswersStr) {
                    await (prisma as any).resultConflict.create({
                        data: {
                            examId: String(examId),
                            studentId: resolvedStudentId,
                            studentIdentifier: resolvedStudentIdentifier,
                            conflictType: "DUPLICATE_SCAN_MISMATCH",
                            existingResultItemId: existingItem.id,
                            conflictingPackageId: resultPkg.id,
                            conflictingAnswers: item.answers || {},
                            conflictingScore: Number(item.rawScore) || 0,
                            conflictingExaminerId: resolvedUserId,
                            conflictingDeviceId: cleanDeviceId,
                            status: "OPEN",
                            existingPayload: {
                                rawScore: existingItem.rawScore,
                                percentage: existingItem.percentage,
                                answers: existingItem.answers,
                            },
                            incomingPayload: {
                                rawScore: Number(item.rawScore) || 0,
                                percentage: Number(item.percentage) || 0,
                                answers: item.answers || {},
                                ...(rawBarcode ? { sheetBarcode: rawBarcode } : {}),
                            },
                            schoolId,
                        },
                    });
                    conflictsCount++;
                    continue;
                }
            }

            const totalMarks = Number(item.totalMarks) || Number(exam.totalMarks) || 100;
            const rawScore = Number(item.rawScore) || 0;
            const percentage = Number(item.percentage) || 0;
            const grade =
                (item.grade && String(item.grade).trim()) ||
                resolveGradeFromPercentage(percentage, gradeRules);
            const confidence = Number(item.confidence) || 0.99;
            const flagged = Boolean(item.flaggedForReview);
            const flagReasons = Array.isArray(item.flagReasons) ? item.flagReasons : [];

            const scanMetadata = {
                markingMode: rawBarcode ? "AUTOMATIC" : "MANUAL",
                ...(rawBarcode ? { sheetBarcode: rawBarcode } : {}),
                deviceId: cleanDeviceId,
                scannedAt: item.scannedAt || null,
                ...(item.scanMetadata && typeof item.scanMetadata === "object"
                    ? item.scanMetadata
                    : {}),
            };

            await (prisma as any).resultItem.upsert({
                where: {
                    examId_studentIdentifier: {
                        examId: String(examId),
                        studentIdentifier: resolvedStudentIdentifier,
                    },
                },
                update: {
                    studentId: resolvedStudentId || undefined,
                    registrationNumber: resolvedStudentIdentifier,
                    rawScore,
                    maxScore: totalMarks,
                    totalMarks,
                    percentage,
                    grade,
                    correctCount: Number(item.correctCount) || 0,
                    wrongCount: Number(item.wrongCount) || 0,
                    blankCount: Number(item.blankCount) || 0,
                    invalidCount: Number(item.invalidCount) || 0,
                    confidence,
                    confidenceScore: confidence,
                    isFlagged: flagged,
                    flaggedForReview: flagged,
                    flagReasons,
                    answers: item.answers || {},
                    extractedAnswers: item.extractedAnswers || item.answers || {},
                    scanMetadata,
                    status: "REVIEWED",
                    rejectionReason: null,
                    rejectedAt: null,
                    rejectedById: null,
                    rejectedByName: null,
                    resultPackageId: resultPkg.id,
                },
                create: {
                    studentIdentifier: resolvedStudentIdentifier,
                    registrationNumber: resolvedStudentIdentifier,
                    studentId: resolvedStudentId,
                    rawScore,
                    maxScore: totalMarks,
                    totalMarks,
                    percentage,
                    grade,
                    correctCount: Number(item.correctCount) || 0,
                    wrongCount: Number(item.wrongCount) || 0,
                    blankCount: Number(item.blankCount) || 0,
                    invalidCount: Number(item.invalidCount) || 0,
                    confidence,
                    confidenceScore: confidence,
                    isFlagged: flagged,
                    flaggedForReview: flagged,
                    flagReasons,
                    answers: item.answers || {},
                    extractedAnswers: item.extractedAnswers || item.answers || {},
                    scanMetadata,
                    status: "REVIEWED",
                    rejectionReason: null,
                    rejectedAt: null,
                    rejectedById: null,
                    rejectedByName: null,
                    resultPackageId: resultPkg.id,
                    examId: String(examId),
                    schoolId,
                },
            });

            await (prisma as any).omrStudentSheet.updateMany({
                where: matchedSheetId
                    ? { id: matchedSheetId, schoolId }
                    : {
                        examId: String(examId),
                        schoolId,
                        OR: [
                            ...(resolvedStudentId ? [{ studentId: resolvedStudentId }] : []),
                            { studentIdentifier: resolvedStudentIdentifier },
                        ],
                    },
                data: {
                    status: "GRADED",
                    gradedAt: new Date(),
                },
            });

            ingestedCount++;
        }

        await (prisma as any).resultPackage.update({
            where: { id: resultPkg.id },
            data: {
                processedSheets: ingestedCount,
                status: conflictsCount > 0 ? "completed_with_conflicts" : "completed",
            },
        });

        const lifecycle = await syncExamCompletionStatus(
            prisma,
            String(examId),
            schoolId
        );

        return NextResponse.json(
            {
                success: true,
                batchId,
                resultPackageId: resultPkg.id,
                ingestedCount,
                conflictsCount,
                examStatus: lifecycle?.status || exam.status,
                gradingClosed: lifecycle?.gradingClosed ?? false,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("[Web OMR Ingest] Error:", error);
        return NextResponse.json(
            { error: "Failed to ingest OMR result batch." },
            { status: 500 }
        );
    }
}
