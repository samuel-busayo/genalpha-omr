"use server";

import { prisma as db } from "@/lib/db";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { sendProfileUpdateEmail } from "@/lib/email";
import { encryptPassword, hashUserPassword } from "@/lib/password-vault";

export async function updateUserProfile(data: { name: string; email: string; password?: string, roleTitle?: string }) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            throw new Error("Unauthorized");
        }

        const userId = (session.user as any).id;
        if (!userId) throw new Error("Invalid session context");

        // Input validation
        if (!data.name?.trim() || !data.email?.trim()) {
            throw new Error("Name and Email are required fields");
        }

        // Check if the new email is already taken by another user
        if (data.email.trim() !== session.user.email) {
            const existing = await db.user.findUnique({
                where: { email: data.email.trim() }
            });
            if (existing) {
                throw new Error("This email is already registered to another account");
            }
        }

        const updatePayload: any = {
            name: data.name.trim(),
            email: data.email.trim(),
        };

        // Conditionally hash and update password
        if (data.password && data.password.trim().length > 0) {
            const user = await db.user.findUnique({
                where: { id: userId },
                select: { role: true, school: { select: { subdomain: true } } }
            });

            if (!user) throw new Error("User not found");

            // Block password changes for demo school
            if ((user as any).school?.subdomain === "demo") {
                throw new Error("Password changes are disabled in demo mode.");
            }

            // Enforce strong password policy for all portal users (Admin, Director, Examiner, SuperAdmin)
            const strongRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
            if (!strongRegex.test(data.password)) {
                throw new Error("Please use a strong password (8+ characters, including uppercase, lowercase, number, and a special character).");
            }

            updatePayload.hashedPassword = await hashUserPassword(data.password);
            updatePayload.encryptedPassword = encryptPassword(data.password);
            updatePayload.mustChangePassword = false;
        }

        await db.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: userId },
                data: updatePayload
            });

            if (data.roleTitle !== undefined && (session.user as any).role === "ADMIN") {
                const schoolId = (session.user as any).schoolId;
                if (schoolId) {
                    await tx.adminProfile.upsert({
                        where: { userId },
                        create: {
                            userId,
                            schoolId,
                            roleTitle: data.roleTitle
                        },
                        update: {
                            roleTitle: data.roleTitle
                        }
                    });
                }
            }
        });

        // Fire profile update email
        const emailChanged = data.email.trim() !== session.user.email;
        const passwordChanged = !!(data.password && data.password.trim().length > 0);
        
        if (emailChanged || passwordChanged) {
            await sendProfileUpdateEmail({
                userName: data.name.trim(),
                userEmail: data.email.trim(),
                emailChanged,
                passwordChanged,
            });
        }

        revalidatePath("/", "layout");
        revalidatePath("/profile");
        
        return { success: true };
    } catch (e: any) {
        return { error: e.message || "Failed to update profile" };
    }
}

