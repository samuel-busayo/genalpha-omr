import { prisma as db } from "@/lib/db";
import { authenticatePortalApiRequest } from "@/lib/omr-token";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import {
    decryptPassword,
    encryptPassword,
    generateSecureTempPassword,
    hashUserPassword,
} from "@/lib/password-vault";
import { sendAdminWelcomeEmail } from "@/lib/email";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await authenticatePortalApiRequest(req, ["DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return omrJson({ error: auth.error }, { status: auth.status });

        const groupId = auth.context.user.groupId;
        if (!groupId) return omrJson({ error: "Group ID missing." }, { status: 400 });

        const campuses = await db.school.findMany({
            where: { groupId },
            select: { id: true, name: true, campusName: true },
        });
        const campusIds = campuses.map((c) => c.id);

        const [pendingAdmins, allAdmins, examiners] =
            campusIds.length > 0
                ? await Promise.all([
                      db.adminProfile.findMany({
                          where: { isApproved: false, schoolId: { in: campusIds } },
                          include: {
                              user: { select: { id: true, name: true, email: true, createdAt: true } },
                              school: { select: { id: true, campusName: true } },
                          },
                          orderBy: { createdAt: "desc" },
                      }),
                      db.user.findMany({
                          where: { schoolId: { in: campusIds }, role: "ADMIN" },
                          include: {
                              adminProfile: true,
                              school: { select: { id: true, campusName: true } },
                          },
                          orderBy: { createdAt: "desc" },
                      }),
                      (db as any).examinerProfile.findMany({
                          where: { schoolId: { in: campusIds } },
                          include: {
                              user: {
                                  select: {
                                      id: true,
                                      name: true,
                                      email: true,
                                      isActive: true,
                                      encryptedPassword: true,
                                      lastLoginAt: true,
                                  },
                              },
                              school: { select: { id: true, campusName: true } },
                          },
                          orderBy: { createdAt: "desc" },
                      }),
                  ])
                : [[], [], []];

        return omrJson({
            success: true,
            campuses,
            pendingApprovals: pendingAdmins.map((a) => ({
                id: a.id,
                userId: a.user.id,
                name: a.user.name,
                email: a.user.email,
                roleTitle: a.roleTitle,
                campusId: a.school.id,
                campusName: a.school.campusName || "Main Campus",
                createdAt: a.createdAt.toISOString(),
            })),
            admins: allAdmins.map((u) => ({
                id: u.id,
                profileId: u.adminProfile?.id || null,
                name: u.name,
                email: u.email,
                isActive: u.isActive,
                roleTitle: u.adminProfile?.roleTitle || "Campus Admin",
                isApproved: u.adminProfile?.isApproved ?? true,
                campusId: u.school?.id || null,
                campusName: u.school?.campusName || "Main Campus",
                lastLoginAt: u.lastLoginAt?.toISOString() || null,
            })),
            examiners: examiners.map((ex: any) => ({
                id: ex.id,
                userId: ex.userId,
                examinerCode: ex.examinerCode,
                name: ex.user?.name || `${ex.firstName} ${ex.lastName}`.trim(),
                email: ex.user?.email || "",
                phone: ex.phone || null,
                isActive: ex.user?.isActive ?? true,
                revealedPassword: decryptPassword(ex.user?.encryptedPassword) || null,
                campusId: ex.school?.id || null,
                campusName: ex.school?.campusName || "Main Campus",
                lastLoginAt: ex.user?.lastLoginAt?.toISOString() || null,
            })),
        });
    } catch (error) {
        console.error("[Director Staff GET] Error:", error);
        return omrJson({ error: "Failed to load group staff directory." }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const auth = await authenticatePortalApiRequest(req, ["DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return omrJson({ error: auth.error }, { status: auth.status });

        const groupId = auth.context.user.groupId;
        if (!groupId) return omrJson({ error: "Group ID missing." }, { status: 400 });

        const body = await req.json();
        const action = String(body?.action || "").trim();

        if (action === "approve_admin" || action === "reject_admin") {
            const adminProfileId = String(body?.adminProfileId || "").trim();
            const profile = await db.adminProfile.findFirst({
                where: { id: adminProfileId, school: { groupId } },
            });
            if (!profile) return omrJson({ error: "Admin record not found." }, { status: 404 });

            if (action === "approve_admin") {
                await db.adminProfile.update({
                    where: { id: adminProfileId },
                    data: { isApproved: true },
                });
                return omrJson({ success: true });
            } else {
                await db.user.delete({ where: { id: profile.userId } });
                return omrJson({ success: true });
            }
        }

        if (action === "create_campus_admin") {
            const campusId = String(body?.campusId || "").trim();
            const name = String(body?.name || "").trim();
            const email = String(body?.email || "").trim().toLowerCase();
            const roleTitle = String(body?.roleTitle || "Campus Administrator").trim();
            const customPassword = String(body?.password || "").trim();

            if (!campusId || !name || !email) {
                return omrJson({ error: "Campus, name, and email are required." }, { status: 400 });
            }

            const campus = await db.school.findFirst({
                where: { id: campusId, groupId },
                include: { group: true },
            });
            if (!campus) return omrJson({ error: "Campus not found in this group." }, { status: 404 });

            const existing = await db.user.findFirst({
                where: { email: { equals: email, mode: "insensitive" } },
                select: { id: true },
            });
            if (existing) return omrJson({ error: "Email is already registered." }, { status: 400 });

            const tempPassword = customPassword || generateSecureTempPassword(10);
            const hashedPassword = await hashUserPassword(tempPassword);
            const encryptedPassword = encryptPassword(tempPassword);

            await db.$transaction(async (tx) => {
                const createdUser = await tx.user.create({
                    data: {
                        name,
                        email,
                        hashedPassword,
                        encryptedPassword,
                        role: "ADMIN",
                        schoolId: campus.id,
                        mustChangePassword: !customPassword,
                    },
                });
                await tx.adminProfile.create({
                    data: {
                        userId: createdUser.id,
                        schoolId: campus.id,
                        roleTitle,
                        isApproved: true,
                    },
                });
            });

            await sendAdminWelcomeEmail({
                adminName: name,
                adminEmail: email,
                schoolName: `${campus.name} (${campus.campusName || "Main Campus"})`,
                subdomain: campus.group?.subdomain || campus.subdomain,
                onboarderName: auth.context.user.name || "School Director",
                onboarderRole: "School Director",
                tempPassword,
            }).catch(() => {});

            return omrJson({ success: true, tempPassword }, { status: 201 });
        }

        if (action === "reset_staff_password" || action === "reset_password") {
            const userId = String(body?.userId || "").trim();
            const targetUser = await db.user.findFirst({
                where: { id: userId, school: { groupId } },
            });
            if (!targetUser) return omrJson({ error: "Staff member not found." }, { status: 404 });

            const newPassword = String(body?.password || "").trim() || generateSecureTempPassword(10);
            const hashedPassword = await hashUserPassword(newPassword);
            const encryptedPassword = encryptPassword(newPassword);
            await db.user.update({
                where: { id: targetUser.id },
                data: { hashedPassword, encryptedPassword },
            });
            return omrJson({ success: true, newPassword });
        }

        return omrJson({ error: "Unsupported staff action." }, { status: 400 });
    } catch (error) {
        console.error("[Director Staff POST] Error:", error);
        return omrJson({ error: "Failed to process staff request." }, { status: 500 });
    }
}

