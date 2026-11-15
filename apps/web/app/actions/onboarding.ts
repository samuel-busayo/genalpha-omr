"use server";

import { prisma as db } from "@/lib/db";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";

export interface OnboardingPayload {
    themePrimary?: string;
    themeSecondary?: string;
    sessionName: string;
    sessionStart: string;
    sessionEnd: string;
    termName: string;
    hasMidTerm: boolean;
    classes: {
        name: string;
        arms: string[];
    }[];
    subjects: {
        name: string;
        code?: string;
        applyToAllClasses?: boolean;
        classNames?: string[];
    }[];
}

export async function getOnboardingState() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return { success: false, error: "Unauthorized" };
    }
    const user = session.user as any;
    if (!user.schoolId) {
        return { success: false, error: "No school associated with this account" };
    }

    const school = await (db as any).school.findUnique({
        where: { id: user.schoolId },
        select: {
            id: true,
            name: true,
            campusName: true,
            groupId: true,
            themePrimary: true,
            themeSecondary: true,
            onboardingCompleted: true,
            onboardingStep: true,
            group: {
                select: {
                    name: true,
                    themePrimary: true,
                    themeSecondary: true,
                }
            }
        }
    });

    if (!school) {
        return { success: false, error: "School not found" };
    }

    return {
        success: true,
        school: {
            id: school.id,
            name: school.name,
            campusName: school.campusName,
            isMultiCampusChild: Boolean(school.groupId),
            themePrimary: school.themePrimary || school.group?.themePrimary || "#1e3a8a",
            themeSecondary: school.themeSecondary || school.group?.themeSecondary || "#0ea5e9",
            onboardingCompleted: Boolean(school.onboardingCompleted),
            onboardingStep: school.onboardingStep ?? 0,
        }
    };
}

export async function completeSchoolOnboarding(data: OnboardingPayload) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return { success: false, error: "Unauthorized" };
        }
        const user = session.user as any;
        if (user.role !== "ADMIN" && user.role !== "SUPERADMIN") {
            return { success: false, error: "Forbidden: Administrator privileges required" };
        }
        const schoolId = user.schoolId as string | undefined;
        if (!schoolId) {
            return { success: false, error: "No school linked to administrator session" };
        }

        const existingSchool = await (db as any).school.findUnique({
            where: { id: schoolId },
            select: { id: true, groupId: true, themePrimary: true, themeSecondary: true }
        });

        if (!existingSchool) {
            return { success: false, error: "School record not found" };
        }

        await (db as any).$transaction(async (tx: any) => {
            // 1. Update School branding & onboarding state
            const schoolUpdate: Record<string, any> = {
                onboardingCompleted: true,
                onboardingStep: 5,
            };
            if (!existingSchool.groupId) {
                if (data.themePrimary) schoolUpdate.themePrimary = data.themePrimary;
                if (data.themeSecondary) schoolUpdate.themeSecondary = data.themeSecondary;
            }
            await tx.school.update({
                where: { id: schoolId },
                data: schoolUpdate,
            });

            // 2. Create or update Active Academic Session & Term
            const sessionName = (data.sessionName || "2025/2026").trim();
            const termName = (data.termName || "First Term").trim();

            await tx.academicSession.updateMany({
                where: { schoolId },
                data: { isActive: false },
            });

            let academicSession = await tx.academicSession.findFirst({
                where: { schoolId, name: sessionName },
            });

            const startDate = data.sessionStart ? new Date(data.sessionStart) : new Date();
            const endDate = data.sessionEnd
                ? new Date(data.sessionEnd)
                : new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);

            if (!academicSession) {
                academicSession = await tx.academicSession.create({
                    data: {
                        name: sessionName,
                        startDate,
                        endDate,
                        isActive: true,
                        schoolId,
                    },
                });
            } else {
                academicSession = await tx.academicSession.update({
                    where: { id: academicSession.id },
                    data: { isActive: true, startDate, endDate },
                });
            }

            await tx.academicTerm.updateMany({
                where: { sessionId: academicSession.id },
                data: { isActive: false },
            });

            const existingTerm = await tx.academicTerm.findFirst({
                where: { sessionId: academicSession.id, name: termName },
            });

            if (!existingTerm) {
                await tx.academicTerm.create({
                    data: {
                        name: termName,
                        hasMidTerm: Boolean(data.hasMidTerm),
                        isActive: true,
                        sessionId: academicSession.id,
                        schoolId,
                        startDate,
                        endDate,
                    },
                });
            } else {
                await tx.academicTerm.update({
                    where: { id: existingTerm.id },
                    data: { isActive: true, hasMidTerm: Boolean(data.hasMidTerm), startDate, endDate },
                });
            }

            // 3. Create Classes & Class Arms
            const createdClassesMap = new Map<string, string>(); // className -> classId

            for (const clsInput of data.classes || []) {
                const className = (clsInput.name || "").trim();
                if (!className) continue;

                let clsRecord = await tx.class.findFirst({
                    where: { schoolId, name: className },
                });

                if (!clsRecord) {
                    clsRecord = await tx.class.create({
                        data: {
                            name: className,
                            schoolId,
                        },
                    });
                }
                createdClassesMap.set(className, clsRecord.id);

                const arms = Array.isArray(clsInput.arms)
                    ? clsInput.arms.map((a) => a.trim()).filter(Boolean)
                    : [];

                for (const armName of arms) {
                    const existingArm = await tx.classArm.findFirst({
                        where: { classId: clsRecord.id, name: armName },
                    });
                    if (!existingArm) {
                        await tx.classArm.create({
                            data: {
                                name: armName,
                                classId: clsRecord.id,
                            },
                        });
                    }
                }
            }

            // 4. Create Subjects across target classes
            const allClassIds = Array.from(createdClassesMap.values());
            for (const subjInput of data.subjects || []) {
                const subjName = (subjInput.name || "").trim();
                if (!subjName) continue;
                const subjCode = (subjInput.code || subjName.substring(0, 3).toUpperCase()).trim();

                const targetClassIds =
                    subjInput.applyToAllClasses !== false || !subjInput.classNames?.length
                        ? allClassIds
                        : subjInput.classNames
                              .map((cn) => createdClassesMap.get(cn))
                              .filter((id): id is string => Boolean(id));

                for (const classId of targetClassIds) {
                    const existingSubject = await tx.subject.findFirst({
                        where: { classId, name: subjName },
                    });
                    if (!existingSubject) {
                        await tx.subject.create({
                            data: {
                                name: subjName,
                                code: subjCode,
                                classId,
                            },
                        });
                    }
                }
            }
        });

        revalidatePath("/admin");
        revalidatePath("/admin/academics");
        revalidatePath("/", "layout");

        return { success: true };
    } catch (error: any) {
        console.error("Onboarding completion error:", error);
        return {
            success: false,
            error: error?.message || "Failed to save onboarding configuration",
        };
    }
}

