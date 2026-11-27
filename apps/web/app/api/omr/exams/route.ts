import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authenticateOmrRequest } from "@/lib/omr-token";
import {
    buildStudentSheetBarcode,
    normalizeMarkingMode,
    resolveExamPeriodLabels,
} from "@/lib/omr-sheets";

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
        const knownHashByExamId = parseKnownPackagesParam(req);

        const auth = await authenticateOmrRequest(req, requestedSchoolId || undefined);
        if (!auth.ok) {
            return NextResponse.json({ error: auth.error }, { status: auth.status });
        }

        const schoolId = requestedSchoolId || auth.context.user.schoolId;
        const examinerProfileId = auth.context.user.examinerProfileId;
        const assignedSet = new Set(auth.context.user.assignedExamIds);

        // Fetch grading rules, published exams, all campus students, and all issued sheets in ONE parallel batch
        const [gradingSystems, exams, allStudents, existingSheets] = await Promise.all([
            (prisma as any).gradingSystem.findMany({
                where: { schoolId },
                orderBy: [{ isDefault: "desc" }],
                take: 1,
                include: { rules: { orderBy: { minScore: "desc" } } },
            }),
            (prisma as any).omrExam.findMany({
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
                    resultItems: {
                        select: {
                            studentId: true,
                            studentIdentifier: true,
                            status: true,
                            createdAt: true,
                        },
                    },
                },
            }),
            (prisma as any).studentProfile.findMany({
                where: { schoolId },
                orderBy: [{ fullName: "asc" }],
                select: {
                    id: true,
                    classId: true,
                    classArmId: true,
                    admissionNumber: true,
                    fullName: true,
                },
            }),
            (prisma as any).omrStudentSheet.findMany({
                where: { schoolId },
                select: {
                    examId: true,
                    studentId: true,
                    barcode: true,
                },
            }),
        ]);

        const gradeRules = (gradingSystems?.[0]?.rules || []).map((r: any) => ({
            minScore: Number(r.minScore),
            maxScore: Number(r.maxScore),
            grade: String(r.grade),
            remark: r.remark ? String(r.remark) : undefined,
        }));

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

            const existingResults: any[] = Array.isArray(exam.resultItems)
                ? exam.resultItems
                : [];
            const gradedByStudentId = new Map<string, Date>();
            const gradedByIdentifier = new Map<string, Date>();
            for (const r of existingResults) {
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
            }> = Array.isArray(exam.resultItems) ? exam.resultItems : [];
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

        return NextResponse.json({
            exams: enriched,
            count: enriched.length,
        });
    } catch (error) {
        console.error("[Web OMR Exams] Error:", error);
        return NextResponse.json(
            { error: "Failed to fetch OMR examinations." },
            { status: 500 }
        );
    }
}
