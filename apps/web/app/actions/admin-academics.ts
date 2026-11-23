"use server";

import { prisma as db } from "@/lib/db";
import { formatServerError } from "@/lib/error-utils";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";

async function authenticateAdmin() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) throw new Error("Unauthorized");
    const user = session.user as any;
    if (user.role !== "ADMIN" && user.role !== "SUPERADMIN") throw new Error("Forbidden");
    if (!user.schoolId) throw new Error("No school bound");
    return { schoolId: user.schoolId };
}

// --- SESSIONS ---

export async function createSession(name: string, startDate: Date, endDate: Date, isActive = false) {
    try {
        const { schoolId } = await authenticateAdmin();
        if (isActive) {
            // Enforce: only ONE session active at a time
            await (db as any).academicSession.updateMany({ 
                where: { schoolId }, 
                data: { isActive: false } 
            });
        }
        const newSession = await (db as any).academicSession.create({ data: { name, startDate, endDate, isActive, schoolId } });
        revalidatePath("/admin/academics");
        return { success: true, id: newSession.id };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function toggleSessionStatus(id: string, isActive: boolean) {
    try {
        const { schoolId } = await authenticateAdmin();
        if (isActive) {
            // Strictly enforce ONE active session
            await (db as any).academicSession.updateMany({ 
                where: { schoolId }, 
                data: { isActive: false } 
            });
        }
        await (db as any).academicSession.update({ where: { id }, data: { isActive } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function deleteSession(id: string) {
    try {
        await authenticateAdmin();
        await (db as any).academicSession.delete({ where: { id } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: "Cannot delete session with existing data (terms or scores)." };
    }
}

export async function updateSession(id: string, name: string, startDate: Date, endDate: Date) {
    try {
        const { schoolId } = await authenticateAdmin();
        await (db as any).academicSession.update({
            where: { id, schoolId },
            data: { name, startDate, endDate }
        });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

// --- TERMS ---

/**
 * Creates one or two terms (mid-term and/or main term) for a session.
 * subTypes: "MID" | "MAIN" | "BOTH"
 */
export async function createTerm(
    termLabel: string,
    sessionId: string,
    startDate: Date,
    endDate: Date,
    subType: "MID" | "MAIN" | "BOTH" = "MAIN"
) {
    try {
        const { schoolId } = await authenticateAdmin();

        if (subType === "BOTH") {
            await (db as any).academicTerm.createMany({
                data: [
                    { name: `${termLabel} - Mid-Term`, sessionId, startDate, endDate, schoolId },
                    { name: termLabel, sessionId, startDate, endDate, schoolId },
                ],
            });
        } else {
            const termName = subType === "MID" ? `${termLabel} - Mid-Term` : termLabel;
            await (db as any).academicTerm.create({
                data: { name: termName, sessionId, startDate, endDate, schoolId },
            });
        }

        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function toggleTermStatus(id: string, isActive: boolean) {
    try {
        await authenticateAdmin();
        if (isActive) {
            // Enforce: only ONE active term/sub-term per session at a time
            const term = await (db as any).academicTerm.findUnique({ where: { id } });
            if (term) {
                await (db as any).academicTerm.updateMany({ 
                    where: { sessionId: term.sessionId }, 
                    data: { isActive: false } 
                });
            }
        }
        await (db as any).academicTerm.update({ where: { id }, data: { isActive } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function deleteTerm(id: string) {
    try {
        await authenticateAdmin();
        await (db as any).academicTerm.delete({ where: { id } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: "Cannot delete term: it may have associated scores." };
    }
}

// --- CLASSES ---

export async function createClass(name: string, arms: string[] = []) {
    try {
        const { schoolId } = await authenticateAdmin();

        // Enforce: no two classes can share the same name within a school
        const existing = await db.class.findFirst({
            where: { schoolId, name: { equals: name.trim(), mode: "insensitive" } }
        });
        if (existing) return { error: `A class named "${name.trim()}" already exists in this school.` };

        const newClass = await db.class.create({ data: { name: name.trim(), schoolId } });
        
        if (arms && arms.length > 0) {
            await (db as any).classArm.createMany({
                data: arms.map((armName) => ({
                    name: armName,
                    classId: newClass.id
                }))
            });
        }
        
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function updateClass(id: string, name: string) {
    try {
        const { schoolId } = await authenticateAdmin();

        // Ensure no OTHER class already has this name
        const conflict = await db.class.findFirst({
            where: { schoolId, name: { equals: name.trim(), mode: "insensitive" }, NOT: { id } }
        });
        if (conflict) return { error: `A class named "${name.trim()}" already exists in this school.` };

        await db.class.update({ where: { id, schoolId }, data: { name: name.trim() } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function toggleClassStatus(id: string, status: string) {
    try {
        const { schoolId } = await authenticateAdmin();
        await db.class.update({ where: { id, schoolId }, data: { status } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function deleteClass(id: string) {
    try {
        const { schoolId } = await authenticateAdmin();
        await db.class.delete({ where: { id, schoolId } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: "Cannot delete class with existing data." };
    }
}

// --- CLASS ARMS (NEW) ---

export async function createClassArm(name: string, classId: string) {
    try {
        await authenticateAdmin();
        await (db as any).classArm.create({ data: { name, classId } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function deleteClassArm(id: string) {
    try {
        await authenticateAdmin();
        await (db as any).classArm.delete({ where: { id } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: "Cannot delete arm with existing students." };
    }
}

export async function updateClassArm(id: string, name: string) {
    try {
        await authenticateAdmin();
        await (db as any).classArm.update({ where: { id }, data: { name } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

// --- SUBJECTS ---

export async function createSubject(name: string, classId: string) {
    try {
        const { schoolId } = await authenticateAdmin();

        // Enforce: no duplicate subject name within the target class
        const existing = await (db as any).subject.findFirst({
            where: { name: { equals: name.trim(), mode: "insensitive" }, classId }
        });
        if (existing) return { error: `A subject named "${name.trim()}" already exists in this class.` };

        await (db as any).subject.create({ data: { name: name.trim(), classId } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function createSubjects(subjects: { name: string, classId: string, classArmId: string | null }[]) {
    try {
        const { schoolId } = await authenticateAdmin();
        if (subjects.length === 0) return { success: true };

        // Check all incoming names against existing subjects in this school (case-insensitive)
        const conflicts = await (db as any).subject.findMany({
            where: { class: { schoolId }, name: { in: subjects.map(s => s.name.trim()), mode: "insensitive" } },
            select: { name: true, classId: true, classArmId: true }
        });
        
        const conflictNames: string[] = [];
        for (const inc of subjects) {
            const incNameStr = inc.name.trim().toLowerCase();
            const hasConflict = conflicts.some((c: any) => 
                c.name.toLowerCase() === incNameStr && 
                c.classId === inc.classId && 
                c.classArmId === inc.classArmId
            );
            if (hasConflict) conflictNames.push(inc.name.trim());
        }

        if (conflictNames.length > 0) {
            const names = Array.from(new Set(conflictNames)).join(", ");
            return { error: `The following subject(s) already exist in the target classes: ${names}` };
        }

        // Also prevent duplicates within the incoming batch itself
        const batchSet = new Set(subjects.map(s => `${s.name.trim().toLowerCase()}-${s.classId}-${s.classArmId || 'all'}`));
        if (batchSet.size !== subjects.length) {
            return { error: "Duplicate subject assignments detected in the batch for the same class." };
        }

        await (db as any).subject.createMany({ data: subjects.map(s => ({ ...s, name: s.name.trim() })) });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function updateSubject(id: string, data: { name: string, classId?: string, classArmId?: string | null }) {
    try {
        const { schoolId } = await authenticateAdmin();

        // Ensure no OTHER subject already has this name in THIS class
        const currentParams = await db.subject.findUnique({ where: { id }, select: { classId: true, classArmId: true } });
        const targetClassId = data.classId || currentParams?.classId;
        const targetArmId = data.classArmId !== undefined ? data.classArmId : currentParams?.classArmId;

        const conflict = await (db as any).subject.findFirst({
            where: { 
                name: { equals: data.name.trim(), mode: "insensitive" }, 
                classId: targetClassId,
                classArmId: targetArmId,
                NOT: { id } 
            }
        });
        if (conflict) return { error: `A subject named "${data.name.trim()}" already exists in the target class.` };

        const updateData: any = { name: data.name.trim() };
        if (data.classId) updateData.classId = data.classId;
        if (data.classArmId !== undefined) updateData.classArmId = data.classArmId;

        await db.subject.update({ where: { id }, data: updateData });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function toggleSubjectStatus(id: string, status: string) {
    try {
        await authenticateAdmin();
        await db.subject.update({ where: { id }, data: { status } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function deleteSubject(id: string) {
    try {
        await authenticateAdmin();
        await db.subject.delete({ where: { id } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: "Cannot delete subject that has score data attached." };
    }
}

export async function deleteSubjectGroup(name: string) {
    try {
        await authenticateAdmin();
        await db.subject.deleteMany({ where: { name } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function toggleSubjectGroupStatus(name: string, status: string) {
    try {
        await authenticateAdmin();
        await db.subject.updateMany({ where: { name }, data: { status } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function syncSubjectGroup(oldName: string, newName: string, subjects: { classId: string, classArmId: string | null }[]) {
    try {
        await authenticateAdmin();
        
        await db.$transaction(async (tx) => {
            await tx.subject.deleteMany({ where: { name: oldName } });
            
            if (subjects.length > 0) {
                const payload = subjects.map(s => ({
                    name: newName,
                    classId: s.classId,
                    classArmId: s.classArmId
                }));
                await (tx as any).subject.createMany({ data: payload });
            }
        });
        
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

// --- MOCK EXAMS ---

const MOCK_NAMES = ["Mock 1", "Mock 2", "Mock 3", "Mock 4"];

export async function createMock(termId: string, sessionId: string) {
    try {
        const { schoolId } = await authenticateAdmin();

        // Count existing mocks for this term
        const existingMocks = await (db as any).mockExam.findMany({
            where: { termId, schoolId },
            orderBy: { name: "asc" }
        });

        if (existingMocks.length >= 4) {
            return { error: "Maximum of 4 Mocks per term has been reached." };
        }

        // Pick the next available name
        const usedNames = existingMocks.map((m: any) => m.name);
        const nextName = MOCK_NAMES.find(n => !usedNames.includes(n));
        if (!nextName) return { error: "No available mock names." };

        const mock = await (db as any).mockExam.create({
            data: { name: nextName, termId, sessionId, schoolId, isActive: false }
        });

        revalidatePath("/admin/academics");
        return { success: true, mock };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function toggleMockStatus(id: string, isActive: boolean) {
    try {
        await authenticateAdmin();
        // Mocks are independent --- multiple can be active at once
        await (db as any).mockExam.update({ where: { id }, data: { isActive } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function deleteMock(id: string) {
    try {
        await authenticateAdmin();
        await (db as any).mockExam.delete({ where: { id } });
        revalidatePath("/admin/academics");
        return { success: true };
    } catch (e: any) {
        return { error: "Cannot delete mock with existing score data." };
    }
}

export async function updateMockGradingSystem(id: string, gradingSystemId: string | null) {
    try {
        await authenticateAdmin();
        await (db as any).mockExam.update({
            where: { id },
            data: { gradingSystemId: gradingSystemId || null }
        });
        revalidatePath("/admin/academics");
        revalidatePath("/admin/reports");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

export async function updateReportSettingToggle(field: 'showRanking' | 'autoPublish' | 'principalComments', value: boolean) {
    try {
        const { schoolId } = await authenticateAdmin();
        await (db as any).reportSettings.upsert({
            where: { schoolId },
            update: { [field]: value },
            create: { schoolId, [field]: value }
        });
        revalidatePath("/admin/reports");
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e) };
    }
}

// --- REPORT SETTINGS INFO OVERRIDES ---

export async function updateReportSheetInfo(formData: FormData) {
    try {
        const { schoolId } = await authenticateAdmin();

        const reportSchoolName = formData.get("reportSchoolName") as string || null;
        const address = formData.get("address") as string || null;
        const telephone = formData.get("telephone") as string || null;
        const email = formData.get("email") as string || null;
        const slogan = formData.get("slogan") as string || null;
        const nextTermDate = formData.get("nextTermDate") as string || null;

        await (db as any).reportSettings.upsert({
            where: { schoolId },
            create: {
                schoolId,
                reportSchoolName,
                address,
                telephone,
                email,
                slogan,
                nextTermDate
            },
            update: {
                reportSchoolName,
                address,
                telephone,
                email,
                slogan,
                nextTermDate
            }
        });

        revalidatePath("/admin/reports");
        return { success: true };
    } catch (e: any) {
        console.error("Failed to update report sheet info:", e);
        return { error: formatServerError(e, "Failed to save settings.") };
    }
}

