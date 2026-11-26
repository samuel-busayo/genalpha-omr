import { prisma as db } from "@/lib/db";
import { authenticatePortalApiRequest } from "@/lib/omr-token";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await authenticatePortalApiRequest(req, ["DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) {
            return omrJson({ error: auth.error }, { status: auth.status });
        }

        const groupId = auth.context.user.groupId;
        if (!groupId) {
            return omrJson({ error: "School Group not linked to this account." }, { status: 400 });
        }

        const group = await db.schoolGroup.findUnique({ where: { id: groupId } });
        if (!group) {
            return omrJson({ error: "School Group not found." }, { status: 404 });
        }

        const campuses = await db.school.findMany({
            where: { groupId },
            orderBy: { createdAt: "asc" },
            include: {
                users: {
                    where: { role: "ADMIN" },
                    include: { adminProfile: true },
                    take: 1,
                },
                _count: { select: { classes: true, students: true } },
            },
        });

        const campusIds = campuses.map((c) => c.id);
        const [totalStudents, totalExaminers, totalExams, totalResults, pendingApprovals] =
            campusIds.length > 0
                ? await Promise.all([
                      db.studentProfile.count({ where: { schoolId: { in: campusIds } } }),
                      db.user.count({ where: { schoolId: { in: campusIds }, role: "EXAMINER" } }),
                      (db as any).omrExam.count({ where: { schoolId: { in: campusIds } } }),
                      (db as any).resultItem.count({ where: { schoolId: { in: campusIds } } }),
                      db.adminProfile.count({
                          where: { isApproved: false, schoolId: { in: campusIds } },
                      }),
                  ])
                : [0, 0, 0, 0, 0];

        const campusStats = await Promise.all(
            campuses.map(async (campus) => {
                const [studentCount, teacherCount, examCount, activeSession] = await Promise.all([
                    db.studentProfile.count({ where: { schoolId: campus.id } }),
                    db.user.count({ where: { schoolId: campus.id, role: "EXAMINER" } }),
                    (db as any).omrExam.count({ where: { schoolId: campus.id } }),
                    db.academicSession.findFirst({
                        where: { schoolId: campus.id, isActive: true },
                        include: { terms: { where: { isActive: true }, take: 1 } },
                    }),
                ]);
                const primaryAdmin = campus.users[0] || null;
                return {
                    id: campus.id,
                    name: campus.name,
                    campusName: campus.campusName || "Main Campus",
                    subdomain: campus.subdomain,
                    status: campus.status,
                    createdAt: campus.createdAt.toISOString(),
                    studentCount,
                    teacherCount,
                    examCount,
                    classesCount: campus._count.classes,
                    activeSessionName: activeSession?.name || "Not Configured",
                    activeTermName: activeSession?.terms[0]?.name || "None",
                    adminName: primaryAdmin?.name || "Unassigned",
                    adminEmail: primaryAdmin?.email || "N/A",
                    adminRoleTitle: primaryAdmin?.adminProfile?.roleTitle || "Campus Administrator",
                };
            })
        );

        return omrJson({
            success: true,
            group: {
                id: group.id,
                name: group.name,
                subdomain: group.subdomain,
                email: group.email,
                logoUrl: group.logoUrl,
                themePrimary: group.themePrimary,
                themeSecondary: group.themeSecondary,
                maxCampuses: group.maxCampuses,
                status: group.status,
            },
            kpis: {
                totalCampuses: campuses.length,
                maxCampuses: group.maxCampuses,
                totalStudents,
                totalExaminers,
                totalExams,
                totalResults,
                pendingApprovals,
            },
            campuses: campusStats,
        });
    } catch (error: any) {
        console.error("[Director Overview API] Error:", error);
        return omrJson({ error: "Failed to load director overview." }, { status: 500 });
    }
}

