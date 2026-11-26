import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { resolveGradeFromPercentage } from "@repo/omr-core";
import { prisma } from "@repo/db";
import { authenticateOmrExpressRequest, signOmrSessionToken } from "./omr-token.js";
import {
    ensureExamStudentSheets,
    normalizeMarkingMode,
    resolveExamPeriodLabels,
} from "./omr-sheets-helper.js";

dotenv.config();

const app = express();
app.disable("x-powered-by");
const PORT = process.env.PORT || 3001;
const APP_VERSION = process.env.OMR_APP_VERSION || "0.1.0";

const allowedCorsOrigins = (process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin) return callback(null, true);
            if (
                origin.startsWith("tauri://") ||
                origin === "http://tauri.localhost" ||
                origin === "https://tauri.localhost" ||
                origin.startsWith("http://localhost:") ||
                origin.startsWith("http://127.0.0.1:")
            ) {
                return callback(null, true);
            }
            if (allowedCorsOrigins.length === 0 || allowedCorsOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error("Not allowed by CORS policy"));
        },
    })
);
app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
});
app.use(express.json({ limit: "50mb" }));

const handleHealthCheck = async (_req: Request, res: Response) => {
    try {
        await (prisma as any).$queryRaw`SELECT 1`;
        return res.json({
            status: "ok",
            database: "connected",
            service: "GenAlpha-OMR-Companion-API",
            version: APP_VERSION,
        });
    } catch {
        return res.status(503).json({
            status: "degraded",
            database: "disconnected",
            service: "GenAlpha-OMR-Companion-API",
            version: APP_VERSION,
        });
    }
};

app.get("/health", handleHealthCheck);
app.get("/api/v1/health", handleHealthCheck);

/**
 * 1. OMR EXAMINER APP: Provisioning Endpoint
 * Resolves single-school or multi-campus SchoolGroup metadata for device binding.
 */
const cleanSubdomainValue = (raw: unknown): string => {
    let s = String(raw || "").trim().toLowerCase();
    s = s.replace(/^https?:\/\//i, "").split(/[/?#]/)[0] || "";
    s = s.replace(/:\d+$/, "").replace(/^www\./, "");
    s = s.replace(
        /\.(?:omr\.)?(?:omrtech\.app|genalphaedtech\.com|genalphaomr\.com|omrportal\.(?:com|app|vercel\.app)|localhost)$/i,
        ""
    );
    if (s.includes(".")) s = s.split(".")[0] || s;
    return s.endsWith("-omr") ? s.slice(0, -4) : s;
};

const handleProvision = async (req: Request, res: Response) => {
    try {
        const cleanSub = cleanSubdomainValue(req.params.subdomain);

        if (!cleanSub) {
            return res.status(400).json({ error: "School subdomain is required." });
        }

        const group = await (prisma as any).schoolGroup.findFirst({
            where: { subdomain: { equals: cleanSub, mode: "insensitive" } },
            select: {
                subdomain: true,
                name: true,
                logoUrl: true,
                themePrimary: true,
                themeSecondary: true,
                campuses: {
                    where: { status: "ACTIVE" },
                    orderBy: { createdAt: "asc" },
                    select: { id: true, name: true, campusName: true },
                },
            },
        });

        if (group) {
            return res.json({
                isMultiCampus: true,
                subdomain: group.subdomain,
                name: group.name,
                logoUrl: group.logoUrl,
                themePrimary: group.themePrimary,
                themeSecondary: group.themeSecondary,
                campuses: group.campuses.map((c: any) => ({
                    id: c.id,
                    name: c.name,
                    campusName: c.campusName || "Main Campus",
                })),
            });
        }

        const school = await (prisma as any).school.findFirst({
            where: { subdomain: { equals: cleanSub, mode: "insensitive" } },
            select: {
                id: true,
                subdomain: true,
                name: true,
                logoUrl: true,
                themePrimary: true,
                themeSecondary: true,
                group: {
                    select: {
                        logoUrl: true,
                        themePrimary: true,
                        themeSecondary: true,
                    },
                },
            },
        });

        if (!school) {
            return res.status(404).json({
                error: "School not found. Please verify your School Subdomain / ID.",
            });
        }

        return res.json({
            isMultiCampus: false,
            subdomain: school.subdomain,
            name: school.name,
            logoUrl: school.logoUrl || school.group?.logoUrl || null,
            themePrimary: school.themePrimary || school.group?.themePrimary || null,
            themeSecondary: school.themeSecondary || school.group?.themeSecondary || null,
            campuses: [],
        });
    } catch (error) {
        console.error("[OMR-API] Provisioning error:", error);
        return res.status(500).json({ error: "Server error during school provisioning." });
    }
};

app.get("/api/omr/provision/:subdomain", handleProvision);
app.get("/api/cbt/provision/:subdomain", handleProvision);

/**
 * 2. OMR EXAMINER APP: Examiner Authentication Endpoint
 */
const handleExaminerAuth = async (req: Request, res: Response) => {
    try {
        const {
            subdomain,
            email,
            identifier,
            examinerCode,
            password,
            pin,
            campusId,
        } = req.body || {};

        const cleanSubdomain = cleanSubdomainValue(subdomain);
        const cleanIdentifier = String(identifier || email || examinerCode || "").trim();
        const cleanPassword = String(password || pin || "").trim();
        const cleanCampusId = String(campusId || "").trim();

        if (!cleanSubdomain || !cleanIdentifier || !cleanPassword) {
            return res.status(400).json({
                error: "School subdomain, Examiner ID/Email, and Password are required.",
            });
        }

        const group = await (prisma as any).schoolGroup.findFirst({
            where: { subdomain: { equals: cleanSubdomain, mode: "insensitive" } },
            select: {
                id: true,
                name: true,
                logoUrl: true,
                campuses: {
                    where: { status: "ACTIVE" },
                    select: { id: true, name: true, campusName: true, logoUrl: true },
                },
            },
        });

        let targetSchool: any = null;

        if (group) {
            if (!cleanCampusId) {
                return res.status(400).json({
                    error: "Please select your campus before signing in.",
                    code: "CAMPUS_REQUIRED",
                });
            }
            const matchedCampus = group.campuses.find((c: any) => c.id === cleanCampusId);
            if (!matchedCampus) {
                return res.status(400).json({
                    error: "The selected campus is not available. Please choose your campus again.",
                    code: "CAMPUS_INVALID",
                });
            }
            targetSchool = matchedCampus;
        } else {
            targetSchool = await (prisma as any).school.findFirst({
                where: { subdomain: { equals: cleanSubdomain, mode: "insensitive" } },
                select: {
                    id: true,
                    name: true,
                    campusName: true,
                    status: true,
                    logoUrl: true,
                    group: { select: { id: true, logoUrl: true } },
                },
            });
            if (!targetSchool) {
                return res.status(404).json({ error: "School not found." });
            }
            if (targetSchool.status === "SUSPENDED") {
                return res.status(403).json({ error: "This school portal is currently suspended." });
            }
        }

        const EXAMINER_ONLY_MSG =
            "Access denied: Only Authorized Examiners can sign in to the OMR Mobile App. School Administrators and Directors should sign in on the Web Portal.";

        let user = await (prisma as any).user.findFirst({
            where: {
                schoolId: targetSchool.id,
                email: { equals: cleanIdentifier, mode: "insensitive" },
            },
            include: {
                examinerProfile: true,
                school: { select: { id: true, name: true, campusName: true } },
            },
        });

        if (!user) {
            const examinerProf = await (prisma as any).examinerProfile.findFirst({
                where: {
                    schoolId: targetSchool.id,
                    examinerCode: { equals: cleanIdentifier, mode: "insensitive" },
                },
                include: {
                    user: {
                        include: {
                            school: { select: { id: true, name: true, campusName: true } },
                        },
                    },
                },
            });
            if (examinerProf?.user) {
                user = {
                    ...examinerProf.user,
                    examinerProfile: examinerProf,
                };
            }
        }

        if (!user) {
            const groupId = group?.id || targetSchool?.group?.id || null;
            const nonExaminerAccount = await (prisma as any).user.findFirst({
                where: {
                    email: { equals: cleanIdentifier, mode: "insensitive" },
                    OR: [
                        { role: "SUPERADMIN" },
                        ...(groupId
                            ? [
                                { directorProfile: { groupId } },
                                { school: { groupId }, role: "ADMIN" },
                            ]
                            : []),
                    ],
                },
                select: { id: true, role: true },
            });
            if (nonExaminerAccount) {
                return res.status(403).json({
                    error: EXAMINER_ONLY_MSG,
                    code: "EXAMINER_ONLY",
                });
            }
            return res.status(401).json({
                error: "No examiner account matched that email or ID for this school.",
            });
        }

        if (user.role !== "EXAMINER") {
            return res.status(403).json({
                error: EXAMINER_ONLY_MSG,
                code: "EXAMINER_ONLY",
            });
        }

        if (user.isActive === false) {
            return res.status(403).json({
                error: "This examiner account has been disabled by an administrator.",
            });
        }

        const storedHash = user.passwordHash || user.hashedPassword;
        if (!storedHash) {
            return res.status(401).json({
                error: "Examiner credentials not initialized. Contact your administrator.",
            });
        }

        const passwordValid = await bcrypt.compare(cleanPassword, storedHash);
        if (!passwordValid) {
            return res.status(401).json({
                error: "Incorrect password. Please try again.",
            });
        }

        await (prisma as any).user
            .update({
                where: { id: user.id },
                data: { lastLoginAt: new Date() },
            })
            .catch(() => null);

        const resolvedCode = user.examinerProfile?.examinerCode || "EXAMINER";
        const schoolLogoUrl =
            targetSchool.logoUrl || group?.logoUrl || targetSchool.group?.logoUrl || null;

        const token = signOmrSessionToken({
            sub: user.id,
            examinerProfileId: user.examinerProfile?.id || null,
            schoolId: targetSchool.id,
            role: user.role,
        });

        return res.json({
            token,
            examiner: {
                id: user.examinerProfile?.id || user.id,
                userId: user.id,
                name: user.name || cleanIdentifier,
                email: user.email,
                examinerCode: resolvedCode,
                role: user.role,
                schoolName: targetSchool.name,
                schoolId: targetSchool.id,
                campusName: targetSchool.campusName || null,
                schoolLogoUrl,
            },
        });
    } catch (error) {
        console.error("[OMR-API] Auth error:", error);
        return res.status(500).json({ error: "Server error during examiner login." });
    }
};

app.post("/api/omr/auth", handleExaminerAuth);
app.post("/api/cbt/auth", handleExaminerAuth);

/**
 * 3. OMR EXAMINER APP: Fetch Published OMR Examinations & Signed .omrpkg Bundles
 */
app.get("/api/omr/exams", async (req: Request, res: Response) => {
    try {
        const requestedSchoolId = String(req.query.schoolId || "").trim();
        const auth = await authenticateOmrExpressRequest(req, requestedSchoolId || undefined);
        if (!auth.ok) {
            return res.status(auth.status).json({ error: auth.error });
        }

        const schoolId = requestedSchoolId || auth.context.user.schoolId;
        const examinerProfileId = auth.context.user.examinerProfileId;
        const assignedSet = new Set(auth.context.user.assignedExamIds);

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
            remark: r.remark ? String(r.remark) : undefined,
        }));

        const exams = await (prisma as any).omrExam.findMany({
            where: {
                schoolId,
                status: { in: ["PUBLISHED", "ACTIVE"] },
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
                packages: { orderBy: { version: "desc" }, take: 1 },
                _count: { select: { resultItems: true } },
            },
        });

        const enrichedExams = await Promise.all(
            exams.map(async (exam: any) => {
                const studentWhere: any = { schoolId, classId: exam.classId };
                if (exam.classArmId) studentWhere.classArmId = exam.classArmId;

                const students = await (prisma as any).studentProfile.findMany({
                    where: studentWhere,
                    orderBy: [{ fullName: "asc" }],
                    select: {
                        id: true,
                        admissionNumber: true,
                        fullName: true,
                    },
                });

                const latestPkg = exam.packages?.[0] || null;
                const markingMode = normalizeMarkingMode(exam.markingMode);
                const periodLabels = resolveExamPeriodLabels(exam);
                const studentSheets =
                    markingMode === "AUTOMATIC"
                        ? await ensureExamStudentSheets(
                            {
                                id: exam.id,
                                examCode: exam.examCode,
                                schoolId,
                                classId: exam.classId,
                                classArmId: exam.classArmId,
                            },
                            students
                        )
                        : [];
                const barcodeByStudentId = new Map<string, string>(
                    studentSheets.map((sheet: any) => [sheet.studentId, sheet.barcode])
                );

                const isAssignedToMe = Boolean(
                    examinerProfileId &&
                    (exam.examinerId === examinerProfileId || assignedSet.has(exam.id))
                );
                const assignmentScope = isAssignedToMe
                    ? "ASSIGNED_TO_YOU"
                    : !exam.examinerId
                        ? "OPEN_CAMPUS"
                        : "ASSIGNED_TO_OTHER";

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
                    gradedSheetsCount: exam._count?.resultItems || 0,
                    packageVersion: latestPkg?.version || 1,
                    packageHash: latestPkg?.packageHash || "",
                    signature: latestPkg?.signature || "",
                    packageManifest: latestPkg?.manifestJson || null,
                    students: students.map((s: any) => ({
                        id: s.id,
                        admissionNumber: s.admissionNumber,
                        fullName: s.fullName,
                        ...(barcodeByStudentId.has(s.id)
                            ? { sheetBarcode: barcodeByStudentId.get(s.id) }
                            : {}),
                    })),
                };
            })
        );

        return res.json({
            exams: enrichedExams,
            count: enrichedExams.length,
        });
    } catch (error) {
        console.error("[OMR-API] Fetch OMR exams error:", error);
        return res.status(500).json({ error: "Failed to fetch OMR examinations." });
    }
});

/**
 * 4. OMR EXAMINER APP: Idempotent Offline Result Batch Ingestion
 */
app.post("/api/omr/results/ingest", async (req: Request, res: Response) => {
    try {
        const {
            batchId,
            examId,
            schoolId: rawSchoolId,
            examinerId,
            deviceId,
            items,
        } = req.body || {};

        const requestedSchoolId = String(rawSchoolId || "").trim();
        const auth = await authenticateOmrExpressRequest(req, requestedSchoolId || undefined);
        if (!auth.ok) {
            return res.status(auth.status).json({ error: auth.error });
        }

        const schoolId = requestedSchoolId || auth.context.user.schoolId;

        if (!batchId || !examId || !Array.isArray(items)) {
            return res.status(400).json({
                error: "batchId, examId, and items[] are required.",
            });
        }

        const exam = await (prisma as any).omrExam.findFirst({
            where: { id: String(examId), schoolId },
            select: { id: true, examCode: true, markingMode: true, totalMarks: true },
        });
        if (!exam) {
            return res.status(404).json({ error: "Exam does not exist in your campus." });
        }

        const existingBatch = await (prisma as any).resultPackage.findUnique({
            where: { batchId: String(batchId) },
        });
        if (existingBatch) {
            return res.status(200).json({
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

        return res.status(201).json({
            success: true,
            batchId,
            resultPackageId: resultPkg.id,
            ingestedCount,
            conflictsCount,
        });
    } catch (error) {
        console.error("[OMR-API] Ingest results error:", error);
        return res.status(500).json({ error: "Failed to ingest OMR result batch." });
    }
});

/**
 * 5. OMR EXAMINER APP: Examiner Synced History
 */
app.get("/api/omr/examiners/:examinerId/history", async (req: Request, res: Response) => {
    try {
        const requestedSchoolId = String(req.query.schoolId || "").trim();
        const auth = await authenticateOmrExpressRequest(req, requestedSchoolId || undefined);
        if (!auth.ok) {
            return res.status(auth.status).json({ error: auth.error });
        }

        const schoolId = requestedSchoolId || auth.context.user.schoolId;
        const examinerId = String(req.params.examinerId || "").trim();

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
                return res.status(403).json({
                    error: "Forbidden: cannot access another examiner's history.",
                });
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
            (prisma as any).resultItem.findMany({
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
            batchId: rp.batchId,
            examTitle: rp.exam?.title || "OMR Examination",
            examCode: rp.exam?.examCode || "OMR",
            totalSheets: rp.totalSheets,
            processedSheets: rp.processedSheets,
            flaggedSheets: rp.flaggedSheets,
            status: rp.status,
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

        return res.json({
            packages,
            items: mappedItems,
            rejectedItems,
        });
    } catch (error) {
        console.error("[OMR-API] Examiner history error:", error);
        return res.status(500).json({ error: "Failed to fetch examiner history." });
    }
});

/**
 * 6. Diagnostics & Version Check
 */
app.post("/api/omr/logs", async (req: Request, res: Response) => {
    const auth = await authenticateOmrExpressRequest(req);
    if (!auth.ok) {
        return res.status(auth.status).json({ error: auth.error });
    }

    const { action, examId, details } = req.body || {};
    console.log(
        `[OMR-APP LOG] Examiner: ${auth.context.user.email} (${auth.context.user.id}) | Exam: ${examId || "-"} | Action: ${action}`,
        details || ""
    );
    return res.json({ success: true });
});

app.get("/api/omr/version", (_req: Request, res: Response) => {
    const portalBase = (process.env.PORTAL_BASE_URL || "https://www.omrtech.app").replace(/\/+$/, "");
    const windowsExeUrl =
        process.env.OMR_INSTALLER_WINDOWS_EXE_URL?.trim() ||
        `${portalBase}/downloads/omrtech-windows-${APP_VERSION}-x64-setup.exe`;
    const windowsMsiUrl =
        process.env.OMR_INSTALLER_WINDOWS_MSI_URL?.trim() ||
        `${portalBase}/downloads/omrtech-windows-${APP_VERSION}-x64.msi`;
    res.json({
        version: APP_VERSION,
        appName: "GenAlpha OMR App",
        releaseNotes:
            process.env.OMR_APP_RELEASE_NOTES ||
            `GenAlpha OMR v${APP_VERSION}: Windows Desktop (.exe & .msi) with multi-camera selection and image upload, plus improved exam syncing and OMR vision pipeline.`,
        pubDate: new Date().toISOString(),
        downloads: {
            android: `${portalBase}/downloads/omrtech-android-${APP_VERSION}.apk`,
            ios: `${portalBase}/api/omr/download/ios`,
            "windows-exe": windowsExeUrl,
            "windows-msi": windowsMsiUrl,
            windowsExe: windowsExeUrl,
            windowsMsi: windowsMsiUrl,
        },
    });
});

app.listen(PORT, () => {
    console.log(`GenAlpha OMR Companion API v${APP_VERSION} running at http://localhost:${PORT}`);
});
