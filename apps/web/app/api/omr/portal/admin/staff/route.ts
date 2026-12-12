import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import {
    decryptPassword,
    encryptPassword,
    generateSecureTempPassword,
    hashUserPassword,
} from "@/lib/password-vault";
import { sendAdminWelcomeEmail, sendExaminerWelcomeEmail } from "@/lib/email";
import { requireCampusPortalAuth } from "@/lib/omr-portal-helpers";
import crypto from "crypto";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;

        const [examiners, admins] = await Promise.all([
            (db as any).examinerProfile.findMany({
                where: { schoolId },
                orderBy: { createdAt: "desc" },
                include: {
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            isActive: true,
                            encryptedPassword: true,
                            lastLoginAt: true,
                            createdAt: true,
                        },
                    },
                    _count: { select: { assignedExams: true } },
                },
            }),
            db.user.findMany({
                where: { schoolId, role: "ADMIN" },
                orderBy: { createdAt: "desc" },
                include: { adminProfile: true },
            }),
        ]);

        return omrJson({
            success: true,
            examiners: examiners.map((ex: any) => ({
                id: ex.id,
                userId: ex.userId,
                examinerCode: ex.examinerCode,
                firstName: ex.firstName,
                lastName: ex.lastName,
                middleName: ex.middleName,
                name: ex.user?.name || `${ex.firstName} ${ex.lastName}`.trim(),
                email: ex.user?.email || "",
                phone: ex.phone || null,
                gender: ex.gender || null,
                isActive: ex.user?.isActive ?? true,
                assignedExamsCount: ex._count?.assignedExams || 0,
                revealedPassword: decryptPassword(ex.user?.encryptedPassword) || null,
                lastLoginAt: ex.user?.lastLoginAt?.toISOString() || null,
            })),
            admins: admins.map((a) => ({
                id: a.id,
                profileId: a.adminProfile?.id || null,
                name: a.name,
                email: a.email,
                roleTitle: a.adminProfile?.roleTitle || "Campus Admin",
                isApproved: a.adminProfile?.isApproved ?? true,
                isActive: a.isActive,
                lastLoginAt: a.lastLoginAt?.toISOString() || null,
            })),
        });
    } catch (error) {
        console.error("[Admin Staff GET] Error:", error);
        return omrJson({ error: "Failed to load staff accounts." }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId, context } = auth;

        const body = await req.json();
        const action = String(body?.action || "").trim();

        if (action === "create_examiner") {
            const firstName = String(body?.firstName || "").trim();
            const lastName = String(body?.lastName || "").trim();
            const middleName = String(body?.middleName || "").trim() || null;
            const email = String(body?.email || "").trim().toLowerCase();
            const phone = String(body?.phone || "").trim() || null;
            const gender = String(body?.gender || "Male").trim();
            const customPassword = String(body?.password || "").trim();

            if (!firstName || !lastName || !email) {
                return omrJson({ error: "First name, last name, and email are required." }, { status: 400 });
            }

            const existing = await db.user.findFirst({
                where: { email: { equals: email, mode: "insensitive" } },
                select: { id: true },
            });
            if (existing) return omrJson({ error: "This email address is already registered." }, { status: 400 });

            let examinerCode = String(body?.examinerCode || "").trim().toUpperCase();
            if (!examinerCode) {
                examinerCode = `EXM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
            }
            const codeTaken = await (db as any).examinerProfile.findFirst({
                where: { schoolId, examinerCode: { equals: examinerCode, mode: "insensitive" } },
            });
            if (codeTaken) {
                return omrJson({ error: `Examiner code ${examinerCode} is already in use.` }, { status: 400 });
            }

            const rawPassword = customPassword || `Omr@${crypto.randomInt(100000, 1000000)}`;
            const hashedPassword = await hashUserPassword(rawPassword);
            const encryptedPassword = encryptPassword(rawPassword);
            const fullName = [firstName, middleName, lastName].filter(Boolean).join(" ");

            const created = await db.$transaction(async (tx: any) => {
                const newUser = await tx.user.create({
                    data: {
                        email,
                        name: fullName,
                        hashedPassword,
                        encryptedPassword,
                        mustChangePassword: !customPassword,
                        role: "EXAMINER",
                        schoolId,
                    },
                });
                const profile = await tx.examinerProfile.create({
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
                return { user: newUser, profile };
            });

            const school = await db.school.findUnique({
                where: { id: schoolId },
                include: { group: { select: { subdomain: true } } },
            });
            if (school) {
                await sendExaminerWelcomeEmail({
                    examinerName: fullName,
                    examinerEmail: email,
                    examinerCode,
                    schoolName: school.name,
                    subdomain: school.group?.subdomain || school.subdomain,
                    tempPassword: rawPassword,
                }).catch(() => {});
            }

            return omrJson(
                {
                    success: true,
                    examiner: {
                        id: created.profile.id,
                        userId: created.user.id,
                        name: fullName,
                        email,
                        examinerCode,
                        generatedPassword: rawPassword,
                    },
                },
                { status: 201 }
            );
        }

        if (action === "create_admin") {
            const name = String(body?.name || "").trim();
            const email = String(body?.email || "").trim().toLowerCase();
            const roleTitle = String(body?.roleTitle || "Campus Administrator").trim();
            if (!name || !email || !roleTitle) {
                return omrJson({ error: "Name, email, and role title are required." }, { status: 400 });
            }

            const existing = await db.user.findFirst({
                where: { email: { equals: email, mode: "insensitive" } },
                select: { id: true },
            });
            if (existing) return omrJson({ error: "Email address is already in use." }, { status: 400 });

            const school = await db.school.findUnique({
                where: { id: schoolId },
                include: { group: { select: { subdomain: true } } },
            });
            if (!school) return omrJson({ error: "School not found." }, { status: 404 });

            const isMultiCampus = Boolean(school.groupId);
            const autoApprove = !isMultiCampus || context.user.role === "DIRECTOR" || context.user.role === "SUPERADMIN";
            const tempPassword = generateSecureTempPassword(10);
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
                        mustChangePassword: true,
                    },
                });
                await tx.adminProfile.create({
                    data: {
                        userId: newUser.id,
                        schoolId,
                        roleTitle,
                        isApproved: autoApprove,
                    },
                });
            });

            await sendAdminWelcomeEmail({
                adminName: name,
                adminEmail: email,
                schoolName: school.name,
                subdomain: school.group?.subdomain || school.subdomain,
                onboarderName: context.user.name || "Administrator",
                onboarderRole: context.user.role === "DIRECTOR" ? "School Director" : "Administrator",
                tempPassword,
            }).catch(() => {});

            return omrJson({ success: true, tempPassword, isApproved: autoApprove }, { status: 201 });
        }

        if (action === "toggle_active") {
            const userId = String(body?.userId || "").trim();
            const target = await db.user.findFirst({ where: { id: userId, schoolId } });
            if (!target || target.id === context.user.id) {
                return omrJson({ error: "Cannot change activation for this user." }, { status: 400 });
            }
            const nextActive = !target.isActive;
            await db.user.update({ where: { id: userId }, data: { isActive: nextActive } });
            return omrJson({ success: true, isActive: nextActive });
        }

        if (action === "reset_password") {
            const userId = String(body?.userId || "").trim();
            const target = await db.user.findFirst({ where: { id: userId, schoolId } });
            if (!target) return omrJson({ error: "User not found." }, { status: 404 });
            const newPassword = String(body?.password || "").trim() || generateSecureTempPassword(10);
            const hashedPassword = await hashUserPassword(newPassword);
            const encryptedPassword = encryptPassword(newPassword);
            await db.user.update({
                where: { id: userId },
                data: { hashedPassword, encryptedPassword },
            });
            return omrJson({ success: true, newPassword });
        }

        if (action === "delete_examiner") {
            const userId = String(body?.userId || "").trim();
            await db.user.deleteMany({ where: { id: userId, schoolId, role: "EXAMINER" } });
            return omrJson({ success: true });
        }

        return omrJson({ error: "Unsupported staff action." }, { status: 400 });
    } catch (error) {
        console.error("[Admin Staff POST] Error:", error);
        return omrJson({ error: "Failed to process staff request." }, { status: 500 });
    }
}

