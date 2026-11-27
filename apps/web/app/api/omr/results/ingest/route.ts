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

        // Batch-prefetch candidate sheets and existing result items for this exam in ONE parallel roundtrip
        const incomingBarcodes = Array.from(
            new Set(
                items
                    .map((it: any) => String(it?.sheetBarcode || "").trim().toUpperCase())
                    .filter(Boolean)
            )
        );
        const incomingIdentifiers = Array.from(
            new Set(
                items
                    .map((it: any) => String(it?.studentIdentifier || "").trim())
                    .filter(Boolean)
            )
        );

        const [prefetchedSheets, prefetchedResultItems] = await Promise.all([
            (prisma as any).omrStudentSheet.findMany({
                where: {
                    schoolId,
                    OR: [
                        { examId: String(examId) },
                        ...(incomingBarcodes.length > 0
                            ? [{ barcode: { in: incomingBarcodes } }]
                            : []),
                    ],
                },
                select: {
                    id: true,
                    examId: true,
                    studentId: true,
                    studentIdentifier: true,
                    barcode: true,
                },
            }),
            (prisma as any).resultItem.findMany({
                where: {
                    schoolId,
                    examId: String(examId),
                    ...(incomingIdentifiers.length > 0
                        ? { studentIdentifier: { in: incomingIdentifiers } }
                        : {}),
                },
                select: {
                    id: true,
                    studentIdentifier: true,
                    status: true,
                    answers: true,
                    rawScore: true,
                    percentage: true,
                },
            }),
        ]);

        const sheetByBarcode = new Map<string, any>();
        const sheetByExamStudentId = new Map<string, any>();
        const sheetByExamIdentLower = new Map<string, any>();
        for (const sh of prefetchedSheets) {
            if (sh.barcode) sheetByBarcode.set(String(sh.barcode).toUpperCase(), sh);
            if (sh.examId === String(examId)) {
                if (sh.studentId) sheetByExamStudentId.set(sh.studentId, sh);
                if (sh.studentIdentifier) {
                    sheetByExamIdentLower.set(String(sh.studentIdentifier).toLowerCase(), sh);
                }
            }
        }
        const existingByIdentifier = new Map<string, any>(
            prefetchedResultItems.map((ri: any) => [String(ri.studentIdentifier), ri])
        );
        const isAutomaticMode = normalizeMarkingMode(exam.markingMode) === "AUTOMATIC";

        const conflictsToCreate: any[] = [];
        const matchedSheetIdsToMark = new Set<string>();
        const upsertTargets: Array<{
            ident: string;
            studentId: string | null;
            update: Record<string, any>;
            create: Record<string, any>;
        }> = [];
        const processedIdentsInBatch = new Set<string>();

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
                conflictsToCreate.push({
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
                });
                continue;
            }

            if (rawBarcode) {
                const matchedSheet = sheetByBarcode.get(rawBarcode);
                if (!matchedSheet) {
                    conflictsCount++;
                    conflictsToCreate.push({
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
                    });
                    continue;
                }
                if (matchedSheet.examId !== String(examId)) {
                    conflictsCount++;
                    conflictsToCreate.push({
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
                    });
                    continue;
                }
                matchedSheetId = matchedSheet.id;
                resolvedStudentId = matchedSheet.studentId;
                resolvedStudentIdentifier =
                    matchedSheet.studentIdentifier || resolvedStudentIdentifier;
            } else if (isAutomaticMode) {
                const issuedForStudent =
                    (resolvedStudentId ? sheetByExamStudentId.get(resolvedStudentId) : null) ||
                    (resolvedStudentIdentifier
                        ? sheetByExamIdentLower.get(resolvedStudentIdentifier.toLowerCase())
                        : null);
                if (!issuedForStudent) {
                    conflictsCount++;
                    conflictsToCreate.push({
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
                    });
                    continue;
                }
                matchedSheetId = issuedForStudent.id;
                resolvedStudentId = issuedForStudent.studentId;
            }

            if (!resolvedStudentIdentifier) continue;

            // If sheetBarcode resolved an identifier not in incomingIdentifiers, fetch or check map
            let existingItem = existingByIdentifier.get(resolvedStudentIdentifier);
            if (!existingItem && !incomingIdentifiers.includes(resolvedStudentIdentifier)) {
                existingItem = await (prisma as any).resultItem.findUnique({
                    where: {
                        examId_studentIdentifier: {
                            examId: String(examId),
                            studentIdentifier: resolvedStudentIdentifier,
                        },
                    },
                });
                if (existingItem) {
                    existingByIdentifier.set(resolvedStudentIdentifier, existingItem);
                }
            }

            if (exam.status === "COMPLETED" && existingItem?.status !== "REJECTED") {
                conflictsCount++;
                conflictsToCreate.push({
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
                });
                continue;
            }

            if (existingItem && existingItem.status !== "REJECTED") {
                const existingAnswersStr = JSON.stringify(existingItem.answers || {});
                const incomingAnswersStr = JSON.stringify(item.answers || {});

                if (existingAnswersStr !== incomingAnswersStr) {
                    conflictsToCreate.push({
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

            const sharedFields = {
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
            };

            // Track sheet ID to mark GRADED in bulk
            const resolvedSheetObj =
                (matchedSheetId ? { id: matchedSheetId } : null) ||
                (resolvedStudentId ? sheetByExamStudentId.get(resolvedStudentId) : null) ||
                sheetByExamIdentLower.get(resolvedStudentIdentifier.toLowerCase());
            if (resolvedSheetObj?.id) {
                matchedSheetIdsToMark.add(resolvedSheetObj.id);
            }

            if (!processedIdentsInBatch.has(resolvedStudentIdentifier)) {
                processedIdentsInBatch.add(resolvedStudentIdentifier);
                upsertTargets.push({
                    ident: resolvedStudentIdentifier,
                    studentId: resolvedStudentId,
                    update: {
                        studentId: resolvedStudentId || undefined,
                        ...sharedFields,
                    },
                    create: {
                        studentIdentifier: resolvedStudentIdentifier,
                        studentId: resolvedStudentId,
                        ...sharedFields,
                        examId: String(examId),
                        schoolId,
                    },
                });
            }
            ingestedCount++;
        }

        const gradedNow = new Date();
        const writes: Promise<any>[] = [];
        if (conflictsToCreate.length > 0) {
            writes.push(
                (prisma as any).resultConflict.createMany({ data: conflictsToCreate })
            );
        }
        if (upsertTargets.length > 0) {
            const newRows = upsertTargets.filter((t) => !existingByIdentifier.has(t.ident));
            const existingRows = upsertTargets.filter((t) => existingByIdentifier.has(t.ident));
            if (newRows.length > 0) {
                writes.push(
                    (prisma as any).resultItem.createMany({
                        data: newRows.map((r) => r.create),
                        skipDuplicates: true,
                    })
                );
            }
            if (existingRows.length > 0) {
                writes.push(
                    prisma.$transaction(
                        existingRows.map((r) =>
                            (prisma as any).resultItem.upsert({
                                where: {
                                    examId_studentIdentifier: {
                                        examId: String(examId),
                                        studentIdentifier: r.ident,
                                    },
                                },
                                update: r.update,
                                create: r.create,
                            })
                        )
                    )
                );
            }
        }
        if (matchedSheetIdsToMark.size > 0) {
            writes.push(
                (prisma as any).omrStudentSheet.updateMany({
                    where: {
                        id: { in: Array.from(matchedSheetIdsToMark) },
                        schoolId,
                    },
                    data: { status: "GRADED", gradedAt: gradedNow },
                })
            );
        }
        writes.push(
            (prisma as any).resultPackage.update({
                where: { id: resultPkg.id },
                data: {
                    processedSheets: ingestedCount,
                    status: conflictsCount > 0 ? "completed_with_conflicts" : "completed",
                },
            })
        );
        await Promise.all(writes);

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
