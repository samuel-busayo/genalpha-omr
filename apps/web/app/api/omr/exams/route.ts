import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import { authenticateOmrRequest } from "@/lib/omr-token";
import {
    buildStudentSheetBarcode,
    normalizeMarkingMode,
    resolveExamPeriodLabels,
} from "@/lib/omr-sheets";

export async function OPTIONS() {
    return omrOptionsResponse();
}

function parseKnownPackagesParam(req: Request): Map<string, string> {
    const map = new Map<string, string>();
    try {
        const { searchParams } = new URL(req.url);
        const raw =
            searchParams.get("known") || req.headers.get("x-omr-known-packages") || "";
        if (!raw) return map;
        for (const pair of raw.split(",")) {
            const trimmed = pair.trim();
            if (!trimmed) continue;
            const sep = trimmed.indexOf(":");
            if (sep > 0) {
                const examId = trimmed.slice(0, sep).trim();
                const hash = trimmed.slice(sep + 1).trim();
                if (examId && hash) map.set(examId, hash);
            }
        }
    } catch {
        // Ignore malformed known param
    }
    return map;
}

export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const requestedSchoolId = String(searchParams.get("schoolId") || "").trim();
        const compactMode = searchParams.get("compact") === "1";
        const includeState = searchParams.get("includeState") === "1";
        const knownHashByExamId = parseKnownPackagesParam(req);

        const auth = await authenticateOmrRequest(req, requestedSchoolId || undefined);
        if (!auth.ok) {
            return omrJson({ error: auth.error }, { status: auth.status });
        }

        const schoolId = requestedSchoolId || auth.context.user.schoolId;
        const userId = auth.context.user.id;
        const examinerProfileId = auth.context.user.examinerProfileId;
        const assignedSet = new Set(auth.context.user.assignedExamIds);

        // Fetch lightweight exam definitions first so heavy secondary queries stay strictly scoped
        const exams = await (prisma as any).omrExam.findMany({
            where: {
                schoolId,
                status: { in: ["PUBLISHED", "ACTIVE", "COMPLETED"] },
            },
            orderBy: { createdAt: "desc" },
            include: {
                subject: { select: { id: true, name: true, code: true } },
                class: { select: { id: true, name: true } },
                classArm: { select: { id: true, name: true } },
                examiner: { select: { id: true, firstName: true, lastName: true } },
                session: {
                    select: {
                        id: true,
                        name: true,
                        terms: { select: { id: true, name: true } },
                    },
                },
                packages: {
                    orderBy: { version: "desc" },
                    take: 1,
                    select: compactMode
                        ? {
                              version: true,
                              packageHash: true,
                              signature: true,
                          }
                        : {
                              version: true,
                              packageHash: true,
                              signature: true,
                              manifestJson: true,
                          },
                },
            },
        });

        const examIds: string[] = exams.map((e: any) => e.id);
        const changedClassIds = new Set<string>();
        const automaticExamIds: string[] = [];
        let hasUnchangedMismatch = false;

        for (const exam of exams) {
            const latestPkg = exam.packages?.[0] || null;
            const markingMode = normalizeMarkingMode(exam.markingMode);
            const pkgHash = latestPkg?.packageHash || "";
            const pkgVer = latestPkg?.version || 1;
            const knownMatch =
                Boolean(pkgHash) &&
                knownHashByExamId.get(exam.id) === `${pkgHash}:${pkgVer}:${markingMode}`;

            if (!knownMatch) {
                hasUnchangedMismatch = true;
                if (exam.classId) changedClassIds.add(exam.classId);
            }
            if (markingMode === "AUTOMATIC") {
                automaticExamIds.push(exam.id);
                if (exam.classId) changedClassIds.add(exam.classId);
            }
        }

        const scopedClassIds = Array.from(changedClassIds);

        const [
            gradingSystems,
            examResultItems,
            allStudents,
            existingSheets,
            openConflictsCount,
            cloudPackagesRaw,
            rejectedRaw,
        ] = await Promise.all([
            hasUnchangedMismatch
                ? (prisma as any).gradingSystem.findMany({
                      where: { schoolId },
                      orderBy: [{ isDefault: "desc" }],
                      take: 1,
                      include: { rules: { orderBy: { minScore: "desc" } } },
                  })
                : Promise.resolve([]),
            examIds.length > 0
                ? (prisma as any).resultItem.findMany({
                      where: { schoolId, examId: { in: examIds } },
                      select: {
                          examId: true,
                          studentId: true,
                          studentIdentifier: true,
                          status: true,
                          createdAt: true,
                      },
                  })
                : Promise.resolve([]),
            scopedClassIds.length > 0
                ? (prisma as any).studentProfile.findMany({
                      where: { schoolId, classId: { in: scopedClassIds } },
                      orderBy: [{ fullName: "asc" }],
                      select: {
                          id: true,
                          classId: true,
                          classArmId: true,
                          admissionNumber: true,
                          fullName: true,
                      },
                  })
                : Promise.resolve([]),
            automaticExamIds.length > 0
                ? (prisma as any).omrStudentSheet.findMany({
                      where: { schoolId, examId: { in: automaticExamIds } },
                      select: {
                          examId: true,
                          studentId: true,
                          barcode: true,
                      },
                  })
                : Promise.resolve([]),
            includeState
                ? (prisma as any).resultConflict.count({
                      where: { schoolId, status: "OPEN" },
                  })
                : Promise.resolve(0),
            includeState
                ? (prisma as any).resultPackage.findMany({
                      where: {
                          schoolId,
                          examinerId: userId,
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
                                  conflicts: true,
                              },
                          },
                      },
                  })
                : Promise.resolve([]),
            includeState
                ? (prisma as any).resultItem.findMany({
                      where: {
                          schoolId,
                          status: "REJECTED",
                          OR: [
                              { resultPackage: { examinerId: userId } },
                              ...(examinerProfileId
                                  ? [{ exam: { examinerId: examinerProfileId } }]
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
                  })
                : Promise.resolve([]),
        ]);

        const gradeRules = (gradingSystems?.[0]?.rules || []).map((r: any) => ({
            minScore: Number(r.minScore),
            maxScore: Number(r.maxScore),
            grade: String(r.grade),
            remark: r.remark ? String(r.remark) : undefined,
        }));

        // Index resultItems by examId in memory
        const resultItemsByExam = new Map<string, any[]>();
        for (const ri of examResultItems) {
            const list = resultItemsByExam.get(ri.examId) || [];
            list.push(ri);
            resultItemsByExam.set(ri.examId, list);
        }

        // Index students by classId and classId:armId in memory
        const studentsByClass = new Map<string, any[]>();
        const studentsByClassArm = new Map<string, any[]>();
        for (const st of allStudents) {
            const cList = studentsByClass.get(st.classId) || [];
            cList.push(st);
            studentsByClass.set(st.classId, cList);
            if (st.classArmId) {
                const armKey = `${st.classId}:${st.classArmId}`;
                const aList = studentsByClassArm.get(armKey) || [];
                aList.push(st);
                studentsByClassArm.set(armKey, aList);
            }
        }

        // Index existing sheet barcodes by examId -> Map<studentId, barcode>
        const sheetsByExam = new Map<string, Map<string, string>>();
        for (const sh of existingSheets) {
            let m = sheetsByExam.get(sh.examId);
            if (!m) {
                m = new Map<string, string>();
                sheetsByExam.set(sh.examId, m);
            }
            m.set(sh.studentId, sh.barcode);
        }

        // Collect all missing automatic-mode student sheets across all exams and create in ONE single query
        const missingSheetsToCreate: any[] = [];
        const studentsPerExam = new Map<string, any[]>();

        for (const exam of exams) {
            const examResults = resultItemsByExam.get(exam.id) || [];
            const students = exam.classArmId
                ? studentsByClassArm.get(`${exam.classId}:${exam.classArmId}`) || []
                : studentsByClass.get(exam.classId) || [];
            studentsPerExam.set(exam.id, students);

            const markingMode = normalizeMarkingMode(exam.markingMode);
            if (markingMode !== "AUTOMATIC" || students.length === 0) continue;

            let barcodeMap = sheetsByExam.get(exam.id);
            if (!barcodeMap) {
                barcodeMap = new Map<string, string>();
                sheetsByExam.set(exam.id, barcodeMap);
            }

            const gradedByStudentId = new Map<string, Date>();
            const gradedByIdentifier = new Map<string, Date>();
            for (const r of examResults) {
                if (r.studentId) gradedByStudentId.set(r.studentId, r.createdAt);
                if (r.studentIdentifier) {
                    gradedByIdentifier.set(
                        String(r.studentIdentifier).toUpperCase(),
                        r.createdAt
                    );
                }
            }

            for (const s of students) {
                if (barcodeMap.has(s.id)) continue;
                const barcode = buildStudentSheetBarcode(exam.examCode, exam.id, s.id);
                barcodeMap.set(s.id, barcode);
                const fullName = String(s.fullName || "").trim();
                const gradedAt =
                    gradedByStudentId.get(s.id) ||
                    gradedByIdentifier.get(String(s.admissionNumber || "").toUpperCase()) ||
                    null;
                missingSheetsToCreate.push({
                    schoolId,
                    examId: exam.id,
                    studentId: s.id,
                    studentIdentifier: s.admissionNumber,
                    studentName: fullName || s.admissionNumber,
                    barcode,
                    status: gradedAt ? "GRADED" : "ISSUED",
                    gradedAt,
                });
            }
        }

        if (missingSheetsToCreate.length > 0) {
            await (prisma as any).omrStudentSheet.createMany({
                data: missingSheetsToCreate,
                skipDuplicates: true,
            });
        }

        const enriched = exams.map((exam: any) => {
            const students = studentsPerExam.get(exam.id) || [];
            const latestPkg = exam.packages?.[0] || null;
            const markingMode = normalizeMarkingMode(exam.markingMode);
            const periodLabels = resolveExamPeriodLabels(exam);
            const barcodeByStudentId = sheetsByExam.get(exam.id) || new Map<string, string>();

            const allItems: Array<{
                studentId: string | null;
                studentIdentifier: string;
                status: string;
            }> = resultItemsByExam.get(exam.id) || [];
            const activeItems = allItems.filter((ri) => ri.status !== "REJECTED");
            const rejectedScriptsCount = allItems.length - activeItems.length;
            const studentAdmById = new Map<string, string>(
                students.map((s: any) => [s.id, String(s.admissionNumber || "").trim()])
            );
            const gradedIdentifierSet = new Set<string>();
            for (const ri of activeItems) {
                const cleanIdent = String(ri.studentIdentifier || "").trim();
                if (cleanIdent) gradedIdentifierSet.add(cleanIdent);
                if (ri.studentId && studentAdmById.has(ri.studentId)) {
                    const adm = studentAdmById.get(ri.studentId)!;
                    if (adm) gradedIdentifierSet.add(adm);
                }
            }
            const gradedStudentIdentifiers = Array.from(gradedIdentifierSet);
            const gradingClosed = exam.status === "COMPLETED" && rejectedScriptsCount === 0;

            const isAssignedToMe = Boolean(
                examinerProfileId &&
                    (exam.examinerId === examinerProfileId || assignedSet.has(exam.id))
            );
            const assignmentScope = isAssignedToMe
                ? "ASSIGNED_TO_YOU"
                : !exam.examinerId
                  ? "OPEN_CAMPUS"
                  : "ASSIGNED_TO_OTHER";

            const pkgHash = latestPkg?.packageHash || "";
            const pkgVer = latestPkg?.version || 1;
            const pkgSig = latestPkg?.signature || "";
            const knownMatch =
                pkgHash &&
                knownHashByExamId.get(exam.id) === `${pkgHash}:${pkgVer}:${markingMode}`;

            if (knownMatch) {
                return {
                    id: exam.id,
                    examCode: exam.examCode,
                    unchanged: true,
                    status: exam.status,
                    markingMode,
                    assignmentScope,
                    isAssignedToMe,
                    assignedExaminerId: exam.examinerId || null,
                    assignedExaminerName: exam.examiner
                        ? `${exam.examiner.firstName} ${exam.examiner.lastName}`.trim()
                        : null,
                    gradedSheetsCount: activeItems.length,
                    gradedStudentIdentifiers,
                    rejectedScriptsCount,
                    gradingClosed,
                    packageVersion: pkgVer,
                    packageHash: pkgHash,
                    signature: pkgSig,
                };
            }

            return {
                id: exam.id,
                examCode: exam.examCode,
                title: exam.title,
                status: exam.status,
                markingMode,
                assignmentScope,
                isAssignedToMe,
                assignedExaminerId: exam.examinerId || null,
                assignedExaminerName: exam.examiner
                    ? `${exam.examiner.firstName} ${exam.examiner.lastName}`.trim()
                    : null,
                sessionName: periodLabels.sessionName || null,
                termName: periodLabels.termName || "First Term",
                durationMinutes: exam.durationMinutes || 60,
                subjectName: exam.subject?.name || "General",
                subjectCode: exam.subject?.code || "GEN",
                className: exam.class?.name || "Class",
                classArmName: exam.classArm?.name || null,
                totalQuestions: exam.totalQuestions,
                optionsCount: exam.optionsCount,
                totalMarks: exam.totalMarks,
                passingScore: exam.passingScore,
                scoringType: exam.scoringType,
                negativeMarkValue: exam.negativeMarkValue,
                multipleBubbleRule: exam.multipleBubbleRule,
                unansweredRule: exam.unansweredRule,
                answerKey: exam.answerKey || {},
                layoutConfig: exam.layoutConfig || {},
                gradeRules,
                gradedSheetsCount: activeItems.length,
                gradedStudentIdentifiers,
                rejectedScriptsCount,
                gradingClosed,
                packageVersion: pkgVer,
                packageHash: pkgHash,
                signature: pkgSig,
                packageManifest: compactMode ? null : latestPkg?.manifestJson || null,
                students: students.map((s: any) => ({
                    id: s.id,
                    admissionNumber: s.admissionNumber,
                    fullName: s.fullName,
                    ...(barcodeByStudentId.has(s.id)
                        ? { sheetBarcode: barcodeByStudentId.get(s.id) }
                        : {}),
                })),
            };
        });

        if (!includeState) {
            return omrJson({
                exams: enriched,
                count: enriched.length,
            });
        }

        const rejectedNeedBarcodes = (rejectedRaw as any[]).filter(
            (ri: any) => !(ri.scanMetadata as any)?.sheetBarcode
        );
        const rejectedFallbackExamIds = Array.from(
            new Set(
                rejectedNeedBarcodes
                    .map((ri: any) => String(ri.examId))
                    .filter((eid) => !sheetsByExam.has(eid))
            )
        );
        const extraRejectedSheets =
            rejectedFallbackExamIds.length > 0
                ? await (prisma as any).omrStudentSheet.findMany({
                      where: { schoolId, examId: { in: rejectedFallbackExamIds } },
                      select: {
                          examId: true,
                          studentId: true,
                          studentIdentifier: true,
                          barcode: true,
                      },
                  })
                : [];
        const extraBarcodeMap = new Map<string, string>();
        for (const sh of extraRejectedSheets) {
            if (sh.studentId) extraBarcodeMap.set(`${sh.examId}:${sh.studentId}`, sh.barcode);
            if (sh.studentIdentifier) {
                extraBarcodeMap.set(`${sh.examId}:${sh.studentIdentifier}`, sh.barcode);
            }
        }

        const cloudPackages = (cloudPackagesRaw as any[]).map((rp: any) => ({
            id: rp.id,
            examId: rp.examId,
            examTitle: rp.exam?.title || "OMR Examination",
            examCode: rp.exam?.examCode || "OMR",
            totalSheets: rp.totalSheets,
            processedSheets: rp.processedSheets,
            conflictsCount: rp._count?.conflicts || 0,
            status: rp.status,
            uploadedAt: rp.syncedAt.toISOString(),
        }));

        const rejectedItems = (rejectedRaw as any[]).map((ri: any) => {
            const lookupFromSheets =
                ri.studentId ? sheetsByExam.get(ri.examId)?.get(ri.studentId) : undefined;
            const lookupExtra =
                (ri.studentId ? extraBarcodeMap.get(`${ri.examId}:${ri.studentId}`) : undefined) ||
                extraBarcodeMap.get(`${ri.examId}:${ri.studentIdentifier}`);
            const barcode =
                (ri.scanMetadata as any)?.sheetBarcode || lookupFromSheets || lookupExtra;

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

        const portalSummary = {
            publishedExams: enriched.length,
            assignedToMe: enriched.filter((e: any) => e.isAssignedToMe).length,
            totalGraded: enriched.reduce(
                (acc: number, e: any) => acc + Number(e.gradedSheetsCount || 0),
                0
            ),
            openConflicts: Number(openConflictsCount || 0),
        };

        return omrJson({
            exams: enriched,
            count: enriched.length,
            cloudPackages,
            rejectedItems,
            portalSummary,
        });
    } catch (error) {
        console.error("[Web OMR Exams] Error:", error);
        return omrJson(
            { error: "Failed to fetch OMR examinations." },
            { status: 500 }
        );
    }
}
