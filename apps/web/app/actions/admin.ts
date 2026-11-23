"use server";

import { prisma as db } from "@/lib/db";
import { formatServerError } from "@/lib/error-utils";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { mkdir, writeFile } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { sendAdminWelcomeEmail } from "@/lib/email";
import {
    encryptPassword,
    hashUserPassword,
    generateSecureTempPassword,
} from "@/lib/password-vault";

/**
 * Validates the current user is an Admin/SuperAdmin and returns their associated schoolId.
 * Throws errors if unauthorized.
 */
async function authenticateAdmin() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) throw new Error("Unauthorized");
    
    const user = session.user as any;
    
    if (user.role !== "ADMIN" && user.role !== "SUPERADMIN") {
        throw new Error("Forbidden: Requires Admin privileges");
    }

    if (!user.schoolId) {
        throw new Error("Misconfiguration: No associated school found for this admin");
    }

    return { schoolId: user.schoolId };
}

/**
 * Enrolls a new student to the platform
 */
export async function addStudent(formData: FormData) {
    try {
        const { schoolId } = await authenticateAdmin();

        // Candidate biodata: fullName, sex, class, class-arm, enrollmentDate
        const fullName = ((formData.get("fullName") as string) || "").trim().replace(/\s+/g, " ");
        const rawSex = ((formData.get("sex") as string) || (formData.get("gender") as string) || "").trim();
        const classId = ((formData.get("classId") as string) || "").trim();
        const rawClassArmId = ((formData.get("classArmId") as string) || "").trim();
        const classArmId = !rawClassArmId || rawClassArmId === "NONE" ? null : rawClassArmId;
        let admissionNumber = ((formData.get("admissionNumber") as string) || "").trim();
        const enrollmentDate = ((formData.get("enrollmentDate") as string) || "").trim();

        const sex = /^(m|male|boy)$/i.test(rawSex)
            ? "Male"
            : /^(f|female|girl)$/i.test(rawSex)
              ? "Female"
              : rawSex;

        if (!fullName || !sex || !classId) {
            return { error: "Full name, sex, and class are required." };
        }

        // Ensure the class belongs to this school
        const targetClass = await db.class.findFirst({
            where: { id: classId, schoolId },
        });

        if (!targetClass) {
            return { error: "Invalid class selection or unauthorized" };
        }

        // Logic for Sequential Candidate/Exam ID if not manually overridden or empty
        if (!admissionNumber) {
            const yearStr = new Date().getFullYear().toString().substring(2);
            const prefix = `STD/${yearStr}/`;

            const lastStudent = await db.studentProfile.findFirst({
                where: {
                    schoolId,
                    admissionNumber: { startsWith: prefix },
                },
                orderBy: { admissionNumber: "desc" },
            });

            let nextNum = 1;
            if (lastStudent) {
                const parts = lastStudent.admissionNumber.split("/");
                const lastNumStr = parts[parts.length - 1] || "0";
                const lastNum = parseInt(lastNumStr, 10);
                if (!isNaN(lastNum)) nextNum = lastNum + 1;
            }
            admissionNumber = `${prefix}${nextNum.toString().padStart(4, "0")}`;
        }

        // Validate admissionNumber is unique within tenant scope
        const existingProfile = await db.studentProfile.findFirst({
            where: { admissionNumber, schoolId },
        });
        if (existingProfile) {
            return { error: `The Candidate ID (${admissionNumber}) is already registered. Please use a unique ID.` };
        }

        const profile = await db.studentProfile.create({
            data: {
                schoolId,
                admissionNumber,
                status: "ACTIVE",
                classId,
                classArmId,
                fullName,
                sex,
                enrollmentDate: enrollmentDate ? new Date(enrollmentDate) : new Date(),
            },
        });

        revalidatePath("/admin/students");
        revalidatePath("/admin");
        return { success: true, studentId: profile.id, admissionNumber };
    } catch (e: any) {
        console.error("Failed to add student:", e);
        return { error: formatServerError(e, "An unexpected error occurred processing candidate registration") };
    }
}

/**
 * Updates a student profile (OMR candidate biodata only)
 */
export async function updateStudent(studentProfileId: string, formData: FormData) {
    try {
        const { schoolId } = await authenticateAdmin();

        const fullName = ((formData.get("fullName") as string) || "").trim().replace(/\s+/g, " ");
        const rawSex = ((formData.get("sex") as string) || (formData.get("gender") as string) || "").trim();
        const classId = ((formData.get("classId") as string) || "").trim();
        const rawClassArmId = ((formData.get("classArmId") as string) || "").trim();
        const classArmId = !rawClassArmId || rawClassArmId === "NONE" ? null : rawClassArmId;
        const enrollmentDate = ((formData.get("enrollmentDate") as string) || "").trim();
        const status = ((formData.get("status") as string) || "ACTIVE").trim();
        const allowedStatuses = new Set(["ACTIVE", "INACTIVE", "EXPELLED"]);
        if (!allowedStatuses.has(status)) {
            return { error: "Invalid enrollment status selected." };
        }

        const sex = /^(m|male|boy)$/i.test(rawSex)
            ? "Male"
            : /^(f|female|girl)$/i.test(rawSex)
              ? "Female"
              : rawSex;

        if (!fullName || !sex || !classId) {
            return { error: "Full name, sex, and class are required." };
        }

        const student = await db.studentProfile.findFirst({
            where: { id: studentProfileId, schoolId },
        });

        if (!student) return { error: "Candidate not found or unauthorized" };

        const targetClass = await db.class.findFirst({
            where: { id: classId, schoolId },
        });
        if (!targetClass) {
            return { error: "Invalid class selection or unauthorized" };
        }

        // Update Profile - admissionNumber stays immutable
        await db.studentProfile.update({
            where: { id: studentProfileId },
            data: {
                fullName,
                sex,
                status,
                enrollmentDate: enrollmentDate ? new Date(enrollmentDate) : student.enrollmentDate,
                classId,
                classArmId,
            },
        });

        revalidatePath("/admin/students");
        revalidatePath(`/admin/students/profile/${studentProfileId}`);
        return { success: true };
    } catch (e: any) {
        return { error: formatServerError(e, "Failed to update candidate profile") };
    }
}

/**
 * Bulk enrolls students from a data array (usually from CSV/Excel)
 */
export async function bulkEnrollStudents(studentsData: any[]) {
    try {
        const { schoolId } = await authenticateAdmin();

        // 1. Fetch Class/Arm data for mapping
        const [classes, arms] = await Promise.all([
            db.class.findMany({ where: { schoolId } }),
            db.classArm.findMany({ where: { class: { schoolId } } }),
        ]);

        // 2. Prepare Sequential ID Seed
        const yearStr = new Date().getFullYear().toString().substring(2);
        const prefix = `STD/${yearStr}/`;
        const lastStudent = await db.studentProfile.findFirst({
            where: { schoolId, admissionNumber: { startsWith: prefix } },
            orderBy: { admissionNumber: "desc" },
        });

        let currentNextNum = 1;
        if (lastStudent) {
            const parts = lastStudent.admissionNumber.split("/");
            const lastNumStr = parts[parts.length - 1] || "0";
            const lastNum = parseInt(lastNumStr, 10);
            if (!isNaN(lastNum)) currentNextNum = lastNum + 1;
        }

        const results = {
            countSucceeded: 0,
            countFailed: 0,
            errors: [] as { row: number; name: string; error: string }[],
        };

        // 3. Process Batch sequentially so generated Candidate IDs increment deterministically
        for (let i = 0; i < studentsData.length; i++) {
            const row = studentsData[i];
            const rowNum = i + 1;
            const fullName = String(
                row.fullName ||
                    [row.firstName, row.middleName, row.lastName].filter(Boolean).join(" ") ||
                    "",
            )
                .trim()
                .replace(/\s+/g, " ");
            const displayName = fullName || `Row ${rowNum}`;

            try {
                const rawSex = String(row.sex ?? row.gender ?? "").trim();
                if (!fullName || !rawSex || !row.class) {
                    throw new Error("Missing required fields (Full Name, Class, Sex)");
                }

                // Flexible Class matching (case-insensitive & dot/space tolerant)
                const cleanClassInput = String(row.class || "").trim().toLowerCase();
                const stripSeparators = (s: string) => s.replace(/[\.\s_-]/g, "");
                const targetClass = classes.find((c) => {
                    const cName = c.name.toLowerCase();
                    return cName === cleanClassInput || stripSeparators(cName) === stripSeparators(cleanClassInput);
                });
                if (!targetClass) throw new Error(`Class "${row.class}" not found in system.`);

                // Mapping Arm Name to ID (optional)
                let targetArmId: string | null = null;
                if (row.classArm) {
                    const cleanArmInput = String(row.classArm || "").trim().toLowerCase();
                    const targetArm = arms.find(
                        (a) =>
                            a.classId === targetClass.id &&
                            (a.name.toLowerCase() === cleanArmInput ||
                                stripSeparators(a.name.toLowerCase()) === stripSeparators(cleanArmInput)),
                    );
                    if (targetArm) targetArmId = targetArm.id;
                }

                // Normalize sex (M/F/Male/Female)
                let sexNormalized = rawSex;
                if (/^(m|male|boy)$/i.test(sexNormalized)) sexNormalized = "Male";
                else if (/^(f|female|girl)$/i.test(sexNormalized)) sexNormalized = "Female";

                let parsedEnrollDate = new Date();
                if (row.enrollmentDate) {
                    const d = new Date(row.enrollmentDate);
                    if (!isNaN(d.getTime())) parsedEnrollDate = d;
                }

                const admissionNumber = `${prefix}${currentNextNum.toString().padStart(4, "0")}`;

                await db.studentProfile.create({
                    data: {
                        schoolId,
                        admissionNumber,
                        status: "ACTIVE",
                        classId: targetClass.id,
                        classArmId: targetArmId,
                        fullName,
                        sex: sexNormalized,
                        enrollmentDate: parsedEnrollDate,
                    },
                });

                results.countSucceeded++;
                currentNextNum++;
            } catch (err: any) {
                results.countFailed++;
                results.errors.push({ row: rowNum, name: displayName, error: err.message });
            }
        }

        revalidatePath("/admin/students");
        revalidatePath("/admin");
        return { success: true, ...results };
    } catch (e: any) {
        return { error: formatServerError(e, "Bulk enrollment failed") };
    }
}

/**
 * Bulk removes students matching class/arm filter.
 * Requires at least a classId to be specified for safety.
 */
export async function bulkRemoveStudents(classId: string, classArmId?: string | null) {
    try {
        const { schoolId } = await authenticateAdmin();

        if (!classId) {
            return { error: "A class filter is required for bulk removal." };
        }

        const where: any = { schoolId, classId };
        if (classArmId) {
            where.classArmId = classArmId;
        }

        const deleted = await db.studentProfile.deleteMany({ where });

        revalidatePath("/admin/students");
        revalidatePath("/admin");
        return { success: true, count: deleted.count };
    } catch (e: any) {
        return { error: formatServerError(e, "Bulk removal failed") };
    }
}

function generateTempPassword() {
    return generateSecureTempPassword(10);
}


/**
 * Removes a student profile and their associated user account
 */
export async function deleteStudent(studentProfileId: string) {
    try {
        const { schoolId } = await authenticateAdmin();

        // Verify the student belongs to this school
        const profile = await db.studentProfile.findFirst({
            where: { id: studentProfileId, schoolId },
            select: { id: true }
        });

        if (!profile) {
            return { error: "Candidate not found or access denied" };
        }

        await db.studentProfile.delete({ where: { id: profile.id } });

        revalidatePath("/admin/students");
        revalidatePath("/admin");
        return { success: true };
    } catch (e: any) {
        console.error("Failed to delete student:", e);
        return { error: "Failed to remove candidate. They may have existing exam or score records." };
    }
}

/**
 * Updates the school's institutional name
 */
export async function updateSchoolName(formData: FormData) {
    try {
        const { schoolId } = await authenticateAdmin();

        // Multi-campus protection: settings belong to School Director
        const currentSchool = await db.school.findUnique({
            where: { id: schoolId },
            select: { groupId: true }
        });
        if (currentSchool?.groupId) {
            return { error: "Institutional branding and platform settings are managed centrally by the School Director." };
        }

        const name = formData.get("schoolName") as string;
        const themePrimary = formData.get("themePrimary") as string || null;
        const themeSecondary = formData.get("themeSecondary") as string || null;

        if (!name || name.trim().length < 3) {
            return { error: "School name must be at least 3 characters." };
        }

        await db.school.update({
            where: { id: schoolId },
            data: { 
                name: name.trim(),
                themePrimary,
                themeSecondary
            }
        });

        revalidatePath("/admin/settings");
        revalidatePath("/admin/exams");
        revalidatePath("/admin");
        return { success: true };
    } catch (e: any) {
        console.error("Failed to update school:", e);
        return { error: formatServerError(e, "Failed to update school profile.") };
    }
}

/**
 * Uploads a school-specific logo (handles both local dev & Vercel Blob)
 */
export async function uploadSchoolLogo(file: File) {
    try {
        const { schoolId } = await authenticateAdmin();

        // Multi-campus protection: logo belongs to School Director
        const currentSchool = await db.school.findUnique({
            where: { id: schoolId },
            select: { groupId: true }
        });
        if (currentSchool?.groupId) {
            return { error: "Institutional branding and logo are managed centrally by the School Director." };
        }
        
        if (!file.type.startsWith("image/")) {
            return { error: "Logo must be an image file" };
        }
        
        if (file.size > 2 * 1024 * 1024) {
            return { error: "Logo size cannot exceed 2MB" };
        }
        
        let logoUrl = "";

        if (process.env.NODE_ENV === "development" && !process.env.USE_SUPABASE_IN_DEV) {
            const buffer = Buffer.from(await file.arrayBuffer());
            const fileName = `${schoolId}-logo-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, '')}`;
            
            const baseDir = existsSync(path.join(process.cwd(), "public")) 
                ? process.cwd() 
                : path.join(process.cwd(), "apps", "web");
                
            const publicDir = path.join(baseDir, "public", "uploads", "logos");
            await mkdir(publicDir, { recursive: true });
            
            const filePath = path.join(publicDir, fileName);
            await writeFile(filePath, buffer);
            
            logoUrl = `/uploads/logos/${fileName}`;
        } else {
            const { supabase } = await import("@/lib/supabase");
            const fileExt = file.name.split('.').pop() || 'png';
            const cleanId = schoolId.replace(/[^a-zA-Z0-9]/g, '');
            const fileName = `${cleanId}-${Date.now()}.${fileExt}`;
            
            const fileBuffer = await file.arrayBuffer();
            const { data, error } = await supabase.storage
                .from('institutional-assets')
                .upload(fileName, fileBuffer, {
                    contentType: file.type,
                    cacheControl: '3600',
                    upsert: true
                });

            if (error) throw new Error(`Supabase upload failed: ${error.message}`);
            
            // Get public URL
            const { data: { publicUrl } } = supabase.storage
                .from('institutional-assets')
                .getPublicUrl(fileName);
                
            logoUrl = publicUrl;
        }
        
        await db.school.update({
            where: { id: schoolId },
            data: { logoUrl }
        });
        
        revalidatePath("/"); // aggressive revalidation across layouts
        revalidatePath("/admin/exams");
        return { success: true, url: logoUrl };
    } catch (e: any) {
        return { error: formatServerError(e, "Failed to upload logo") };
    }
}

/**
 * Creates a new Administrator with a specified role title.
 */
export async function createAdmin(formData: FormData) {
    try {
        const { schoolId } = await authenticateAdmin();

        const name = (formData.get("name") as string || "").trim();
        const email = (formData.get("email") as string || "").trim().toLowerCase();
        const roleTitle = (formData.get("roleTitle") as string || "").trim();

        if (!name || !email || !roleTitle) {
            return { error: "Name, Email, and Role Title are required." };
        }

        const existingUser = await db.user.findFirst({
            where: { email: { equals: email, mode: "insensitive" } },
            select: { id: true, schoolId: true },
        });
        if (existingUser) {
            return {
                error:
                    existingUser.schoolId === schoolId
                        ? "This email address is already registered to another user in your school."
                        : "This email address is already in use by another account on the platform. Please use a different email.",
            };
        }

        // Fetch onboarder info for email context
        const session = await getServerSession(authOptions);
        const onboarderUser = session?.user as any;
        const onboarderName = onboarderUser?.name || "An Administrator";
        
        let onboarderRole = "Administrator";
        if (onboarderUser?.id) {
            const profile = await db.adminProfile.findUnique({
                where: { userId: onboarderUser.id },
                select: { roleTitle: true }
            });
            if (profile?.roleTitle) {
                onboarderRole = profile.roleTitle;
            }
        }

        const school = await db.school.findUnique({
            where: { id: schoolId },
            select: { name: true, subdomain: true, groupId: true }
        });

        if (!school) {
            return { error: "Associated school not found." };
        }

        const isMultiCampus = Boolean(school.groupId);
        const tempPassword = generateTempPassword();
        const hashedPassword = await hashUserPassword(tempPassword);
        const encryptedPassword = encryptPassword(tempPassword);

        await db.$transaction(async (tx: any) => {
            const newUser = await tx.user.create({
                data: {
                    name,
                    email,
                    hashedPassword,
                    encryptedPassword,
                    role: "ADMIN",
                    schoolId,
                    mustChangePassword: true
                }
            });

            await tx.adminProfile.create({
                data: {
                    userId: newUser.id,
                    schoolId,
                    roleTitle,
                    isApproved: !isMultiCampus, // Multi-campus requires School Director approval
                }
            });
        });

        // Fire admin welcome email
        await sendAdminWelcomeEmail({
            adminName: name,
            adminEmail: email,
            schoolName: school.name,
            subdomain: school.subdomain,
            onboarderName,
            onboarderRole,
            tempPassword
        });

        revalidatePath("/admin/administrators");
        
        return { 
            success: true, 
            tempPassword 
        };

    } catch (e: any) {
        console.error("Failed to create admin:", e);
        return { error: formatServerError(e, "An unexpected error occurred.") };
    }
}

/**
 * On-demand export query for students directory
 * Lightweight select (no photos) prevents bloated page bundles
 */
export async function updateSchoolInfo(input: {
    address?: string;
    email?: string;
    phone?: string;
    slogan?: string;
}) {
    try {
        const { schoolId } = await authenticateAdmin();

        const address = input.address?.trim() || null;
        const email = input.email?.trim() || null;
        const phone = input.phone?.trim() || null;
        const slogan = input.slogan?.trim() || null;

        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return { error: "Please enter a valid school email address." };
        }

        const updated = await (db as any).school.update({
            where: { id: schoolId },
            data: {
                address,
                email,
                phone,
                slogan,
            },
            select: {
                id: true,
                name: true,
                address: true,
                email: true,
                phone: true,
                slogan: true,
                updatedAt: true,
            },
        });

        revalidatePath("/admin/school-info");
        revalidatePath("/admin/settings");
        revalidatePath("/admin/exams");
        revalidatePath("/admin");
        revalidatePath("/admin/exams");

        return { success: true, school: updated };
    } catch (e: any) {
        console.error("Failed to update school info:", e);
        return { error: formatServerError(e, "Failed to update school information.") };
    }
}

export async function getStudentsForExport(filters: {
    q?: string;
    classId?: string;
    classArmId?: string;
    status?: string;
} = {}) {
    try {
        const { schoolId } = await authenticateAdmin();
        const where: any = { schoolId };

        if (filters.q) {
            where.OR = [
                { fullName: { contains: filters.q, mode: "insensitive" } },
                { admissionNumber: { contains: filters.q, mode: "insensitive" } }
            ];
        }

        if (filters.classId && filters.classId !== "ALL") {
            where.classId = filters.classId;
        }

        if (filters.classArmId && filters.classArmId !== "ALL") {
            where.classArmId = filters.classArmId;
        }

        if (filters.status && filters.status !== "ALL") {
            where.status = filters.status;
        }

        const students = await db.studentProfile.findMany({
            where,
            select: {
                id: true,
                admissionNumber: true,
                fullName: true,
                sex: true,
                enrollmentDate: true,
                status: true,
                class: { select: { name: true } },
                classArm: { select: { name: true } }
            },
            orderBy: [
                { class: { name: "asc" } },
                { fullName: "asc" }
            ]
        });

        return { success: true, students };
    } catch (e: any) {
        console.error("Failed to fetch students for export:", e);
        return { error: formatServerError(e, "Failed to load student records for export.") };
    }
}
