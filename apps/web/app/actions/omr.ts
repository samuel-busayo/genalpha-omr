"use server";

import { prisma as db } from "@/lib/db";
import { formatServerError } from "@/lib/error-utils";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import {
    encryptPassword,
    decryptPassword,
    hashUserPassword,
} from "@/lib/password-vault";
import {
    ensureExamStudentSheets,
    normalizeMarkingMode,
    resolveExamPeriodLabels,
} from "@/lib/omr-sheets";
import { getOmrAppReleaseInfo } from "@/lib/omr-app-release";
import { syncExamCompletionStatus } from "@/lib/omr-exam-lifecycle";
import {
    sendExaminerWelcomeEmail,
    sendOmrScriptRejectedEmail,
} from "@/lib/email";
import {
    buildStandardSheetGeometry,
    chooseOmrGridColumns,
    gradeOmrAnswers,
    MAX_OMR_QUESTIONS,
    OMR_FIDUCIAL_CENTERS_MM,
} from "@repo/omr-core";

async function requireSchoolContext(allowedRoles: string[] = ["ADMIN", "EXAMINER", "SUPERADMIN"]) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        throw new Error("Unauthorized");
    }
    const user = session.user as any;
    if (!allowedRoles.includes(user.role)) {
        throw new Error("Forbidden: Insufficient permissions");
    }
    if (!user.schoolId) {
        throw new Error("Account is not linked to an active school or campus");
    }
    return {
        userId: user.id as string,
        role: user.role as string,
        schoolId: user.schoolId as string,
        userName: (user.name || "User") as string,
    };
}

/**
 * Shared OMR deterministic scoring helper (delegates to @repo/omr-core)
 */
function scoreOmrAnswers(
    studentAnswers: Record<string, string[]>,
    answerKey: Record<string, string[]>,
    config: {
        totalQuestions: number;
        totalMarks: number;
        negativeMarkValue: number;
        multipleBubbleRule: string;
        unansweredRule: string;
    }
) {
    const result = gradeOmrAnswers(studentAnswers, answerKey, config);
    return {
        rawScore: result.rawScore,
        totalMarks: result.totalMarks,
        percentage: result.percentage,
        correctCount: result.correctCount,
        wrongCount: result.wrongCount,
        blankCount: result.blankCount,
        invalidCount: result.invalidCount,
        flaggedForReview: result.flaggedForReview,
    };
}

// ============================================================================
// 1. EXAMINER MANAGEMENT ACTIONS
// ============================================================================

export async function getExaminers() {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);

        const examiners = await (db as any).examinerProfile.findMany({
            where: { schoolId },
            orderBy: { createdAt: "desc" },
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        isActive: true,
                        lastLoginAt: true,
                        mustChangePassword: true,
                        encryptedPassword: true,
                        createdAt: true,
                    },
                },
                _count: {
                    select: {
                        assignedExams: true,
                    },
                },
            },
        });

        const formatted = examiners.map((ex: any) => ({
            id: ex.id,
            userId: ex.userId,
            examinerCode: ex.examinerCode,
            firstName: ex.firstName,
            lastName: ex.lastName,
            middleName: ex.middleName,
            name: ex.user?.name || `${ex.firstName} ${ex.lastName}`.trim(),
            email: ex.user?.email || "",
            phone: ex.phone || "",
            gender: ex.gender || "Male",
            isActive: ex.user?.isActive ?? true,
            lastLoginAt: ex.user?.lastLoginAt ? ex.user.lastLoginAt.toISOString() : null,
            assignedExamsCount: ex._count?.assignedExams || 0,
            revealedPassword: decryptPassword(ex.user?.encryptedPassword) || null,
            createdAt: ex.createdAt.toISOString(),
        }));

        return { success: true, examiners: formatted };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to fetch examiners"), examiners: [] };
    }
}

export async function createExaminer(data: {
    firstName: string;
    lastName: string;
    middleName?: string;
    email: string;
    phone?: string;
    gender?: string;
    examinerCode?: string;
    password?: string;
}) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);

        const firstName = data.firstName.trim();
        const lastName = data.lastName.trim();
        const middleName = data.middleName?.trim() || null;
        const email = data.email.trim().toLowerCase();
        const phone = data.phone?.trim() || null;
        const gender = data.gender?.trim() || "Male";

        if (!firstName || !lastName || !email) {
            return { success: false, error: "First name, last name, and email are required." };
        }

        const existingUser = await (db as any).user.findFirst({
            where: { email: { equals: email, mode: "insensitive" } },
            select: { id: true, schoolId: true },
        });
        if (existingUser) {
            return {
                success: false,
                error:
                    existingUser.schoolId === schoolId
                        ? "This email address is already registered to another user in your school. Please use a different email."
                        : "This email address is already in use by another account on the platform. Please enter a different email address.",
            };
        }

        // Generate Examiner Code if not provided
        let examinerCode = (data.examinerCode || "").trim().toUpperCase();
        if (!examinerCode) {
            const rand = Math.floor(1000 + Math.random() * 9000);
            examinerCode = `EXM-${new Date().getFullYear()}-${rand}`;
        }

        const existingCode = await (db as any).examinerProfile.findFirst({
            where: { schoolId, examinerCode: { equals: examinerCode, mode: "insensitive" } },
        });
        if (existingCode) {
            return { success: false, error: `Examiner code ${examinerCode} is already in use.` };
        }

        const rawPassword =
            (data.password || "").trim() ||
            `Omr@${crypto.randomInt(100000, 1000000)}`;
        const hashedPassword = await hashUserPassword(rawPassword);
        const encryptedPassword = encryptPassword(rawPassword);
        const fullName = [firstName, middleName, lastName].filter(Boolean).join(" ");

        const created = await (db as any).$transaction(async (tx: any) => {
            const newUser = await tx.user.create({
                data: {
                    email,
                    name: fullName,
                    hashedPassword,
                    encryptedPassword,
                    mustChangePassword: true,
                    role: "EXAMINER",
                    schoolId,
                },
            });

            const newProfile = await tx.examinerProfile.create({
                data: {
                    examinerCode,
                    firstName,
                    lastName,
                    middleName,
                    phone,
                    gender,
                    userId: newUser.id,
                    schoolId,
                },
            });

            return { user: newUser, profile: newProfile };
        });

        const school = await (db as any).school.findUnique({
            where: { id: schoolId },
            select: { name: true, subdomain: true },
        });
        if (school?.subdomain) {
            await sendExaminerWelcomeEmail({
                examinerName: fullName,
                examinerEmail: email,
                examinerCode,
                schoolName: school.name,
                subdomain: school.subdomain,
                tempPassword: rawPassword,
            }).catch((err) => {
                console.error("[OMR] Failed to send examiner welcome email:", err);
            });
        }

        revalidatePath("/admin/examiners");
        revalidatePath("/admin");

        return {
            success: true,
            examiner: {
                id: created.profile.id,
                userId: created.user.id,
                name: fullName,
                email,
                examinerCode,
                generatedPassword: rawPassword,
            },
        };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to create examiner") };
    }
}

export async function resetExaminerPassword(userId: string, customPassword?: string) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);

        const user = await (db as any).user.findFirst({
            where: { id: userId, schoolId, role: "EXAMINER" },
        });
        if (!user) {
            return { success: false, error: "Examiner account not found." };
        }

        const newPassword =
            (customPassword || "").trim() ||
            `Omr@${crypto.randomInt(100000, 1000000)}`;
        const hashedPassword = await hashUserPassword(newPassword);
        const encryptedPassword = encryptPassword(newPassword);

        await (db as any).user.update({
            where: { id: userId },
            data: {
                hashedPassword,
                encryptedPassword,
                mustChangePassword: true,
            },
        });

        revalidatePath("/admin/examiners");
        return { success: true, newPassword };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to reset password") };
    }
}

export async function deleteExaminer(userId: string) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);

        const user = await (db as any).user.findFirst({
            where: { id: userId, schoolId, role: "EXAMINER" },
        });
        if (!user) {
            return { success: false, error: "Examiner not found." };
        }

        await (db as any).user.delete({
            where: { id: userId },
        });

        revalidatePath("/admin/examiners");
        revalidatePath("/admin");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to delete examiner") };
    }
}

// ============================================================================
// 2. OMR EXAMINATIONS & ANSWER KEY ACTIONS
// ============================================================================

export async function getOmrExams() {
    try {
        const { schoolId, role, userId } = await requireSchoolContext(["ADMIN", "EXAMINER", "SUPERADMIN"]);

        const [exams, classes, subjects, examiners, activeSession, sessions] = await Promise.all([
            (db as any).omrExam.findMany({
                where: {
                    schoolId,
                    ...(role === "EXAMINER"
                        ? { status: { in: ["PUBLISHED", "ACTIVE", "COMPLETED"] } }
                        : {}),
                },
                orderBy: { createdAt: "desc" },
                include: {
                    subject: { select: { id: true, name: true, code: true } },
                    class: {
                        select: {
                            id: true,
                            name: true,
                            arms: { select: { id: true, name: true } },
                        },
                    },
                    classArm: { select: { id: true, name: true } },
                    session: {
                        select: {
                            id: true,
                            name: true,
                            terms: { select: { id: true, name: true } },
                        },
                    },
                    examiner: {
                        select: {
                            id: true,
                            examinerCode: true,
                            firstName: true,
                            lastName: true,
                        },
                    },
                    packages: {
                        orderBy: { version: "desc" },
                        take: 1,
                        select: {
                            id: true,
                            version: true,
                            packageHash: true,
                            createdAt: true,
                        },
                    },
                    _count: {
                        select: {
                            resultItems: true,
                            packages: true,
                            studentSheets: true,
                        },
                    },
                },
            }),
            (db as any).class.findMany({
                where: { schoolId },
                orderBy: { name: "asc" },
                include: {
                    arms: { orderBy: { name: "asc" } },
                    subjects: { orderBy: { name: "asc" } },
                },
            }),
            (db as any).subject.findMany({
                where: { class: { schoolId } },
                orderBy: { name: "asc" },
                include: { class: { select: { id: true, name: true } } },
            }),
            (db as any).examinerProfile.findMany({
                where: { schoolId },
                orderBy: { firstName: "asc" },
                include: { user: { select: { name: true, email: true } } },
            }),
            (db as any).academicSession.findFirst({
                where: { schoolId, isActive: true },
                include: { terms: { where: { isActive: true }, take: 1 } },
            }),
            (db as any).academicSession.findMany({
                where: { schoolId },
                orderBy: [{ isActive: "desc" }, { startDate: "desc" }],
                include: {
                    terms: {
                        orderBy: [{ startDate: "asc" }],
                        select: { id: true, name: true, isActive: true },
                    },
                },
            }),
        ]);

        return {
            success: true,
            role,
            userId,
            exams: exams.map((e: any) => {
                const { sessionName, termName } = resolveExamPeriodLabels(e);
                return {
                    id: e.id,
                    title: e.title,
                    examCode: e.examCode,
                    status: e.status,
                    markingMode: normalizeMarkingMode(e.markingMode),
                    studentSheetsCount: e._count?.studentSheets || 0,
                    totalQuestions: e.totalQuestions,
                    optionsCount: e.optionsCount,
                    scoringType: e.scoringType,
                    negativeMarkValue: e.negativeMarkValue,
                    multipleBubbleRule: e.multipleBubbleRule,
                    unansweredRule: e.unansweredRule,
                    passingScore: e.passingScore,
                    totalMarks: e.totalMarks,
                    durationMinutes: e.durationMinutes,
                    sessionId: e.sessionId || null,
                    sessionName: sessionName || null,
                    termId: e.termId || null,
                    termName: termName || "First Term",
                    examDate: e.examDate ? e.examDate.toISOString() : null,
                    answerKey: (e.answerKey || {}) as Record<string, string[]>,
                    subject: e.subject,
                    class: e.class,
                    classArm: e.classArm,
                    examiner: e.examiner
                        ? {
                              id: e.examiner.id,
                              examinerCode: e.examiner.examinerCode,
                              name: `${e.examiner.firstName} ${e.examiner.lastName}`.trim(),
                          }
                        : null,
                    latestPackage: e.packages?.[0] || null,
                    gradedSheetsCount: e._count?.resultItems || 0,
                    packagesCount: e._count?.packages || 0,
                    createdAt: e.createdAt.toISOString(),
                };
            }),
            classes,
            subjects,
            examiners: examiners.map((ex: any) => ({
                id: ex.id,
                examinerCode: ex.examinerCode,
                name: ex.user?.name || `${ex.firstName} ${ex.lastName}`.trim(),
                email: ex.user?.email || "",
            })),
            sessions: (sessions || []).map((s: any) => ({
                id: s.id,
                name: s.name,
                isActive: Boolean(s.isActive),
                terms: s.terms || [],
            })),
            activeSession: activeSession
                ? {
                      id: activeSession.id,
                      name: activeSession.name,
                      activeTerm: activeSession.terms?.[0] || null,
                  }
                : null,
        };
    } catch (error: any) {
        return {
            success: false,
            error: formatServerError(error, "Failed to load OMR exams"),
            exams: [],
            classes: [],
            subjects: [],
            examiners: [],
            sessions: [],
            activeSession: null,
        };
    }
}

export async function getOmrExamDetail(examId: string) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "EXAMINER", "SUPERADMIN"]);

        const exam = await (db as any).omrExam.findFirst({
            where: { id: examId, schoolId },
            include: {
                subject: true,
                class: { include: { arms: true } },
                classArm: true,
                session: {
                    select: {
                        id: true,
                        name: true,
                        terms: { select: { id: true, name: true } },
                    },
                },
                examiner: { include: { user: { select: { name: true, email: true } } } },
                packages: { orderBy: { version: "desc" } },
                renderJobs: { orderBy: { createdAt: "desc" }, take: 5 },
                resultItems: {
                    orderBy: { createdAt: "desc" },
                    include: {
                        student: {
                            select: {
                                id: true,
                                admissionNumber: true,
                                fullName: true,
                            },
                        },
                    },
                },
            },
        });

        if (!exam) {
            return { success: false, error: "OMR Examination not found" };
        }

        // Fetch enrolled students for this class (and arm if specified)
        const studentWhere: any = { schoolId, classId: exam.classId };
        if (exam.classArmId) {
            studentWhere.classArmId = exam.classArmId;
        }

        const students = await (db as any).studentProfile.findMany({
            where: studentWhere,
            orderBy: [{ fullName: "asc" }],
            select: {
                id: true,
                admissionNumber: true,
                fullName: true,
                sex: true,
                classArm: { select: { name: true } },
            },
        });

        const school = await (db as any).school.findUnique({
            where: { id: schoolId },
            include: { group: true },
        });

        let cleanedAnswerKey = (exam.answerKey || {}) as Record<string, string[]>;
        const keyEntries = Object.entries(cleanedAnswerKey);
        const wasNeverModified =
            exam.createdAt &&
            exam.updatedAt &&
            Math.abs(new Date(exam.updatedAt).getTime() - new Date(exam.createdAt).getTime()) < 2000;
        const isLegacyAutoFilledAllA =
            wasNeverModified &&
            exam.status === "DRAFT" &&
            exam.packages.length === 0 &&
            exam.resultItems.length === 0 &&
            keyEntries.length === exam.totalQuestions &&
            keyEntries.every(([, val]) => Array.isArray(val) && val.length === 1 && val[0] === "A");

        if (isLegacyAutoFilledAllA) {
            cleanedAnswerKey = {};
            await (db as any).omrExam.update({
                where: { id: exam.id },
                data: { answerKey: {} },
            });
        }

        const markingMode = normalizeMarkingMode(exam.markingMode);
        const studentSheetsRaw =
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
                : await (db as any).omrStudentSheet.findMany({
                      where: { examId: exam.id, schoolId },
                      orderBy: [{ studentName: "asc" }],
                  });

        const studentSheets = studentSheetsRaw.map((sheet: any) => ({
            id: sheet.id,
            studentId: sheet.studentId,
            studentIdentifier: sheet.studentIdentifier,
            studentName: sheet.studentName,
            barcode: sheet.barcode,
            status: sheet.status,
            gradedAt: sheet.gradedAt ? sheet.gradedAt.toISOString() : null,
            createdAt: sheet.createdAt.toISOString(),
            updatedAt: sheet.updatedAt.toISOString(),
        }));

        const periodLabels = resolveExamPeriodLabels(exam);

        return {
            success: true,
            exam: {
                ...exam,
                markingMode,
                sessionName: periodLabels.sessionName || null,
                termName: periodLabels.termName || "First Term",
                examDate: exam.examDate ? exam.examDate.toISOString() : null,
                createdAt: exam.createdAt.toISOString(),
                updatedAt: exam.updatedAt.toISOString(),
                answerKey: cleanedAnswerKey,
                packages: exam.packages.map((p: any) => ({
                    ...p,
                    createdAt: p.createdAt.toISOString(),
                })),
                renderJobs: exam.renderJobs.map((r: any) => ({
                    ...r,
                    createdAt: r.createdAt.toISOString(),
                    completedAt: r.completedAt ? r.completedAt.toISOString() : null,
                })),
                resultItems: exam.resultItems.map((ri: any) => ({
                    ...ri,
                    createdAt: ri.createdAt.toISOString(),
                    updatedAt: ri.updatedAt.toISOString(),
                })),
            },
            students,
            studentSheets,
            schoolName: school?.campusName
                ? `${school.group?.name || school.name} — ${school.campusName}`
                : school?.name || "GenAlpha OMR Institution",
            schoolInfo: {
                name: school?.campusName
                    ? `${school.group?.name || school.name} — ${school.campusName}`
                    : school?.name || "GenAlpha OMR Institution",
                address: school?.address || "",
                email: school?.email || "",
                phone: school?.phone || "",
                slogan: school?.slogan || "",
                logoUrl: school?.logoUrl || school?.group?.logoUrl || "",
                themePrimary: school?.themePrimary || school?.group?.themePrimary || "#141f52",
                themeSecondary: school?.themeSecondary || school?.group?.themeSecondary || "#FFD700",
            },
        };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to load OMR exam details") };
    }
}

export async function createOmrExam(data: {
    title: string;
    examCode?: string;
    classId: string;
    classArmId?: string;
    subjectId: string;
    examinerId?: string;
    sessionId?: string;
    termId?: string;
    termName?: string;
    totalQuestions: number;
    optionsCount: number;
    totalMarks: number;
    passingScore: number;
    durationMinutes: number;
    scoringType?: string;
    negativeMarkValue?: number;
    multipleBubbleRule?: string;
    unansweredRule?: string;
    markingMode?: string;
    examDate?: string;
}) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);

        const title = data.title.trim();
        if (!title || !data.classId || !data.subjectId) {
            return { success: false, error: "Title, Class, and Subject are required." };
        }

        const requestedQuestions = Number(data.totalQuestions) || 50;
        if (requestedQuestions < 5 || requestedQuestions > 100) {
            return {
                success: false,
                error: "Total questions must be between 5 and 100 to fit cleanly on a single-page OMR sheet.",
            };
        }
        const totalQuestions = Math.min(100, Math.max(5, Math.round(requestedQuestions)));
        const optionsCount = [4, 5].includes(Number(data.optionsCount))
            ? Number(data.optionsCount)
            : 4;
        const durationMinutes = Math.min(
            600,
            Math.max(1, Math.round(Number(data.durationMinutes) || 60))
        );

        let examCode = (data.examCode || "").trim().toUpperCase();
        if (!examCode) {
            const rand = Math.floor(1000 + Math.random() * 9000);
            examCode = `OMR-${new Date().getFullYear()}-${rand}`;
        }

        const existingCode = await (db as any).omrExam.findFirst({
            where: { schoolId, examCode: { equals: examCode, mode: "insensitive" } },
        });
        if (existingCode) {
            return { success: false, error: `Exam code ${examCode} is already in use.` };
        }

        const targetSession = data.sessionId
            ? await (db as any).academicSession.findFirst({
                  where: { id: data.sessionId, schoolId },
                  include: { terms: { orderBy: [{ startDate: "asc" }] } },
              })
            : (await (db as any).academicSession.findFirst({
                  where: { schoolId, isActive: true },
                  include: { terms: { orderBy: [{ startDate: "asc" }] } },
              })) ||
              (await (db as any).academicSession.findFirst({
                  where: { schoolId },
                  orderBy: { createdAt: "desc" },
                  include: { terms: { orderBy: [{ startDate: "asc" }] } },
              }));

        let matchedTerm = data.termId
            ? targetSession?.terms?.find((t: any) => t.id === data.termId) ||
              (await (db as any).academicTerm.findFirst({
                  where: { id: data.termId, schoolId },
              }))
            : null;
        if (!matchedTerm && !data.termName?.trim() && targetSession?.terms?.length) {
            matchedTerm =
                targetSession.terms.find((t: any) => t.isActive) || targetSession.terms[0];
        }

        const resolvedTermName =
            matchedTerm?.name || (data.termName || "").trim() || "First Term";

        // Do NOT auto-fill the answer key when creating an OMR exam
        const defaultAnswerKey: Record<string, string[]> = {};
        const markingMode = normalizeMarkingMode(data.markingMode);

        const created = await (db as any).omrExam.create({
            data: {
                title,
                examCode,
                status: "DRAFT",
                markingMode,
                totalQuestions,
                optionsCount,
                totalMarks: Number(data.totalMarks) || 100,
                passingScore: Number(data.passingScore) || 50,
                durationMinutes,
                scoringType: (data.scoringType as any) || "EXACT_MATCH",
                negativeMarkValue: Number(data.negativeMarkValue) || 0,
                multipleBubbleRule: (data.multipleBubbleRule as any) || "INVALIDATE",
                unansweredRule: (data.unansweredRule as any) || "ZERO",
                examDate: data.examDate ? new Date(data.examDate) : new Date(),
                answerKey: defaultAnswerKey,
                layoutConfig: {
                    paperSize: "A4",
                    singlePage: true,
                    maxQuestions: MAX_OMR_QUESTIONS,
                    columns: (() => {
                        const geo = buildStandardSheetGeometry({
                            headerHeightMm: 34,
                            totalQuestions,
                            optionsCount,
                        });
                        return chooseOmrGridColumns(
                            totalQuestions,
                            geo.availHeightPage1Mm,
                            geo.minRowPitchMm
                        );
                    })(),
                    options: optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"],
                    fiducialMarkers: true,
                    fiducials: OMR_FIDUCIAL_CENTERS_MM,
                    qrHeader: true,
                },
                classId: data.classId,
                classArmId: data.classArmId || null,
                subjectId: data.subjectId,
                examinerId: data.examinerId || null,
                sessionId: targetSession?.id || null,
                termId: matchedTerm?.id || null,
                termName: resolvedTermName,
                schoolId,
            },
        });

        if (markingMode === "AUTOMATIC") {
            await ensureExamStudentSheets({
                id: created.id,
                examCode,
                schoolId,
                classId: data.classId,
                classArmId: data.classArmId || null,
            });
        }

        revalidatePath("/admin/exams");
        revalidatePath("/admin");

        return { success: true, examId: created.id };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to create OMR exam") };
    }
}

export async function updateOmrExamMarkingMode(examId: string, markingMode: string) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);

        const exam = await (db as any).omrExam.findFirst({
            where: { id: examId, schoolId },
        });
        if (!exam) {
            return { success: false, error: "OMR Exam not found" };
        }

        const normalized = normalizeMarkingMode(markingMode);
        await (db as any).omrExam.update({
            where: { id: exam.id },
            data: { markingMode: normalized },
        });

        let sheetsCount = 0;
        if (normalized === "AUTOMATIC") {
            const sheets = await ensureExamStudentSheets({
                id: exam.id,
                examCode: exam.examCode,
                schoolId,
                classId: exam.classId,
                classArmId: exam.classArmId,
            });
            sheetsCount = sheets.length;
        }

        revalidatePath(`/admin/exams/${examId}`);
        revalidatePath("/admin/exams");
        revalidatePath("/examiner");
        revalidatePath("/examiner/exams");
        revalidatePath(`/examiner/exams/${examId}`);

        return { success: true, markingMode: normalized, sheetsCount };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to update marking mode") };
    }
}

export async function updateOmrAnswerKey(
    examId: string,
    answerKey: Record<string, string[]>,
    settings?: {
        examinerId?: string | null;
        totalMarks?: number;
        passingScore?: number;
        negativeMarkValue?: number;
        multipleBubbleRule?: string;
    }
) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "EXAMINER", "SUPERADMIN"]);

        const exam = await (db as any).omrExam.findFirst({
            where: { id: examId, schoolId },
        });
        if (!exam) {
            return { success: false, error: "OMR Exam not found" };
        }

        const updateData: any = { answerKey };
        if (settings) {
            if (settings.examinerId !== undefined) updateData.examinerId = settings.examinerId || null;
            if (settings.totalMarks !== undefined) updateData.totalMarks = Number(settings.totalMarks);
            if (settings.passingScore !== undefined) updateData.passingScore = Number(settings.passingScore);
            if (settings.negativeMarkValue !== undefined)
                updateData.negativeMarkValue = Number(settings.negativeMarkValue);
            if (settings.multipleBubbleRule !== undefined)
                updateData.multipleBubbleRule = settings.multipleBubbleRule;
        }

        await (db as any).omrExam.update({
            where: { id: examId },
            data: updateData,
        });

        revalidatePath(`/admin/exams/${examId}`);
        revalidatePath("/admin/exams");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to update answer key") };
    }
}

/**
 * Internal helper to parse question->answer mappings from plain text (extracted from .txt, .csv, .docx, or .doc)
 */
function parseAnswerKeyFromText(
    rawText: string,
    totalQuestions: number,
    validOptions: string[]
): Record<string, string[]> {
    const validSet = new Set(validOptions.map((o) => o.toUpperCase()));
    const parsed: Record<string, string[]> = {};

    const lines = rawText
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith("#") && !l.startsWith("//"));

    // Pass 1: Look for explicit question-number + answer pairs (e.g. "1. A", "1: B", "Q1 - C", "1\tA", "1, A", "Question 1 = D")
    const pairRegex =
        /(?:^|[\s,;|\t])(?:q(?:uestion)?\s*(?:no\.?|number|#)?\s*)?(\d{1,3})\s*(?:[.):=\-\t,|/]+|\s+)\s*([A-Ea-e](?:\s*[,/]\s*[A-Ea-e])*)(?=$|[\s,;|\t])/g;

    for (const line of lines) {
        // Skip obvious table header lines like "Question | Answer"
        if (/^(?:s\/?n|no\.?|q(?:uestion)?(?:\s*no\.?)?)\s*[\t,;|:\-\s]+\s*(?:ans(?:wer)?s?|option|key|correct)/i.test(line)) {
            continue;
        }
        let match: RegExpExecArray | null;
        pairRegex.lastIndex = 0;
        while ((match = pairRegex.exec(line)) !== null) {
            const qNum = Number(match[1]);
            if (qNum >= 1 && qNum <= totalQuestions) {
                const rawOpts = (match[2] || "")
                    .split(/[,/\s]+/)
                    .map((s) => s.trim().toUpperCase())
                    .filter((s) => validSet.has(s));
                if (rawOpts.length > 0) {
                    parsed[String(qNum)] = Array.from(new Set(rawOpts));
                }
            }
        }
    }

    // Pass 2: Fallback if the file only lists sequential options line-by-line (e.g. "A\nB\nC...")
    if (Object.keys(parsed).length === 0) {
        let qIndex = 1;
        for (const line of lines) {
            if (qIndex > totalQuestions) break;
            const cleaned = line.trim().toUpperCase();
            if (validSet.has(cleaned)) {
                parsed[String(qIndex)] = [cleaned];
                qIndex++;
            }
        }
    }

    return parsed;
}

/**
 * Generates a downloadable sample Answer Key file in .xlsx, .txt, or .docx format
 */
export async function generateOmrAnswerKeySample(
    examId: string,
    format: "xlsx" | "txt" | "docx"
) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "EXAMINER", "SUPERADMIN"]);

        const exam = await (db as any).omrExam.findFirst({
            where: { id: examId, schoolId },
            include: {
                subject: { select: { name: true, code: true } },
                class: { select: { name: true } },
            },
        });

        if (!exam) {
            return { success: false, error: "OMR Examination not found." };
        }

        const totalQuestions = Number(exam.totalQuestions) || 50;
        const validOptions =
            exam.optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
        const safeCode = (exam.examCode || "OMR-EXAM").replace(/[^a-zA-Z0-9_-]/g, "_");

        if (format === "txt") {
            const headerLines = [
                `# GenAlpha OMR — Official Answer Key Template (.txt)`,
                `# Examination: ${exam.title} (${exam.examCode})`,
                `# Class: ${exam.class?.name || "N/A"} | Subject: ${exam.subject?.name || "N/A"}`,
                `# Total Questions: ${totalQuestions} | Valid Options: ${validOptions.join(", ")}`,
                `# Instructions: Replace the sample option letter next to each question number below, then upload.`,
                `# Supported formats: "1. A", "1: A", "1 - A", "1, A", or "1 A"`,
                ``,
            ];
            const bodyLines = Array.from({ length: totalQuestions }, (_, idx) => {
                const qNum = idx + 1;
                const sampleOpt = validOptions[idx % validOptions.length];
                return `${qNum}. ${sampleOpt}`;
            });
            const txtContent = [...headerLines, ...bodyLines, ""].join("\r\n");
            return {
                success: true,
                fileName: `${safeCode}-answer-key-sample.txt`,
                mimeType: "text/plain;charset=utf-8",
                base64: Buffer.from(txtContent, "utf-8").toString("base64"),
            };
        }

        if (format === "xlsx") {
            const xlsxMod: any = await import("xlsx");
            const XLSX = xlsxMod?.utils ? xlsxMod : xlsxMod?.default;
            const rows = Array.from({ length: totalQuestions }, (_, idx) => ({
                Question: idx + 1,
                Answer: validOptions[idx % validOptions.length],
            }));
            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.json_to_sheet(rows);
            ws["!cols"] = [{ wch: 14 }, { wch: 14 }];
            XLSX.utils.book_append_sheet(wb, ws, "AnswerKey");
            const xbuf: Buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
            return {
                success: true,
                fileName: `${safeCode}-answer-key-sample.xlsx`,
                mimeType:
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                base64: Buffer.from(xbuf).toString("base64"),
            };
        }

        if (format === "docx") {
            const docxMod: any = await import("docx");
            const {
                Document,
                Packer,
                Paragraph,
                TextRun,
                Table,
                TableRow,
                TableCell,
                WidthType,
            } = docxMod?.Document ? docxMod : docxMod?.default;

            const tableRows = [
                new TableRow({
                    children: [
                        new TableCell({
                            width: { size: 30, type: WidthType.PERCENTAGE },
                            children: [
                                new Paragraph({
                                    children: [
                                        new TextRun({ text: "Question", bold: true }),
                                    ],
                                }),
                            ],
                        }),
                        new TableCell({
                            width: { size: 70, type: WidthType.PERCENTAGE },
                            children: [
                                new Paragraph({
                                    children: [
                                        new TextRun({ text: "Answer", bold: true }),
                                    ],
                                }),
                            ],
                        }),
                    ],
                }),
                ...Array.from({ length: totalQuestions }, (_, idx) => {
                    const qNum = idx + 1;
                    const sampleOpt = validOptions[idx % validOptions.length];
                    return new TableRow({
                        children: [
                            new TableCell({
                                children: [
                                    new Paragraph({
                                        children: [new TextRun(String(qNum))],
                                    }),
                                ],
                            }),
                            new TableCell({
                                children: [
                                    new Paragraph({
                                        children: [new TextRun(sampleOpt)],
                                    }),
                                ],
                            }),
                        ],
                    });
                }),
            ];

            const doc = new Document({
                sections: [
                    {
                        children: [
                            new Paragraph({
                                children: [
                                    new TextRun({
                                        text: `GenAlpha OMR — Answer Key Template`,
                                        bold: true,
                                        size: 28,
                                    }),
                                ],
                            }),
                            new Paragraph({
                                children: [
                                    new TextRun({
                                        text: `${exam.title} (${exam.examCode}) • ${totalQuestions} Questions (${validOptions.join("/")})`,
                                        size: 20,
                                    }),
                                ],
                            }),
                            new Paragraph({
                                children: [
                                    new TextRun({
                                        text: `Fill in the Answer column in the table below with valid option letters (${validOptions.join("/")}) and upload this document.`,
                                        italics: true,
                                        size: 18,
                                    }),
                                ],
                            }),
                            new Table({
                                width: { size: 100, type: WidthType.PERCENTAGE },
                                rows: tableRows,
                            }),
                        ],
                    },
                ],
            });

            const dbuf: Buffer = await Packer.toBuffer(doc);
            return {
                success: true,
                fileName: `${safeCode}-answer-key-sample.docx`,
                mimeType:
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                base64: Buffer.from(dbuf).toString("base64"),
            };
        }

        return { success: false, error: "Unsupported sample format requested." };
    } catch (error: any) {
        return {
            success: false,
            error: formatServerError(error, "Failed to generate sample file."),
        };
    }
}

/**
 * Parses and saves a bulk-uploaded Answer Key file (.txt, .csv, .xlsx, .xls, .doc, .docx)
 */
export async function uploadOmrAnswerKeyFile(formData: FormData) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "EXAMINER", "SUPERADMIN"]);

        const examId = String(formData.get("examId") || "").trim();
        const file = formData.get("file") as File | null;

        if (!examId || !file) {
            return { success: false, error: "Exam ID and Answer Key file are required." };
        }

        const exam = await (db as any).omrExam.findFirst({
            where: { id: examId, schoolId },
        });
        if (!exam) {
            return { success: false, error: "OMR Examination not found." };
        }

        const totalQuestions = Number(exam.totalQuestions) || 50;
        const validOptions =
            exam.optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
        const validSet = new Set(validOptions);

        const fileName = (file.name || "").toLowerCase();
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        let parsedKey: Record<string, string[]> = {};

        if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls")) {
            const xlsxMod: any = await import("xlsx");
            const XLSX = xlsxMod?.utils ? xlsxMod : xlsxMod?.default;
            const wb = XLSX.read(buffer, { type: "buffer" });
            const firstSheetName = wb.SheetNames?.[0];
            if (!firstSheetName) {
                return { success: false, error: "The uploaded Excel workbook contains no sheets." };
            }
            const sheet = wb.Sheets[firstSheetName];
            const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });

            const textLines: string[] = [];
            let sequentialCandidateIndex = 1;
            const sequentialFallback: Record<string, string[]> = {};

            for (const row of rows) {
                const cells = (row || [])
                    .map((c) => String(c ?? "").trim())
                    .filter((c) => c.length > 0);
                if (cells.length === 0) continue;

                if (cells.length >= 2) {
                    let matchedInRow = false;
                    // Process pairs across the row (e.g. [1, "A"] or [1, "A", 2, "B"])
                    for (let i = 0; i + 1 < cells.length; i += 2) {
                        const cellLeft = cells[i] || "";
                        const cellRight = cells[i + 1] || "";
                        const c1 = cellLeft.replace(/^(?:q(?:uestion)?\s*#?\s*)/i, "").replace(/[.):\-]+$/, "").trim();
                        const qNum = Number(c1);
                        const rawAns = cellRight
                            .replace(/^(?:option|ans(?:wer)?)\s*/i, "")
                            .split(/[,/\s]+/)
                            .map((s) => s.trim().toUpperCase())
                            .filter((s) => validSet.has(s));

                        if (Number.isInteger(qNum) && qNum >= 1 && qNum <= totalQuestions && rawAns.length > 0) {
                            parsedKey[String(qNum)] = Array.from(new Set(rawAns));
                            matchedInRow = true;
                        } else {
                            textLines.push(`${cellLeft} ${cellRight}`);
                        }
                    }

                    // Handle 3+ column tables (e.g. [Q#, Topic/Notes, Answer])
                    if (!matchedInRow && cells.length >= 3) {
                        const qCandidate = (cells[0] || "")
                            .replace(/^(?:q(?:uestion)?\s*#?\s*)/i, "")
                            .replace(/[.):\-]+$/, "")
                            .trim();
                        const qNum = Number(qCandidate);
                        if (Number.isInteger(qNum) && qNum >= 1 && qNum <= totalQuestions) {
                            for (let j = cells.length - 1; j >= 1; j--) {
                                const tokens = (cells[j] || "")
                                    .replace(/^(?:option|ans(?:wer)?)\s*/i, "")
                                    .split(/[,/\s]+/)
                                    .map((s) => s.trim().toUpperCase())
                                    .filter(Boolean);
                                if (tokens.length > 0 && tokens.every((t) => validSet.has(t))) {
                                    parsedKey[String(qNum)] = Array.from(new Set(tokens));
                                    matchedInRow = true;
                                    break;
                                }
                            }
                        }
                        if (!matchedInRow) {
                            textLines.push(cells.join(" "));
                        }
                    }
                } else if (cells.length === 1) {
                    const single = cells[0] || "";
                    if (validSet.has(single.toUpperCase()) && sequentialCandidateIndex <= totalQuestions) {
                        sequentialFallback[String(sequentialCandidateIndex)] = [single.toUpperCase()];
                        sequentialCandidateIndex++;
                    } else if (single) {
                        textLines.push(single);
                    }
                }
            }

            if (Object.keys(parsedKey).length === 0 && textLines.length > 0) {
                parsedKey = parseAnswerKeyFromText(textLines.join("\n"), totalQuestions, validOptions);
            }
            if (Object.keys(parsedKey).length === 0 && Object.keys(sequentialFallback).length > 0) {
                parsedKey = sequentialFallback;
            }
        } else if (fileName.endsWith(".docx") || fileName.endsWith(".doc")) {
            let extractedText = "";
            const isZip =
                buffer.length >= 4 &&
                buffer[0] === 0x50 &&
                buffer[1] === 0x4b &&
                buffer[2] === 0x03 &&
                buffer[3] === 0x04;

            if (isZip) {
                const jszipMod: any = await import("jszip");
            const JSZip = jszipMod?.default ?? jszipMod;
                const zip = await JSZip.loadAsync(buffer);
                const docXmlFile = zip.file("word/document.xml");
                if (!docXmlFile) {
                    return {
                        success: false,
                        error: "Invalid .docx file (missing word/document.xml).",
                    };
                }
                const xml = await docXmlFile.async("string");
                extractedText = xml
                    .replace(/<\/w:p>\s*<\/w:tc>/g, "\t")
                    .replace(/<\/w:tc>/g, "\t")
                    .replace(/<\/w:p>|<\/w:tr>|<w:br[^/>]*\/>/g, "\n")
                    .replace(/<[^>]+>/g, "")
                    .replace(/&amp;/g, "&")
                    .replace(/&lt;/g, "<")
                    .replace(/&gt;/g, ">")
                    .replace(/&quot;/g, '"')
                    .replace(/&apos;/g, "'");
            } else {
                // Legacy .doc binary, RTF, or plain text with .doc extension
                const rawUtf8 = buffer.toString("utf-8");
                if (rawUtf8.trimStart().startsWith("{\\rtf")) {
                    extractedText = rawUtf8
                        .replace(/\\cell\b/gi, "\t")
                        .replace(/\\(?:row|par|line)\b/gi, "\n")
                        .replace(/\\tab\b/gi, "\t")
                        .replace(/\\'[0-9a-fA-F]{2}/g, " ")
                        .replace(/\\[a-zA-Z]+-?\d*\s?/g, "")
                        .replace(/[{}]/g, "");
                } else {
                    const utf8Printable = rawUtf8
                        .replace(/\x07/g, "\t")
                        .replace(/\r\n|\r/g, "\n")
                        .replace(/[^\x09\x0A\x20-\x7E]/g, "\n");
                    const utf16Printable = buffer
                        .toString("utf16le")
                        .replace(/\x07/g, "\t")
                        .replace(/\r\n|\r/g, "\n")
                        .replace(/[^\x09\x0A\x20-\x7E]/g, "\n");
                    extractedText = `${utf8Printable}\n${utf16Printable}`;
                }
            }

            parsedKey = parseAnswerKeyFromText(extractedText, totalQuestions, validOptions);
        } else if (fileName.endsWith(".txt") || fileName.endsWith(".csv")) {
            const rawText = buffer.toString("utf-8");
            parsedKey = parseAnswerKeyFromText(rawText, totalQuestions, validOptions);
        } else {
            return {
                success: false,
                error: "Unsupported file type. Please upload a .txt, .xlsx, .xls, .doc, or .docx file.",
            };
        }

        const matchedCount = Object.keys(parsedKey).length;
        if (matchedCount === 0) {
            return {
                success: false,
                error: `Could not detect any valid question-answer pairs (Questions 1–${totalQuestions}, Options ${validOptions.join("/")}) in "${file.name}". Please check the sample template format.`,
            };
        }

        await (db as any).omrExam.update({
            where: { id: examId },
            data: { answerKey: parsedKey },
        });

        const missingQuestions: number[] = [];
        for (let q = 1; q <= totalQuestions; q++) {
            const ansList = parsedKey[String(q)];
            if (!ansList || ansList.length === 0) {
                missingQuestions.push(q);
            }
        }

        revalidatePath(`/admin/exams/${examId}`);
        revalidatePath("/admin/exams");

        return {
            success: true,
            answerKey: parsedKey,
            matchedCount,
            totalQuestions,
            missingQuestions,
        };
    } catch (error: any) {
        return {
            success: false,
            error: formatServerError(error, "Failed to parse and upload Answer Key file."),
        };
    }
}

/**
 * Generates a cryptographically signed .omrpkg ExamPackage and publishes the OMR Exam
 */
export async function publishOmrExamAndGeneratePackage(examId: string) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);

        const exam = await (db as any).omrExam.findFirst({
            where: { id: examId, schoolId },
            include: {
                subject: true,
                class: true,
                classArm: true,
                session: {
                    select: {
                        id: true,
                        name: true,
                        terms: { select: { id: true, name: true } },
                    },
                },
                packages: { orderBy: { version: "desc" }, take: 1 },
            },
        });

        if (!exam) {
            return { success: false, error: "OMR Exam not found" };
        }

        const answerKey = (exam.answerKey || {}) as Record<string, string[]>;
        for (let q = 1; q <= exam.totalQuestions; q++) {
            const ans = answerKey[String(q)];
            if (!ans || ans.length === 0) {
                return {
                    success: false,
                    error: `Question ${q} is missing a valid answer in the Answer Key.`,
                };
            }
        }

        // Fetch student roster for the exam's class/arm
        const studentWhere: any = { schoolId, classId: exam.classId };
        if (exam.classArmId) studentWhere.classArmId = exam.classArmId;

        const students = await (db as any).studentProfile.findMany({
            where: studentWhere,
            orderBy: [{ fullName: "asc" }],
            select: {
                id: true,
                admissionNumber: true,
                fullName: true,
            },
        });

        const markingMode = normalizeMarkingMode(exam.markingMode);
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
            studentSheets.map((s: any) => [s.studentId, s.barcode])
        );

        const nextVersion = (exam.packages?.[0]?.version || 0) + 1;

        const periodLabels = resolveExamPeriodLabels(exam);

        const manifestPayload = {
            schemaVersion: "2.0.0",
            packageType: "GENALPHA_OMR_PACKAGE",
            generatedAt: new Date().toISOString(),
            version: nextVersion,
            schoolId,
            exam: {
                id: exam.id,
                examCode: exam.examCode,
                title: exam.title,
                markingMode,
                sessionName: periodLabels.sessionName || null,
                termName: periodLabels.termName || "First Term",
                durationMinutes: exam.durationMinutes || 60,
                subjectName: exam.subject?.name || "General",
                subjectCode: exam.subject?.code || "GEN",
                className: exam.class?.name || "",
                classArmName: exam.classArm?.name || null,
                totalQuestions: exam.totalQuestions,
                optionsCount: exam.optionsCount,
                totalMarks: exam.totalMarks,
                passingScore: exam.passingScore,
                scoringType: exam.scoringType,
                negativeMarkValue: exam.negativeMarkValue,
                multipleBubbleRule: exam.multipleBubbleRule,
                unansweredRule: exam.unansweredRule,
                layoutConfig: exam.layoutConfig || {},
                answerKey,
            },
            roster: students.map((s: any) => ({
                studentId: s.id,
                admissionNumber: s.admissionNumber,
                fullName: s.fullName,
                ...(barcodeByStudentId.has(s.id)
                    ? { sheetBarcode: barcodeByStudentId.get(s.id) }
                    : {}),
            })),
        };

        const canonicalString = JSON.stringify(manifestPayload);
        const packageHash = crypto.createHash("sha256").update(canonicalString).digest("hex");
        const signingSecret =
            process.env.OMR_PACKAGE_SIGNING_KEY?.trim() ||
            process.env.PACKAGE_SIGNING_SECRET?.trim() ||
            process.env.NEXTAUTH_SECRET?.trim() ||
            (process.env.NODE_ENV === "production"
                ? (() => {
                      throw new Error(
                          "Security configuration error: OMR_PACKAGE_SIGNING_KEY or NEXTAUTH_SECRET must be configured in production."
                      );
                  })()
                : "genalpha-omr-ed25519-signing-key");
        const signature = crypto
            .createHmac("sha256", signingSecret)
            .update(packageHash)
            .digest("hex");

        const result = await (db as any).$transaction(async (tx: any) => {
            await tx.omrExam.update({
                where: { id: examId },
                data: { status: "PUBLISHED" },
            });

            const pkg = await tx.examPackage.create({
                data: {
                    version: nextVersion,
                    packageHash,
                    signature,
                    manifestJson: manifestPayload,
                    examId: exam.id,
                    schoolId,
                },
            });

            await tx.omrRenderJob.create({
                data: {
                    status: "COMPLETED",
                    totalSheets: students.length || 1,
                    processedSheets: students.length || 1,
                    completedAt: new Date(),
                    examId: exam.id,
                    schoolId,
                },
            });

            return pkg;
        });

        revalidatePath(`/admin/exams/${examId}`);
        revalidatePath("/admin/exams");
        revalidatePath("/admin/packages");
        revalidatePath("/examiner");
        revalidatePath("/examiner/exams");
        revalidatePath(`/examiner/exams/${examId}`);
        revalidatePath("/admin");

        return {
            success: true,
            packageId: result.id,
            version: result.version,
            packageHash: result.packageHash,
        };
    } catch (error: any) {
        return {
            success: false,
            error: formatServerError(error, "Failed to publish OMR exam and generate package"),
        };
    }
}

export async function toggleOmrExamPublishStatus(
    examId: string,
    publish: boolean
): Promise<{
    success: boolean;
    status?: string;
    packageId?: string;
    version?: number;
    packageHash?: string;
    error?: string;
}> {
    if (publish) {
        return publishOmrExamAndGeneratePackage(examId);
    }
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);
        const exam = await (db as any).omrExam.findFirst({
            where: { id: examId, schoolId },
            select: { id: true },
        });
        if (!exam) {
            return { success: false, error: "Exam not found." };
        }

        await (db as any).omrExam.update({
            where: { id: examId },
            data: { status: "UNPUBLISHED" },
        });

        revalidatePath(`/admin/exams/${examId}`);
        revalidatePath("/admin/exams");
        revalidatePath("/admin/packages");
        revalidatePath("/examiner");
        revalidatePath("/examiner/exams");
        revalidatePath(`/examiner/exams/${examId}`);
        revalidatePath("/admin");

        return { success: true, status: "UNPUBLISHED" as const };
    } catch (error: any) {
        return {
            success: false,
            error: formatServerError(error, "Failed to unpublish OMR exam"),
        };
    }
}

export async function deleteOmrExam(examId: string) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);
        await (db as any).omrExam.deleteMany({
            where: { id: examId, schoolId },
        });
        revalidatePath("/admin/exams");
        revalidatePath("/admin");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to delete OMR exam") };
    }
}

// ============================================================================
// 3. OMR PACKAGES, RESULTS, OVERRIDES & CONFLICTS
// ============================================================================

export async function getOmrPackages() {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "EXAMINER", "SUPERADMIN"]);

        const packages = await (db as any).examPackage.findMany({
            where: { schoolId },
            orderBy: { createdAt: "desc" },
            include: {
                exam: {
                    select: {
                        id: true,
                        title: true,
                        examCode: true,
                        status: true,
                        totalQuestions: true,
                        optionsCount: true,
                        subject: { select: { name: true, code: true } },
                        class: { select: { name: true } },
                        classArm: { select: { name: true } },
                    },
                },
            },
        });

        return {
            success: true,
            packages: packages.map((p: any) => ({
                id: p.id,
                version: p.version,
                packageHash: p.packageHash,
                signature: p.signature,
                manifestJson: p.manifestJson,
                exam: p.exam,
                createdAt: p.createdAt.toISOString(),
            })),
        };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to load OMR packages"), packages: [] };
    }
}

export async function getOmrResultsOverview(examId?: string) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "EXAMINER", "SUPERADMIN"]);

        const itemWhere: any = { schoolId };
        const conflictWhere: any = { schoolId };
        if (examId) {
            itemWhere.examId = examId;
            conflictWhere.examId = examId;
        }

        const [resultItems, conflicts, resultPackages, exams] = await Promise.all([
            (db as any).resultItem.findMany({
                where: itemWhere,
                orderBy: { createdAt: "desc" },
                include: {
                    exam: {
                        select: {
                            id: true,
                            title: true,
                            examCode: true,
                            totalQuestions: true,
                            optionsCount: true,
                            totalMarks: true,
                            passingScore: true,
                            scoringType: true,
                            multipleBubbleRule: true,
                            unansweredRule: true,
                            negativeMarkValue: true,
                            answerKey: true,
                            subject: { select: { name: true } },
                            class: { select: { name: true } },
                        },
                    },
                    student: {
                        select: {
                            id: true,
                            admissionNumber: true,
                            fullName: true,
                        },
                    },
                    resultPackage: {
                        select: {
                            id: true,
                            batchId: true,
                            deviceId: true,
                            examinerId: true,
                            examiner: { select: { id: true, name: true } },
                            syncedAt: true,
                        },
                    },
                },
            }),
            (db as any).resultConflict.findMany({
                where: conflictWhere,
                orderBy: { createdAt: "desc" },
            }),
            (db as any).resultPackage.findMany({
                where: { schoolId },
                orderBy: { syncedAt: "desc" },
                take: 25,
                include: {
                    exam: { select: { title: true, examCode: true } },
                },
            }),
            (db as any).omrExam.findMany({
                where: { schoolId },
                orderBy: { createdAt: "desc" },
                select: {
                    id: true,
                    title: true,
                    examCode: true,
                    status: true,
                    class: { select: { name: true } },
                    subject: { select: { name: true } },
                },
            }),
        ]);

        return {
            success: true,
            resultItems: resultItems.map((ri: any) => ({
                ...ri,
                createdAt: ri.createdAt.toISOString(),
                updatedAt: ri.updatedAt.toISOString(),
                rejectedAt: ri.rejectedAt ? ri.rejectedAt.toISOString() : null,
                rejectionReason: ri.rejectionReason || null,
                rejectedByName: ri.rejectedByName || null,
                resultPackage: ri.resultPackage
                    ? {
                          ...ri.resultPackage,
                          syncedAt: ri.resultPackage.syncedAt.toISOString(),
                      }
                    : null,
            })),
            conflicts: conflicts.map((c: any) => ({
                ...c,
                createdAt: c.createdAt.toISOString(),
                resolvedAt: c.resolvedAt ? c.resolvedAt.toISOString() : null,
            })),
            resultPackages: resultPackages.map((rp: any) => ({
                ...rp,
                syncedAt: rp.syncedAt.toISOString(),
            })),
            exams,
        };
    } catch (error: any) {
        return {
            success: false,
            error: formatServerError(error, "Failed to fetch OMR results"),
            resultItems: [],
            conflicts: [],
            resultPackages: [],
            exams: [],
        };
    }
}

export async function rejectOmrResultItem(itemId: string, reason: string) {
    try {
        const { schoolId, userId, userName } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);
        const cleanReason = String(reason || "").trim();
        if (!cleanReason) {
            return {
                success: false,
                error: "Provide a rejection reason so the examiner knows why to re-grade this script.",
            };
        }

        const item = await (db as any).resultItem.findFirst({
            where: { id: itemId, schoolId },
            select: {
                id: true,
                examId: true,
                studentId: true,
                studentIdentifier: true,
                school: { select: { name: true, subdomain: true } },
                exam: { select: { title: true, examCode: true } },
                student: { select: { firstName: true, lastName: true, middleName: true } },
                resultPackage: {
                    select: {
                        examiner: { select: { name: true, email: true } },
                    },
                },
            },
        });
        if (!item) {
            return { success: false, error: "Result item not found." };
        }

        const rejectedByName = userName || "Administrator";

        await (db as any).$transaction(async (tx: any) => {
            await tx.resultItem.update({
                where: { id: itemId },
                data: {
                    status: "REJECTED",
                    rejectionReason: cleanReason,
                    rejectedAt: new Date(),
                    rejectedById: userId,
                    rejectedByName,
                    flaggedForReview: true,
                },
            });

            await tx.omrStudentSheet.updateMany({
                where: {
                    examId: item.examId,
                    schoolId,
                    OR: [
                        ...(item.studentId ? [{ studentId: item.studentId }] : []),
                        ...(item.studentIdentifier
                            ? [{ studentIdentifier: item.studentIdentifier }]
                            : []),
                    ],
                },
                data: {
                    status: "REJECTED",
                    gradedAt: null,
                },
            });

            await tx.omrExam.updateMany({
                where: {
                    id: item.examId,
                    schoolId,
                    status: "COMPLETED",
                },
                data: {
                    status: "PUBLISHED",
                },
            });
        });

        const examinerEmail = item.resultPackage?.examiner?.email;
        if (examinerEmail && item.school?.subdomain) {
            const studentFullName = item.student
                ? [item.student.firstName, item.student.middleName, item.student.lastName]
                      .filter(Boolean)
                      .join(" ")
                : item.studentIdentifier || "Candidate";
            await sendOmrScriptRejectedEmail({
                examinerName: item.resultPackage?.examiner?.name || "Examiner",
                examinerEmail,
                schoolName: item.school.name,
                subdomain: item.school.subdomain,
                examTitle: item.exam?.title || "OMR Examination",
                examCode: item.exam?.examCode || item.examId,
                studentName: studentFullName,
                studentIdentifier: item.studentIdentifier || "—",
                reason: cleanReason,
                rejectedByName,
            }).catch((err) => {
                console.error("[OMR] Failed to send rejected script email:", err);
            });
        }

        revalidatePath("/admin/results");
        revalidatePath("/admin/exams");
        revalidatePath(`/admin/exams/${item.examId}`);
        revalidatePath("/examiner");
        revalidatePath("/examiner/exams");
        revalidatePath("/examiner/sync");
        revalidatePath(`/examiner/exams/${item.examId}`);
        return { success: true };
    } catch (error: any) {
        return {
            success: false,
            error: formatServerError(error, "Failed to reject OMR result for re-grading"),
        };
    }
}

export async function verifyOmrResultItem(itemId: string) {
    try {
        const { schoolId } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);
        const item = await (db as any).resultItem.findFirst({
            where: { id: itemId, schoolId },
            select: { id: true, examId: true },
        });
        if (!item) {
            return { success: false, error: "Result item not found." };
        }

        await (db as any).resultItem.update({
            where: { id: itemId },
            data: {
                status: "VERIFIED",
                flaggedForReview: false,
                rejectionReason: null,
                rejectedAt: null,
                rejectedById: null,
                rejectedByName: null,
            },
        });

        await syncExamCompletionStatus(db, item.examId, schoolId);

        revalidatePath("/admin/results");
        revalidatePath("/admin/exams");
        revalidatePath(`/admin/exams/${item.examId}`);
        revalidatePath("/examiner");
        revalidatePath("/examiner/exams");
        revalidatePath(`/examiner/exams/${item.examId}`);
        revalidatePath("/examiner/sync");
        return { success: true };
    } catch (error: any) {
        return {
            success: false,
            error: formatServerError(error, "Failed to verify OMR result"),
        };
    }
}

export async function resolveOmrConflict(
    conflictId: string,
    resolution: "ACCEPT_EXISTING" | "ACCEPT_INCOMING" | "MANUAL_OVERRIDE",
    manualAnswers?: Record<string, string[]>
) {
    try {
        const { schoolId, userId } = await requireSchoolContext(["ADMIN", "SUPERADMIN"]);

        const conflict = await (db as any).resultConflict.findFirst({
            where: { id: conflictId, schoolId },
        });
        if (!conflict) {
            return { success: false, error: "Conflict record not found" };
        }

        const exam = await (db as any).omrExam.findFirst({
            where: { id: conflict.examId, schoolId },
        });
        if (!exam) {
            return { success: false, error: "Associated OMR exam not found" };
        }

        if (resolution === "ACCEPT_INCOMING" || resolution === "MANUAL_OVERRIDE") {
            const incomingPayload = (conflict.incomingPayload || {}) as any;
            const chosenAnswers =
                resolution === "MANUAL_OVERRIDE" && manualAnswers
                    ? manualAnswers
                    : (incomingPayload.answers || {}) as Record<string, string[]>;

            const scored = scoreOmrAnswers(
                chosenAnswers,
                (exam.answerKey || {}) as Record<string, string[]>,
                {
                    totalQuestions: exam.totalQuestions,
                    totalMarks: exam.totalMarks,
                    negativeMarkValue: exam.negativeMarkValue,
                    multipleBubbleRule: exam.multipleBubbleRule,
                    unansweredRule: exam.unansweredRule,
                }
            );

            await (db as any).resultItem.updateMany({
                where: {
                    examId: conflict.examId,
                    studentIdentifier: conflict.studentIdentifier,
                    schoolId,
                },
                data: {
                    answers: chosenAnswers,
                    rawScore: scored.rawScore,
                    totalMarks: scored.totalMarks,
                    percentage: scored.percentage,
                    correctCount: scored.correctCount,
                    wrongCount: scored.wrongCount,
                    blankCount: scored.blankCount,
                    invalidCount: scored.invalidCount,
                    flaggedForReview: false,
                },
            });
        }

        await (db as any).resultConflict.update({
            where: { id: conflictId },
            data: {
                status: "RESOLVED",
                resolution,
                resolvedById: userId,
                resolvedAt: new Date(),
            },
        });

        revalidatePath("/admin/results");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to resolve conflict") };
    }
}

/**
 * Grade & sync a student OMR sheet from the Examiner Hub or Admin Testing console
 */
export async function gradeAndSyncStudentOmrSheet(data: {
    examId: string;
    studentId?: string;
    studentIdentifier: string;
    sheetBarcode?: string;
    answers: Record<string, string[]>;
    confidence?: number;
    deviceId?: string;
}) {
    try {
        const { schoolId, userId } = await requireSchoolContext(["ADMIN", "EXAMINER", "SUPERADMIN"]);

        const exam = await (db as any).omrExam.findFirst({
            where: { id: data.examId, schoolId },
        });
        if (!exam) {
            return { success: false, error: "OMR Exam not found" };
        }

        const markingMode = normalizeMarkingMode(exam.markingMode);
        const rawBarcode = (data.sheetBarcode || "").trim().toUpperCase();

        let resolvedStudentId = data.studentId || null;
        let resolvedStudentIdentifier = (data.studentIdentifier || "").trim();
        let resolvedStudentName: string | null = null;
        let matchedSheetId: string | null = null;

        if (rawBarcode) {
            const matchedSheet = await (db as any).omrStudentSheet.findFirst({
                where: { schoolId, barcode: rawBarcode },
            });
            if (!matchedSheet) {
                return {
                    success: false,
                    error: `Barcode "${rawBarcode}" does not match any issued student sheet in this school.`,
                };
            }
            if (matchedSheet.examId !== exam.id) {
                return {
                    success: false,
                    error: `Barcode "${rawBarcode}" belongs to a different exam and cannot be graded under ${exam.examCode}.`,
                };
            }
            matchedSheetId = matchedSheet.id;
            resolvedStudentId = matchedSheet.studentId;
            resolvedStudentIdentifier = matchedSheet.studentIdentifier;
            resolvedStudentName = matchedSheet.studentName;
        }

        if (!resolvedStudentIdentifier) {
            return {
                success: false,
                error: "Student identifier or sheet barcode is required to grade this sheet.",
            };
        }

        const scored = scoreOmrAnswers(
            data.answers,
            (exam.answerKey || {}) as Record<string, string[]>,
            {
                totalQuestions: exam.totalQuestions,
                totalMarks: exam.totalMarks,
                negativeMarkValue: exam.negativeMarkValue,
                multipleBubbleRule: exam.multipleBubbleRule,
                unansweredRule: exam.unansweredRule,
            }
        );

        const existingItem = await (db as any).resultItem.findUnique({
            where: {
                examId_studentIdentifier: {
                    examId: exam.id,
                    studentIdentifier: resolvedStudentIdentifier,
                },
            },
        });

        if (exam.status === "COMPLETED" && existingItem?.status !== "REJECTED") {
            return {
                success: false,
                error: "This examination has completed grading and submission. It is closed for regrading unless an admin rejects a script.",
            };
        }

        const batchId = `WEB-SYNC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

        const resultPkg = await (db as any).resultPackage.create({
            data: {
                batchId,
                deviceId: data.deviceId || "WEB-EXAMINER-CONSOLE",
                examinerId: userId,
                totalSheets: 1,
                flaggedSheets: scored.flaggedForReview ? 1 : 0,
                payloadHash: crypto
                    .createHash("sha256")
                    .update(JSON.stringify(data.answers))
                    .digest("hex"),
                examId: exam.id,
                schoolId,
            },
        });

        // If an active (non-rejected) item already exists with different answers, create a ResultConflict
        if (existingItem && existingItem.status !== "REJECTED") {
            const existingJson = JSON.stringify(existingItem.answers || {});
            const incomingJson = JSON.stringify(data.answers || {});

            if (existingJson !== incomingJson) {
                await (db as any).resultConflict.create({
                    data: {
                        examId: exam.id,
                        studentId: resolvedStudentId,
                        studentIdentifier: resolvedStudentIdentifier,
                        conflictType: "DUPLICATE_SCAN_MISMATCH",
                        status: "OPEN",
                        existingPayload: {
                            rawScore: existingItem.rawScore,
                            percentage: existingItem.percentage,
                            answers: existingItem.answers,
                        },
                        incomingPayload: {
                            rawScore: scored.rawScore,
                            percentage: scored.percentage,
                            answers: data.answers,
                            ...(rawBarcode ? { sheetBarcode: rawBarcode } : {}),
                        },
                        schoolId,
                    },
                });

                revalidatePath("/admin/results");
                revalidatePath("/examiner");
                return {
                    success: true,
                    conflictCreated: true,
                    studentIdentifier: resolvedStudentIdentifier,
                    studentName: resolvedStudentName,
                    scored,
                };
            }
        }

        const scanMetadata = {
            markingMode,
            ...(rawBarcode ? { sheetBarcode: rawBarcode } : {}),
        };

        const item = await (db as any).resultItem.upsert({
            where: {
                examId_studentIdentifier: {
                    examId: exam.id,
                    studentIdentifier: resolvedStudentIdentifier,
                },
            },
            update: {
                studentId: resolvedStudentId || undefined,
                rawScore: scored.rawScore,
                totalMarks: scored.totalMarks,
                percentage: scored.percentage,
                correctCount: scored.correctCount,
                wrongCount: scored.wrongCount,
                blankCount: scored.blankCount,
                invalidCount: scored.invalidCount,
                confidence: data.confidence ?? 0.99,
                flaggedForReview: scored.flaggedForReview,
                answers: data.answers,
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
                studentId: resolvedStudentId,
                rawScore: scored.rawScore,
                totalMarks: scored.totalMarks,
                percentage: scored.percentage,
                correctCount: scored.correctCount,
                wrongCount: scored.wrongCount,
                blankCount: scored.blankCount,
                invalidCount: scored.invalidCount,
                confidence: data.confidence ?? 0.99,
                flaggedForReview: scored.flaggedForReview,
                answers: data.answers,
                scanMetadata,
                status: "REVIEWED",
                resultPackageId: resultPkg.id,
                examId: exam.id,
                schoolId,
            },
        });

        await (db as any).omrStudentSheet.updateMany({
            where: matchedSheetId
                ? { id: matchedSheetId, schoolId }
                : {
                      examId: exam.id,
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

        await syncExamCompletionStatus(db, exam.id, schoolId);

        revalidatePath(`/admin/exams/${exam.id}`);
        revalidatePath("/admin/results");
        revalidatePath("/examiner");
        revalidatePath("/examiner/exams");
        revalidatePath(`/examiner/exams/${exam.id}`);
        revalidatePath("/examiner/sync");
        revalidatePath("/admin");

        return {
            success: true,
            conflictCreated: false,
            resultItemId: item.id,
            studentIdentifier: resolvedStudentIdentifier,
            studentName: resolvedStudentName,
            scored,
        };
    } catch (error: any) {
        return { success: false, error: formatServerError(error, "Failed to grade OMR sheet") };
    }
}

function countConfiguredAnswerKeyQuestions(
    answerKey: unknown,
    totalQuestions: number
): number {
    const keyObj = (answerKey && typeof answerKey === "object"
        ? answerKey
        : {}) as Record<string, unknown>;
    let configured = 0;
    for (let q = 1; q <= totalQuestions; q++) {
        const val = keyObj[String(q)];
        if (Array.isArray(val) && val.length > 0) {
            configured++;
        }
    }
    return configured;
}

// ============================================================================
// 4. EXAMINER PORTAL MONITORING & SYNC TRACKING ACTIONS
// ============================================================================

export async function getExaminerPortalOverview() {
    try {
        const { schoolId, userId, role, userName } = await requireSchoolContext([
            "EXAMINER",
            "ADMIN",
            "SUPERADMIN",
        ]);

        const [
            examinerProfile,
            school,
            exams,
            students,
            resultItems,
            resultPackages,
            conflicts,
            studentSheets,
        ] = await Promise.all([
            (db as any).examinerProfile.findUnique({
                where: { userId },
                include: { user: { select: { name: true, email: true } } },
            }),
            (db as any).school.findUnique({
                where: { id: schoolId },
                include: { group: true },
            }),
            (db as any).omrExam.findMany({
                where: {
                    schoolId,
                    status: { in: ["PUBLISHED", "ACTIVE", "COMPLETED"] },
                },
                orderBy: { createdAt: "desc" },
                include: {
                    subject: { select: { id: true, name: true, code: true } },
                    class: { select: { id: true, name: true } },
                    classArm: { select: { id: true, name: true } },
                    session: {
                        select: {
                            id: true,
                            name: true,
                            terms: { select: { id: true, name: true } },
                        },
                    },
                    examiner: {
                        select: {
                            id: true,
                            examinerCode: true,
                            firstName: true,
                            lastName: true,
                        },
                    },
                    packages: {
                        orderBy: { version: "desc" },
                        take: 1,
                        select: {
                            id: true,
                            version: true,
                            packageHash: true,
                            createdAt: true,
                        },
                    },
                },
            }),
            (db as any).studentProfile.findMany({
                where: { schoolId },
                select: { id: true, classId: true, classArmId: true },
            }),
            (db as any).resultItem.findMany({
                where: { schoolId },
                orderBy: { updatedAt: "desc" },
                include: {
                    exam: { select: { id: true, title: true, examCode: true } },
                    student: {
                        select: {
                            id: true,
                            fullName: true,
                            admissionNumber: true,
                        },
                    },
                    resultPackage: {
                        select: {
                            id: true,
                            batchId: true,
                            deviceId: true,
                            examinerId: true,
                            syncedAt: true,
                        },
                    },
                },
            }),
            (db as any).resultPackage.findMany({
                where: { schoolId },
                orderBy: { syncedAt: "desc" },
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
                    examiner: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                        },
                    },
                    _count: {
                        select: { items: true, conflicts: true },
                    },
                },
            }),
            (db as any).resultConflict.findMany({
                where: { schoolId },
                orderBy: { createdAt: "desc" },
                take: 100,
                include: {
                    exam: { select: { id: true, title: true, examCode: true } },
                },
            }),
            (db as any).omrStudentSheet.findMany({
                where: { schoolId },
                select: { examId: true, status: true },
            }),
        ]);

        // Pre-compute O(1) class & arm enrollment counts
        const countByClass = new Map<string, number>();
        const countByClassArm = new Map<string, number>();
        for (const s of students) {
            if (s.classId) {
                countByClass.set(s.classId, (countByClass.get(s.classId) || 0) + 1);
                if (s.classArmId) {
                    const key = `${s.classId}:${s.classArmId}`;
                    countByClassArm.set(key, (countByClassArm.get(key) || 0) + 1);
                }
            }
        }

        const assignedExamIdsSet = new Set<string>(
            Array.isArray(examinerProfile?.assignedExamIds)
                ? examinerProfile.assignedExamIds
                : []
        );

        // Pre-index metrics by examId
        const resultStatsByExam = new Map<
            string,
            {
                graded: number;
                rejected: number;
                flagged: number;
                passed: number;
                lastResultAt: string | null;
            }
        >();
        const examPassThreshold = new Map<string, number>();
        for (const ex of exams) {
            examPassThreshold.set(ex.id, Number(ex.passingScore) || 50);
        }

        for (const ri of resultItems) {
            const curr = resultStatsByExam.get(ri.examId) || {
                graded: 0,
                rejected: 0,
                flagged: 0,
                passed: 0,
                lastResultAt: null,
            };
            if (ri.status === "REJECTED") {
                curr.rejected += 1;
            } else {
                curr.graded += 1;
                if (ri.flaggedForReview) curr.flagged += 1;
                const passThreshold = examPassThreshold.get(ri.examId) ?? 50;
                if (Number(ri.percentage) >= passThreshold) curr.passed += 1;
            }
            const ts = ri.updatedAt ? ri.updatedAt.toISOString() : null;
            if (ts && (!curr.lastResultAt || ts > curr.lastResultAt)) {
                curr.lastResultAt = ts;
            }
            resultStatsByExam.set(ri.examId, curr);
        }

        const syncStatsByExam = new Map<
            string,
            {
                totalBatches: number;
                myBatches: number;
                myUploadedSheets: number;
                latestSyncAt: string | null;
                latestSyncDevice: string | null;
                latestSyncUploader: string | null;
            }
        >();
        for (const rp of resultPackages) {
            const curr = syncStatsByExam.get(rp.examId) || {
                totalBatches: 0,
                myBatches: 0,
                myUploadedSheets: 0,
                latestSyncAt: null,
                latestSyncDevice: null,
                latestSyncUploader: null,
            };
            curr.totalBatches += 1;
            if (rp.examinerId === userId) {
                curr.myBatches += 1;
                curr.myUploadedSheets += Number(rp.totalSheets) || 0;
            }
            const syncIso = rp.syncedAt ? rp.syncedAt.toISOString() : null;
            if (!curr.latestSyncAt && syncIso) {
                curr.latestSyncAt = syncIso;
                curr.latestSyncDevice = rp.deviceId || "Mobile Scanner";
                curr.latestSyncUploader = rp.examiner?.name || rp.examiner?.email || "Examiner Device";
            }
            syncStatsByExam.set(rp.examId, curr);
        }

        const conflictStatsByExam = new Map<string, { open: number; resolved: number }>();
        for (const c of conflicts) {
            const curr = conflictStatsByExam.get(c.examId) || { open: 0, resolved: 0 };
            if (c.status === "OPEN") curr.open += 1;
            else curr.resolved += 1;
            conflictStatsByExam.set(c.examId, curr);
        }

        const sheetStatsByExam = new Map<string, { issued: number; autoGraded: number }>();
        for (const sh of studentSheets) {
            const curr = sheetStatsByExam.get(sh.examId) || { issued: 0, autoGraded: 0 };
            curr.issued += 1;
            if (sh.status === "GRADED") curr.autoGraded += 1;
            sheetStatsByExam.set(sh.examId, curr);
        }

        const enrichedExams = exams.map((e: any) => {
            const { sessionName, termName } = resolveExamPeriodLabels(e);
            const enrolledCount = e.classArmId
                ? countByClassArm.get(`${e.classId}:${e.classArmId}`) || 0
                : countByClass.get(e.classId) || 0;
            const answerKeyConfiguredCount = countConfiguredAnswerKeyQuestions(
                e.answerKey,
                e.totalQuestions
            );
            const isAssignedToMe = Boolean(
                examinerProfile &&
                    (e.examinerId === examinerProfile.id || assignedExamIdsSet.has(e.id))
            );
            const isOpenCampusExam = !e.examinerId;
            const assignmentScope: "ASSIGNED_TO_YOU" | "OPEN_CAMPUS" | "ASSIGNED_TO_OTHER" =
                isAssignedToMe
                    ? "ASSIGNED_TO_YOU"
                    : isOpenCampusExam
                      ? "OPEN_CAMPUS"
                      : "ASSIGNED_TO_OTHER";

            const rStats = resultStatsByExam.get(e.id) || {
                graded: 0,
                rejected: 0,
                flagged: 0,
                passed: 0,
                lastResultAt: null,
            };
            const sStats = syncStatsByExam.get(e.id) || {
                totalBatches: 0,
                myBatches: 0,
                myUploadedSheets: 0,
                latestSyncAt: null,
                latestSyncDevice: null,
                latestSyncUploader: null,
            };
            const cStats = conflictStatsByExam.get(e.id) || { open: 0, resolved: 0 };
            const shStats = sheetStatsByExam.get(e.id) || { issued: 0, autoGraded: 0 };
            const latestPkg = e.packages?.[0] || null;

            return {
                id: e.id,
                title: e.title,
                examCode: e.examCode,
                status: e.status,
                markingMode: normalizeMarkingMode(e.markingMode),
                sessionName: sessionName || "Active Session",
                termName: termName || "First Term",
                durationMinutes: e.durationMinutes || 60,
                totalQuestions: e.totalQuestions,
                optionsCount: e.optionsCount,
                totalMarks: e.totalMarks,
                passingScore: e.passingScore,
                examDate: e.examDate ? e.examDate.toISOString() : null,
                subject: e.subject,
                class: e.class,
                classArm: e.classArm,
                isAssignedToMe,
                isOpenCampusExam,
                assignmentScope,
                assignedExaminer: e.examiner
                    ? {
                          id: e.examiner.id,
                          examinerCode: e.examiner.examinerCode,
                          name: `${e.examiner.firstName} ${e.examiner.lastName}`.trim(),
                      }
                    : null,
                enrolledCount,
                answerKeyConfiguredCount,
                keyReady: answerKeyConfiguredCount >= e.totalQuestions,
                latestPackage: latestPkg
                    ? {
                          id: latestPkg.id,
                          version: latestPkg.version,
                          packageHash: latestPkg.packageHash,
                          createdAt: latestPkg.createdAt.toISOString(),
                      }
                    : null,
                gradedSheetsCount: rStats.graded,
                rejectedSheetsCount: rStats.rejected,
                gradingClosed: e.status === "COMPLETED" && rStats.rejected === 0,
                flaggedSheetsCount: rStats.flagged,
                passedSheetsCount: rStats.passed,
                lastResultAt: rStats.lastResultAt,
                syncBatchesCount: sStats.totalBatches,
                mySyncBatchesCount: sStats.myBatches,
                myUploadedSheetsCount: sStats.myUploadedSheets,
                latestSyncAt: sStats.latestSyncAt,
                latestSyncDevice: sStats.latestSyncDevice,
                latestSyncUploader: sStats.latestSyncUploader,
                openConflictsCount: cStats.open,
                resolvedConflictsCount: cStats.resolved,
                issuedSheetsCount: shStats.issued,
                autoGradedSheetsCount: shStats.autoGraded,
                createdAt: e.createdAt.toISOString(),
            };
        });

        const releaseInfo = getOmrAppReleaseInfo();
        const resolvedSubdomain = school?.group?.subdomain || school?.subdomain || "";

        return {
            success: true,
            examiner: {
                id: examinerProfile?.id || null,
                userId,
                role,
                name: examinerProfile?.user?.name || userName,
                email: examinerProfile?.user?.email || "",
                examinerCode:
                    examinerProfile?.examinerCode ||
                    (role === "ADMIN" ? "CAMPUS-ADMIN" : "EXAMINER"),
                phone: examinerProfile?.phone || "",
            },
            school: {
                id: school?.id || schoolId,
                name: school?.campusName
                    ? `${school.group?.name || school.name} — ${school.campusName}`
                    : school?.name || "GenAlpha OMR Institution",
                campusName: school?.campusName || null,
                subdomain: resolvedSubdomain,
                themePrimary: school?.themePrimary || school?.group?.themePrimary || "#141f52",
                themeSecondary:
                    school?.themeSecondary || school?.group?.themeSecondary || "#FFD700",
                logoUrl: school?.logoUrl || school?.group?.logoUrl || null,
            },
            exams: enrichedExams,
            recentSyncBatches: resultPackages.map((rp: any) => ({
                id: rp.id,
                examId: rp.examId,
                examCode: rp.exam?.examCode || "OMR",
                examTitle: rp.exam?.title || "OMR Examination",
                subjectName: rp.exam?.subject?.name || "Subject",
                batchId: rp.batchId || rp.id,
                deviceId: rp.deviceId || "Mobile Scanner",
                status: rp.status || "completed",
                totalSheets: rp.totalSheets || 0,
                processedSheets: rp.processedSheets || rp._count?.items || 0,
                flaggedSheets: rp.flaggedSheets || 0,
                itemsCount: rp._count?.items || 0,
                conflictsCount: rp._count?.conflicts || 0,
                payloadHash: rp.payloadHash || "",
                uploadedByMe: rp.examinerId === userId,
                uploaderName: rp.examiner?.name || rp.examiner?.email || "Campus Device",
                syncedAt: rp.syncedAt.toISOString(),
            })),
            recentSyncedItems: resultItems.slice(0, 60).map((ri: any) => {
                const meta = (ri.scanMetadata || {}) as any;
                return {
                    id: ri.id,
                    examId: ri.examId,
                    examCode: ri.exam?.examCode || "OMR",
                    examTitle: ri.exam?.title || "OMR Examination",
                    studentIdentifier: ri.studentIdentifier,
                    studentName: ri.student?.fullName || ri.studentIdentifier,
                    rawScore: ri.rawScore,
                    totalMarks: ri.totalMarks,
                    percentage: ri.percentage,
                    correctCount: ri.correctCount,
                    wrongCount: ri.wrongCount,
                    blankCount: ri.blankCount,
                    invalidCount: ri.invalidCount,
                    flaggedForReview: Boolean(ri.flaggedForReview),
                    status: ri.status || "REVIEWED",
                    rejectionReason: ri.rejectionReason || null,
                    rejectedAt: ri.rejectedAt ? ri.rejectedAt.toISOString() : null,
                    rejectedByName: ri.rejectedByName || null,
                    markingMode: meta?.markingMode || "MANUAL",
                    sheetBarcode: meta?.sheetBarcode || null,
                    deviceId: ri.resultPackage?.deviceId || "TAURI-OMR-APP",
                    batchId: ri.resultPackage?.batchId || null,
                    uploadedByMe: ri.resultPackage?.examinerId === userId,
                    syncedAt: ri.updatedAt.toISOString(),
                };
            }),
            conflicts: conflicts.map((c: any) => ({
                id: c.id,
                examId: c.examId,
                examCode: c.exam?.examCode || "OMR",
                examTitle: c.exam?.title || "OMR Examination",
                studentIdentifier: c.studentIdentifier,
                conflictType: c.conflictType,
                status: c.status,
                resolution: c.resolution || null,
                existingScore: c.existingPayload?.rawScore ?? null,
                existingPct: c.existingPayload?.percentage ?? null,
                incomingScore: c.incomingPayload?.rawScore ?? null,
                incomingPct: c.incomingPayload?.percentage ?? null,
                createdAt: c.createdAt.toISOString(),
                resolvedAt: c.resolvedAt ? c.resolvedAt.toISOString() : null,
            })),
            releaseInfo,
        };
    } catch (error: any) {
        return {
            success: false,
            error: formatServerError(error, "Failed to load Examiner Portal overview."),
            examiner: null,
            school: null,
            exams: [],
            recentSyncBatches: [],
            recentSyncedItems: [],
            conflicts: [],
            releaseInfo: getOmrAppReleaseInfo(),
        };
    }
}

export async function getExaminerExamDetail(examId: string) {
    try {
        const { schoolId, userId, role, userName } = await requireSchoolContext([
            "EXAMINER",
            "ADMIN",
            "SUPERADMIN",
        ]);

        const [examinerProfile, exam, school, resultPackages, conflicts] = await Promise.all([
            (db as any).examinerProfile.findUnique({
                where: { userId },
                include: { user: { select: { name: true, email: true } } },
            }),
            (db as any).omrExam.findFirst({
                where: {
                    id: examId,
                    schoolId,
                    ...(role === "EXAMINER"
                        ? { status: { in: ["PUBLISHED", "ACTIVE", "COMPLETED"] } }
                        : {}),
                },
                include: {
                    subject: true,
                    class: { include: { arms: true } },
                    classArm: true,
                    session: {
                        select: {
                            id: true,
                            name: true,
                            terms: { select: { id: true, name: true } },
                        },
                    },
                    examiner: {
                        select: {
                            id: true,
                            examinerCode: true,
                            firstName: true,
                            lastName: true,
                        },
                    },
                    packages: { orderBy: { version: "desc" } },
                    resultItems: {
                        orderBy: { updatedAt: "desc" },
                        include: {
                            student: {
                                select: {
                                    id: true,
                                    admissionNumber: true,
                                    fullName: true,
                                },
                            },
                            resultPackage: {
                                select: {
                                    id: true,
                                    batchId: true,
                                    deviceId: true,
                                    examinerId: true,
                                    syncedAt: true,
                                },
                            },
                        },
                    },
                },
            }),
            (db as any).school.findUnique({
                where: { id: schoolId },
                include: { group: true },
            }),
            (db as any).resultPackage.findMany({
                where: { examId, schoolId },
                orderBy: { syncedAt: "desc" },
                include: {
                    examiner: { select: { id: true, name: true, email: true } },
                    _count: { select: { items: true, conflicts: true } },
                },
            }),
            (db as any).resultConflict.findMany({
                where: { examId, schoolId },
                orderBy: { createdAt: "desc" },
            }),
        ]);

        if (!exam) {
            return { success: false, error: "OMR Examination not found." };
        }

        const studentWhere: any = { schoolId, classId: exam.classId };
        if (exam.classArmId) studentWhere.classArmId = exam.classArmId;

        const students = await (db as any).studentProfile.findMany({
            where: studentWhere,
            orderBy: [{ fullName: "asc" }],
            select: {
                id: true,
                admissionNumber: true,
                fullName: true,
                sex: true,
                classArm: { select: { name: true } },
            },
        });

        const markingMode = normalizeMarkingMode(exam.markingMode);
        const studentSheetsRaw =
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
                : await (db as any).omrStudentSheet.findMany({
                      where: { examId: exam.id, schoolId },
                      orderBy: [{ studentName: "asc" }],
                  });

        const assignedExamIdsSet = new Set<string>(
            Array.isArray(examinerProfile?.assignedExamIds)
                ? examinerProfile.assignedExamIds
                : []
        );
        const isAssignedToMe = Boolean(
            examinerProfile &&
                (exam.examinerId === examinerProfile.id || assignedExamIdsSet.has(exam.id))
        );
        const assignmentScope: "ASSIGNED_TO_YOU" | "OPEN_CAMPUS" | "ASSIGNED_TO_OTHER" =
            isAssignedToMe
                ? "ASSIGNED_TO_YOU"
                : !exam.examinerId
                  ? "OPEN_CAMPUS"
                  : "ASSIGNED_TO_OTHER";

        const answerKeyConfiguredCount = countConfiguredAnswerKeyQuestions(
            exam.answerKey,
            exam.totalQuestions
        );
        const periodLabels = resolveExamPeriodLabels(exam);
        const resolvedSubdomain = school?.group?.subdomain || school?.subdomain || "";
        const schoolName = school?.campusName
            ? `${school.group?.name || school.name} — ${school.campusName}`
            : school?.name || "GenAlpha OMR Institution";

        return {
            success: true,
            examiner: {
                id: examinerProfile?.id || null,
                userId,
                role,
                name: examinerProfile?.user?.name || userName,
                email: examinerProfile?.user?.email || "",
                examinerCode:
                    examinerProfile?.examinerCode ||
                    (role === "ADMIN" ? "CAMPUS-ADMIN" : "EXAMINER"),
            },
            exam: {
                id: exam.id,
                examCode: exam.examCode,
                title: exam.title,
                status: exam.status,
                markingMode,
                scoringType: exam.scoringType,
                totalQuestions: exam.totalQuestions,
                optionsCount: exam.optionsCount,
                totalMarks: exam.totalMarks,
                passingScore: exam.passingScore,
                durationMinutes: exam.durationMinutes || 60,
                sessionName: periodLabels.sessionName || "Active Session",
                termName: periodLabels.termName || "First Term",
                examDate: exam.examDate ? exam.examDate.toISOString() : null,
                subject: exam.subject,
                class: exam.class,
                classArm: exam.classArm,
                assignedExaminer: exam.examiner
                    ? {
                          id: exam.examiner.id,
                          examinerCode: exam.examiner.examinerCode,
                          name: `${exam.examiner.firstName} ${exam.examiner.lastName}`.trim(),
                      }
                    : null,
                assignmentScope,
                isAssignedToMe,
                answerKeyConfiguredCount,
                keyReady: answerKeyConfiguredCount >= exam.totalQuestions,
                packages: (exam.packages || []).map((p: any) => ({
                    id: p.id,
                    version: p.version,
                    packageHash: p.packageHash,
                    signature: p.signature,
                    manifestJson: p.manifestJson,
                    createdAt: p.createdAt.toISOString(),
                })),
                resultItems: (exam.resultItems || []).map((ri: any) => ({
                    id: ri.id,
                    studentId: ri.studentId,
                    studentIdentifier: ri.studentIdentifier,
                    rawScore: ri.rawScore,
                    totalMarks: ri.totalMarks,
                    percentage: ri.percentage,
                    correctCount: ri.correctCount,
                    wrongCount: ri.wrongCount,
                    blankCount: ri.blankCount,
                    invalidCount: ri.invalidCount,
                    status: ri.status || "REVIEWED",
                    rejectionReason: ri.rejectionReason || null,
                    flaggedForReview: Boolean(ri.flaggedForReview),
                    confidence: ri.confidence,
                    scanMetadata: ri.scanMetadata || {},
                    student: ri.student,
                    batchId: ri.resultPackage?.batchId || null,
                    deviceId: ri.resultPackage?.deviceId || "TAURI-OMR-APP",
                    uploadedByMe: ri.resultPackage?.examinerId === userId,
                    syncedAt: ri.updatedAt.toISOString(),
                })),
            },
            students,
            studentSheets: studentSheetsRaw.map((sh: any) => ({
                id: sh.id,
                studentId: sh.studentId,
                studentIdentifier: sh.studentIdentifier,
                studentName: sh.studentName,
                barcode: sh.barcode,
                status: sh.status,
                gradedAt: sh.gradedAt ? sh.gradedAt.toISOString() : null,
            })),
            syncBatches: resultPackages.map((rp: any) => ({
                id: rp.id,
                batchId: rp.batchId || rp.id,
                deviceId: rp.deviceId || "Mobile Scanner",
                status: rp.status || "completed",
                totalSheets: rp.totalSheets || 0,
                processedSheets: rp.processedSheets || rp._count?.items || 0,
                flaggedSheets: rp.flaggedSheets || 0,
                itemsCount: rp._count?.items || 0,
                conflictsCount: rp._count?.conflicts || 0,
                payloadHash: rp.payloadHash || "",
                uploadedByMe: rp.examinerId === userId,
                uploaderName: rp.examiner?.name || rp.examiner?.email || "Campus Device",
                syncedAt: rp.syncedAt.toISOString(),
            })),
            conflicts: conflicts.map((c: any) => ({
                id: c.id,
                studentIdentifier: c.studentIdentifier,
                conflictType: c.conflictType,
                status: c.status,
                resolution: c.resolution || null,
                existingScore: c.existingPayload?.rawScore ?? null,
                existingPct: c.existingPayload?.percentage ?? null,
                incomingScore: c.incomingPayload?.rawScore ?? null,
                incomingPct: c.incomingPayload?.percentage ?? null,
                createdAt: c.createdAt.toISOString(),
                resolvedAt: c.resolvedAt ? c.resolvedAt.toISOString() : null,
            })),
            schoolName,
            subdomain: resolvedSubdomain,
            schoolInfo: {
                name: schoolName,
                address: school?.address || "",
                email: school?.email || "",
                phone: school?.phone || "",
                slogan: school?.slogan || "",
                logoUrl: school?.logoUrl || school?.group?.logoUrl || "",
                themePrimary: school?.themePrimary || school?.group?.themePrimary || "#141f52",
                themeSecondary:
                    school?.themeSecondary || school?.group?.themeSecondary || "#FFD700",
            },
            releaseInfo: getOmrAppReleaseInfo(),
        };
    } catch (error: any) {
        return {
            success: false,
            error: formatServerError(error, "Failed to load OMR exam details."),
        };
    }
}


