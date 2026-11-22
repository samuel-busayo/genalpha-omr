"use server";

import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { sendPasswordResetEmail } from "@/lib/email";
import { encryptPassword, hashUserPassword } from "@/lib/password-vault";

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "genalphaedtech.com";
const APP_URL = process.env.NEXTAUTH_URL || `https://${ROOT_DOMAIN}`;

/**
 * Sends a password reset link to the given email address.
 * Works for any portal staff user role.
 */
export async function requestPasswordReset(email: string) {
    try {
        if (!email || !email.includes("@")) {
            return { error: "Please enter a valid email address." };
        }

        const user = await prisma.user.findUnique({
            where: { email: email.toLowerCase().trim() },
        });

        // Always return success to prevent email enumeration attacks
        if (!user) {
            return { success: true };
        }

        // Delete any existing reset tokens for this email
        await prisma.passwordResetToken.deleteMany({
            where: { email: user.email },
        });

        // Generate a secure random token
        const token = crypto.randomBytes(32).toString("hex");
        const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

        await prisma.passwordResetToken.create({
            data: { email: user.email, token, expires },
        });

        // Build the reset link pointing to the main domain
        const resetLink = `${APP_URL}/reset-password?token=${token}`;

        await sendPasswordResetEmail({
            recipientEmail: user.email,
            recipientName: user.name,
            resetLink,
        });

        return { success: true };
    } catch (e: any) {
        console.error("[Auth] requestPasswordReset failed:", e);
        return { error: "Something went wrong. Please try again." };
    }
}

/**
 * Validates a password reset token and sets the new password.
 */
export async function resetPassword(token: string, newPassword: string) {
    try {
        if (!token || !newPassword) {
            return { error: "Invalid request." };
        }

        const strongRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
        if (!strongRegex.test(newPassword)) {
            return {
                error:
                    "Password must be at least 8 characters with uppercase, lowercase, a number, and a special character.",
            };
        }

        // Find and validate the token
        const resetToken = await prisma.passwordResetToken.findUnique({
            where: { token },
        });

        if (!resetToken) {
            return { error: "Invalid or expired reset link. Please request a new one." };
        }

        if (new Date() > resetToken.expires) {
            // Clean up expired token
            await prisma.passwordResetToken.delete({ where: { token } });
            return { error: "This reset link has expired. Please request a new one." };
        }

        // Find the user
        const user = await prisma.user.findUnique({
            where: { email: resetToken.email },
        });

        if (!user) {
            return { error: "Invalid or expired reset link." };
        }

        // Hash and update password
        const hashedPassword = await hashUserPassword(newPassword);
        await prisma.user.update({
            where: { id: user.id },
            data: { hashedPassword, encryptedPassword: encryptPassword(newPassword), mustChangePassword: false },
        });

        // Invalidate the token after use
        await prisma.passwordResetToken.delete({ where: { token } });

        return { success: true };
    } catch (e: any) {
        console.error("[Auth] resetPassword failed:", e);
        return { error: "Something went wrong. Please try again." };
    }
}

/**
 * Validates a reset token without consuming it — used for page load checks.
 */
export async function validateResetToken(token: string) {
    try {
        const resetToken = await prisma.passwordResetToken.findUnique({
            where: { token },
        });

        if (!resetToken || new Date() > resetToken.expires) {
            return { valid: false };
        }

        return { valid: true };
    } catch {
        return { valid: false };
    }
}
