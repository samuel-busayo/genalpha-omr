import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authenticateOmrRequest } from "@/lib/omr-token";

export async function GET(
    req: Request,
    context: { params: Promise<{ examinerId: string }> }
) {
    try {
        const { searchParams } = new URL(req.url);
        const requestedSchoolId = String(searchParams.get("schoolId") || "").trim();
        const summaryOnly = searchParams.get("summaryOnly") === "1";

        const auth = await authenticateOmrRequest(req, requestedSchoolId || undefined);
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const { examinerId } = await context.params;
        const schoolId = requestedSchoolId || auth.context.user.schoolId;

        let targetUserId = auth.context.user.id;
        let targetExaminerProfileId = auth.context.user.examinerProfileId || null;

        if (examinerId && examinerId !== "me") {
            const prof = await (prisma as any).examinerProfile.findFirst({
                where: {
                    schoolId,
                    OR: [{ id: examinerId }, { userId: examinerId }],
                },
                select: { id: true, userId: true },
            });
            const resolved = prof?.userId || examinerId;
            if (resolved !== auth.context.user.id) {
                return NextResponse.json(
                    { error: "Forbidden: cannot access another examiner's history." },
                    { status: 403 }
                );
            }
            targetUserId = resolved;
            targetExaminerProfileId = prof?.id || targetExaminerProfileId;
        }

        const [resultPackages, items, rejectedRaw] = await Promise.all([
            (prisma as any).resultPackage.findMany({
                where: {
                    schoolId,
                    examinerId: targetUserId,
                },
                orderBy: { syncedAt: "desc" },
                take: 30,
                include: {
                    exam: {
                        select: {
                            title: true,
                            examCode: true,
                        },
                    },
                    _count: {
                        select: {
                            items: true,
                            conflicts: true,
                        },
                    },
                },
            }),
            summaryOnly
                ? Promise.resolve([])
                : (prisma as any).resultItem.findMany({
                      where: {
                          schoolId,
                          resultPackage: { examinerId: targetUserId },
                      },
                      orderBy: { updatedAt: "desc" },
                      take: 100,
                      include: {
                          exam: {
                              select: {
                                  id: true,
                                  title: true,
                                  examCode: true,
                                  subject: { select: { name: true } },
                              },
                          },
                          student: {
                              select: {
                                  fullName: true,
                              },
                          },
                      },
                  }),
            (prisma as any).resultItem.findMany({
                where: {
                    schoolId,
                    status: "REJECTED",
                    OR: [
                        { resultPackage: { examinerId: targetUserId } },
                        ...(targetExaminerProfileId
                            ? [{ exam: { examinerId: targetExaminerProfileId } }]
                            : []),
                        { exam: { examinerId: null } },
                    ],
                },
                orderBy: [{ rejectedAt: "desc" }, { updatedAt: "desc" }],
                take: 100,
                include: {
                    exam: {
                        select: {
                            id: true,
                            title: true,
                            examCode: true,
                            subject: { select: { name: true } },
                        },
                    },
                    student: {
                        select: {
                            id: true,
                            fullName: true,
                            admissionNumber: true,
                        },
                    },
                },
            }),
        ]);

        const studentSheets = rejectedRaw.length
            ? await (prisma as any).omrStudentSheet.findMany({
                  where: {
                      schoolId,
                      examId: { in: rejectedRaw.map((r: any) => r.examId) },
                  },
                  select: {
                      examId: true,
                      studentId: true,
                      studentIdentifier: true,
                      barcode: true,
                  },
              })
            : [];

        const sheetBarcodeMap = new Map<string, string>();
        for (const sh of studentSheets) {
            if (sh.studentId) {
                sheetBarcodeMap.set(`${sh.examId}:${sh.studentId}`, sh.barcode);
            }
            if (sh.studentIdentifier) {
                sheetBarcodeMap.set(`${sh.examId}:${sh.studentIdentifier}`, sh.barcode);
            }
        }

        const packages = resultPackages.map((rp: any) => ({
            id: rp.id,
            examId: rp.examId,
            batchId: rp.batchId,
            examTitle: rp.exam?.title || "OMR Examination",
            examCode: rp.exam?.examCode || "OMR",
            totalSheets: rp.totalSheets,
            processedSheets: rp.processedSheets,
            flaggedSheets: rp.flaggedSheets,
            conflictsCount: rp._count?.conflicts || 0,
            status: rp.status,
            uploadedAt: rp.syncedAt.toISOString(),
            syncedAt: rp.syncedAt.toISOString(),
        }));

        const mappedItems = items.map((ri: any) => ({
            id: ri.id,
            examId: ri.examId,
            examCode: ri.exam?.examCode || "OMR",
            examTitle: ri.exam?.title || "OMR Examination",
            subjectName: ri.exam?.subject?.name || "Subject",
            studentId: ri.studentId || undefined,
            studentIdentifier: ri.studentIdentifier,
            studentName: ri.student?.fullName || ri.studentIdentifier,
            sheetBarcode: (ri.scanMetadata as any)?.sheetBarcode || undefined,
            answers: ri.answers || {},
            rawScore: ri.rawScore,
            totalMarks: ri.totalMarks,
            percentage: ri.percentage,
            grade: ri.grade,
            correctCount: ri.correctCount,
            wrongCount: ri.wrongCount,
            blankCount: ri.blankCount,
            invalidCount: ri.invalidCount,
            flaggedForReview: ri.flaggedForReview,
            status: ri.status,
            rejectionReason: ri.rejectionReason || null,
            rejectedAt: ri.rejectedAt ? ri.rejectedAt.toISOString() : null,
            rejectedByName: ri.rejectedByName || null,
            syncedAt: ri.updatedAt.toISOString(),
        }));

        const rejectedItems = rejectedRaw.map((ri: any) => {
            const lookupById = ri.studentId
                ? sheetBarcodeMap.get(`${ri.examId}:${ri.studentId}`)
                : undefined;
            const lookupByIdent = sheetBarcodeMap.get(
                `${ri.examId}:${ri.studentIdentifier}`
            );
            const barcode =
                (ri.scanMetadata as any)?.sheetBarcode || lookupById || lookupByIdent;

            return {
                id: ri.id,
                examId: ri.examId,
                examCode: ri.exam?.examCode || "OMR",
                examTitle: ri.exam?.title || "OMR Examination",
                subjectName: ri.exam?.subject?.name || "Subject",
                studentId: ri.studentId || undefined,
                studentIdentifier: ri.student?.admissionNumber || ri.studentIdentifier,
                studentName: ri.student?.fullName || ri.studentIdentifier,
                ...(barcode ? { sheetBarcode: barcode } : {}),
                answers: ri.answers || {},
                rawScore: ri.rawScore,
                totalMarks: ri.totalMarks,
                percentage: ri.percentage,
                grade: ri.grade,
                correctCount: ri.correctCount,
                wrongCount: ri.wrongCount,
                blankCount: ri.blankCount,
                invalidCount: ri.invalidCount,
                rejectionReason:
                    ri.rejectionReason || "Rejected by administrator — please re-grade script.",
                rejectedAt: (ri.rejectedAt || ri.updatedAt).toISOString(),
                rejectedByName: ri.rejectedByName || "Administrator",
                syncedAt: ri.updatedAt.toISOString(),
            };
        });

        return NextResponse.json({
            packages,
            items: mappedItems,
            rejectedItems,
        });
    } catch (error) {
        return NextResponse.json(
            { error: "Failed to fetch examiner history." },
            { status: 500 }
        );
    }
}
