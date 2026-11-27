import { prisma as db } from "@/lib/db";
import { authenticatePortalApiRequest } from "@/lib/omr-token";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import { encryptPassword, hashUserPassword } from "@/lib/password-vault";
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

        const [group, campuses] = await Promise.all([
            db.schoolGroup.findUnique({ where: { id: groupId } }),
            db.school.findMany({
                where: { groupId },
                orderBy: { createdAt: "asc" },
                include: {
                    users: {
                        where: { role: "ADMIN" },
                        include: { adminProfile: true },
                    },
                },
            }),
        ]);
        if (!group) return omrJson({ error: "School Group not found." }, { status: 404 });

        const campusIds = campuses.map((c) => c.id);
        const [studentGroups, examinerGroups, examGroups, classGroups] =
            campusIds.length > 0
                ? await Promise.all([
                      db.studentProfile.groupBy({
                          by: ["schoolId"],
                          where: { schoolId: { in: campusIds } },
                          _count: { _all: true },
                      }),
                      db.user.groupBy({
                          by: ["schoolId"],
                          where: { schoolId: { in: campusIds }, role: "EXAMINER" },
                          _count: { _all: true },
                      }),
                      (db as any).omrExam.groupBy({
                          by: ["schoolId"],
                          where: { schoolId: { in: campusIds } },
                          _count: { _all: true },
                      }),
                      db.class.groupBy({
                          by: ["schoolId"],
                          where: { schoolId: { in: campusIds } },
                          _count: { _all: true },
                      }),
                  ])
                : [[], [], [], []];

        const studentCountMap = new Map(
            studentGroups.map((g: any) => [g.schoolId, g._count?._all || 0])
        );
        const examinerCountMap = new Map(
            examinerGroups.map((g: any) => [g.schoolId, g._count?._all || 0])
        );
        const examCountMap = new Map(
            examGroups.map((g: any) => [g.schoolId, g._count?._all || 0])
        );
        const classCountMap = new Map(
            classGroups.map((g: any) => [g.schoolId, g._count?._all || 0])
        );

        const detailedCampuses = campuses.map((campus) => ({
            id: campus.id,
            name: campus.name,
            campusName: campus.campusName || "Main Campus",
            subdomain: campus.subdomain,
            status: campus.status,
            createdAt: campus.createdAt.toISOString(),
            studentCount: studentCountMap.get(campus.id) || 0,
            teacherCount: examinerCountMap.get(campus.id) || 0,
            examCount: examCountMap.get(campus.id) || 0,
            classesCount: classCountMap.get(campus.id) || 0,
            admins: campus.users.map((u) => ({
                id: u.id,
                name: u.name,
                email: u.email,
                roleTitle: u.adminProfile?.roleTitle || "Administrator",
                isApproved: u.adminProfile?.isApproved ?? true,
            })),
        }));

        return omrJson({
            success: true,
            maxCampuses: group.maxCampuses,
            campuses: detailedCampuses,
        });
    } catch (error) {
        console.error("[Director Campuses GET] Error:", error);
        return omrJson({ error: "Failed to load campuses." }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const auth = await authenticatePortalApiRequest(req, ["DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return omrJson({ error: auth.error }, { status: auth.status });

        const groupId = auth.context.user.groupId;
        if (!groupId) return omrJson({ error: "Group ID missing." }, { status: 400 });

        const group = await db.schoolGroup.findUnique({ where: { id: groupId } });
        if (!group) return omrJson({ error: "School Group not found." }, { status: 404 });

        const body = await req.json();
        const campusName = String(body?.campusName || "").trim();
        const adminName = String(body?.adminName || "").trim();
        const adminEmail = String(body?.adminEmail || "").trim().toLowerCase();
        const adminPassword = String(body?.adminPassword || "").trim();
        const roleTitle = String(body?.roleTitle || "Campus Administrator").trim();

        if (!campusName || !adminName || !adminEmail || !adminPassword) {
            return omrJson({ error: "Campus name, Admin name, email, and password are required." }, { status: 400 });
        }

        const currentCampusCount = await db.school.count({ where: { groupId } });
        if (currentCampusCount >= group.maxCampuses) {
            return omrJson(
                {
                    error: `Campus quota reached (${group.maxCampuses}/${group.maxCampuses}). Upgrade quota to add more campuses.`,
                },
                { status: 400 }
            );
        }

        const existingUser = await db.user.findUnique({ where: { email: adminEmail } });
        if (existingUser) {
            return omrJson({ error: "Administrator email is already registered on the platform." }, { status: 400 });
        }

        const hashedPassword = await hashUserPassword(adminPassword);
        const encryptedPassword = encryptPassword(adminPassword);
        const campusSlug = `${group.subdomain}-${campusName.toLowerCase().replace(/[^a-z0-9]/g, "")}-${Date.now().toString(36)}`;

        const newCampus = await db.$transaction(async (tx) => {
            const school = await tx.school.create({
                data: {
                    name: group.name,
                    campusName,
                    subdomain: campusSlug,
                    groupId: group.id,
                    logoUrl: group.logoUrl,
                    themePrimary: group.themePrimary,
                    themeSecondary: group.themeSecondary,
                    status: "ACTIVE",
                },
            });

            const adminUser = await tx.user.create({
                data: {
                    name: adminName,
                    email: adminEmail,
                    hashedPassword,
                    encryptedPassword,
                    role: "ADMIN",
                    schoolId: school.id,
                },
            });

            await tx.adminProfile.create({
                data: {
                    userId: adminUser.id,
                    schoolId: school.id,
                    roleTitle,
                    isApproved: true,
                },
            });

            return school;
        });

        await sendAdminWelcomeEmail({
            adminName,
            adminEmail,
            schoolName: `${group.name} (${campusName})`,
            subdomain: group.subdomain,
            onboarderName: auth.context.user.name || "School Director",
            onboarderRole: "Executive Directorate",
            tempPassword: adminPassword,
        }).catch(() => {});

        return omrJson({ success: true, campusId: newCampus.id }, { status: 201 });
    } catch (error) {
        console.error("[Director Campuses POST] Error:", error);
        return omrJson({ error: "Failed to create campus." }, { status: 500 });
    }
}

export async function PATCH(req: Request) {
    try {
        const auth = await authenticatePortalApiRequest(req, ["DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return omrJson({ error: auth.error }, { status: auth.status });

        const groupId = auth.context.user.groupId;
        if (!groupId) return omrJson({ error: "Group ID missing." }, { status: 400 });

        const body = await req.json();
        const campusId = String(body?.campusId || "").trim();
        const action = String(body?.action || "").trim();

        const campus = await db.school.findFirst({ where: { id: campusId, groupId } });
        if (!campus) return omrJson({ error: "Campus not found or unauthorized." }, { status: 404 });

        if (action === "toggle_status") {
            const nextStatus = campus.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
            await db.school.update({ where: { id: campus.id }, data: { status: nextStatus } });
            return omrJson({ success: true, status: nextStatus });
        }

        if (action === "rename") {
            const campusName = String(body?.campusName || "").trim();
            if (!campusName) return omrJson({ error: "Campus name is required." }, { status: 400 });
            await db.school.update({ where: { id: campus.id }, data: { campusName } });
            return omrJson({ success: true, campusName });
        }

        return omrJson({ error: "Unsupported campus action." }, { status: 400 });
    } catch (error) {
        console.error("[Director Campuses PATCH] Error:", error);
        return omrJson({ error: "Failed to update campus." }, { status: 500 });
    }
}

