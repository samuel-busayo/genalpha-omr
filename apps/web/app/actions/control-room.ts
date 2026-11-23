"use server";

import { prisma } from "@/lib/db";
import { formatServerError } from "@/lib/error-utils";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import {
    sendSchoolSuspensionEmail,
    sendSchoolUnsuspendEmail,
    sendSchoolDeletionEmail,
    sendNewsletterEmail,
    sendDirectorWelcomeEmail
} from "@/lib/email";
import { encryptPassword, hashUserPassword } from "@/lib/password-vault";

async function checkSuperAdmin() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user || (session.user as any).role !== "SUPERADMIN") {
        throw new Error("Unauthorized");
    }
}

export async function suspendSchool(schoolId: string, reason: string) {
    try {
        await checkSuperAdmin();

        const school = await prisma.school.findUnique({
            where: { id: schoolId },
            include: { users: { where: { role: "ADMIN" } } }
        });

        if (!school) return { success: false, error: "School not found" };

        await prisma.school.update({
            where: { id: schoolId },
            data: {
                status: "SUSPENDED",
                suspensionReason: reason,
                suspensionCount: { increment: 1 }
            }
        });

        // Fire suspension email to all admins of this school
        for (const admin of school.users) {
            await sendSchoolSuspensionEmail({
                adminName: admin.name || "Administrator",
                adminEmail: admin.email,
                schoolName: school.name,
                reason,
            });
        }

        revalidatePath("/control-room/dashboard");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: formatServerError(error) };
    }
}

export async function unsuspendSchool(schoolId: string) {
    try {
        await checkSuperAdmin();

        const school = await prisma.school.findUnique({
            where: { id: schoolId },
            include: { users: { where: { role: "ADMIN" } } }
        });

        if (!school) return { success: false, error: "School not found" };

        await prisma.school.update({
            where: { id: schoolId },
            data: {
                status: "ACTIVE",
                suspensionReason: null,
            }
        });

        const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "genalphaedtech.com";
        const loginUrl = `https://${school.subdomain}.${ROOT_DOMAIN}/login`;

        // Fire unsuspend email to all admins of this school
        for (const admin of school.users) {
            await sendSchoolUnsuspendEmail({
                adminName: admin.name || "Administrator",
                adminEmail: admin.email,
                schoolName: school.name,
                loginUrl,
            });
        }

        revalidatePath("/control-room/dashboard");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: formatServerError(error) };
    }
}

export async function softDeleteSchool(schoolId: string) {
    try {
        await checkSuperAdmin();

        await prisma.school.update({
            where: { id: schoolId },
            data: {
                status: "DELETED",
                deletedAt: new Date(),
            }
        });

        revalidatePath("/control-room/dashboard");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: formatServerError(error) };
    }
}

/**
 * PERMANENT HARD DELETE — irreversible.
 *
 * Deletes the school record and ALL child data (students, examiners, classes,
 * OMR exams, submissions, scores, etc.) via Postgres CASCADE.
 *
 * Strictly scoped: only the record with `id === schoolId` is affected.
 * No other school's data is ever touched.
 */
export async function purgeSchool(schoolId: string) {
    try {
        await checkSuperAdmin();

        // Safety: confirm the school actually exists before attempting delete
        const school = await prisma.school.findUnique({
            where: { id: schoolId },
            select: { id: true, name: true, subdomain: true },
        });

        if (!school) {
            return { success: false, error: "School not found." };
        }

        // Single delete — Postgres ON DELETE CASCADE propagates to all child rows:
        //   Users > ExaminerProfiles, AdminProfiles, StudentProfiles
        //   Classes > ClassArms, Subjects, Exams > Questions > Options
        //   ExamSubmissions > ExamAnswers
        //   AcademicSessions > AcademicTerms > Scores
        //   ENote, GradingSystem, ReportSettings, etc.

        // Get admin users before we delete them
        const adminUsers = await prisma.user.findMany({
            where: { schoolId, role: "ADMIN" }
        });

        await prisma.school.delete({ where: { id: schoolId } });

        console.log(`[control-room] PURGE: School "${school.name}" (${school.subdomain}) permanently deleted.`);

        // Notify admins of permanent deletion
        for (const admin of adminUsers) {
            await sendSchoolDeletionEmail({
                adminName: admin.name || "Administrator",
                adminEmail: admin.email,
                schoolName: school.name,
            });
        }

        revalidatePath("/control-room/dashboard");
        return { success: true, schoolName: school.name };
    } catch (error: any) {
        console.error("[control-room] PURGE ERROR:", error);
        return { success: false, error: formatServerError(error) };
    }
}

export async function sendBulkEmail(subject: string, htmlContent: string, audience: "ALL" | "ACTIVE" | "SUSPENDED") {
    try {
        await checkSuperAdmin();

        // 1. Determine which schools to target based on audience
        const schoolFilter: any = {};
        if (audience === "ACTIVE") {
            schoolFilter.status = "ACTIVE";
        } else if (audience === "SUSPENDED") {
            schoolFilter.status = "SUSPENDED";
        }

        // 2. Query all admins belonging to those schools
        const admins = await prisma.user.findMany({
            where: {
                role: "ADMIN",
                school: schoolFilter
            },
            select: {
                email: true,
                name: true,
                school: {
                    select: { name: true }
                }
            }
        });

        if (admins.length === 0) {
            return { success: false, error: "No school administrators found matching this audience." };
        }

        // 3. Dispatch emails
        const results = await Promise.all(
            admins.map((admin) =>
                sendNewsletterEmail({
                    recipientEmail: admin.email,
                    recipientName: admin.name || "Administrator",
                    subject,
                    htmlContent,
                })
            )
        );

        const deliveredCount = results.filter((r) => r?.success).length;
        const firstError = results.find((r) => !r?.success)?.error;

        if (deliveredCount === 0 && firstError) {
            return { success: false, error: `Email dispatch failed: ${firstError}` };
        }

        return { success: true, count: deliveredCount };
    } catch (error: any) {
        console.error("[control-room] BULK EMAIL ERROR:", error);
        return { success: false, error: formatServerError(error) };
    }
}

/**
 * Upgrade an existing single-campus school into a Multi-Campus institution group.
 * Strictly restricted to SuperAdmin.
 */
export async function upgradeSchoolToMultiCampus(data: {
    schoolId: string;
    directorName: string;
    directorEmail: string;
    directorPassword: string;
    maxCampuses?: number;
    mainCampusName?: string;
}) {
    try {
        await checkSuperAdmin();

        const { schoolId, directorName, directorEmail, directorPassword, maxCampuses, mainCampusName } = data;

        const school = await prisma.school.findUnique({
            where: { id: schoolId },
            include: { group: true }
        });

        if (!school) {
            return { success: false, error: "School not found." };
        }

        if (school.groupId) {
            return { success: false, error: "This school is already upgraded and belongs to a multi-campus group." };
        }

        const cleanEmail = directorEmail.trim().toLowerCase();
        const existingUser = await prisma.user.findUnique({
            where: { email: cleanEmail }
        });

        if (existingUser) {
            return { success: false, error: "The Director email provided is already registered on the platform." };
        }

        const subdomain = school.subdomain || school.name.toLowerCase().replace(/[^a-z0-9]/g, "");
        const hashedPassword = await hashUserPassword(directorPassword.trim());
        const encryptedPassword = encryptPassword(directorPassword.trim());
        const quota = maxCampuses && maxCampuses > 0 ? maxCampuses : 3;
        const initialCampusName = mainCampusName?.trim() || "Main Campus";

        // Transactional migration:
        // 1. Create SchoolGroup taking over the subdomain & branding
        // 2. Repurpose existing School row as Campus 1 (groupId linked, campusName set, internal campus subdomain)
        // 3. Create DIRECTOR User + DirectorProfile
        const group = await prisma.$transaction(async (tx) => {
            const campusSlug = `${subdomain}-campus1`;

            // First update school subdomain to avoid collision with new group subdomain
            await tx.school.update({
                where: { id: school.id },
                data: { subdomain: campusSlug }
            });

            const newGroup = await tx.schoolGroup.create({
                data: {
                    name: school.name,
                    subdomain: subdomain,
                    logoUrl: school.logoUrl,
                    themePrimary: school.themePrimary,
                    themeSecondary: school.themeSecondary,
                    maxCampuses: quota,
                    status: school.status
                }
            });

            await tx.school.update({
                where: { id: school.id },
                data: {
                    groupId: newGroup.id,
                    campusName: initialCampusName
                }
            });

            const directorUser = await tx.user.create({
                data: {
                    name: directorName.trim(),
                    email: cleanEmail,
                    hashedPassword,
                    encryptedPassword,
                    role: "DIRECTOR",
                    schoolId: null
                }
            });

            await tx.directorProfile.create({
                data: {
                    userId: directorUser.id,
                    groupId: newGroup.id
                }
            });

            return newGroup;
        });

        const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "genalphaedtech.com";
        const loginUrl = `https://${subdomain}.${ROOT_DOMAIN}/login`;

        // Send Director Welcome Email
        try {
            await sendDirectorWelcomeEmail({
                directorName: directorName.trim(),
                directorEmail: cleanEmail,
                institutionName: school.name,
                subdomain,
                loginUrl
            });
        } catch (mailErr) {
            console.error("[control-room] Failed to dispatch director welcome email:", mailErr);
        }

        revalidatePath("/control-room/dashboard");
        return { success: true, groupId: group.id };
    } catch (error: any) {
        console.error("[control-room] UPGRADE ERROR:", error);
        return { success: false, error: formatServerError(error, "Failed to upgrade school to multi-campus.") };
    }
}

/**
 * Update campus quota for a SchoolGroup
 */
export async function updateGroupQuota(groupId: string, newMaxCampuses: number) {
    try {
        await checkSuperAdmin();

        if (newMaxCampuses < 1) {
            return { success: false, error: "Campus quota must be at least 1." };
        }

        await prisma.schoolGroup.update({
            where: { id: groupId },
            data: { maxCampuses: newMaxCampuses }
        });

        revalidatePath("/control-room/dashboard");
        return { success: true };
    } catch (error: any) {
        return { success: false, error: formatServerError(error) };
    }
}

