import { prisma as db } from "@/lib/db";
import { authenticatePortalApiRequest } from "@/lib/omr-token";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import { decryptPassword } from "@/lib/password-vault";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await requireDirectorAuth(req);
        if (!auth.ok) return auth.response;
        const { groupId } = auth;

        const filterCampusId = String(new URL(req.url).searchParams.get("campusId") || "").trim();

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

        if (!group) {
            return omrJson({ error: "School Group not found." }, { status: 404 });
        }

        const campusIds = campuses.map((c) => c.id);
        const examCampusIds = filterCampusId
            ? campusIds.filter((id) => id === filterCampusId)
            : campusIds;

        const [
            studentGroups,
            examinerGroups,
            examGroups,
            classGroups,
            totalResults,
            pendingAdmins,
            allAdmins,
            examiners,
            activeSessions,
            exams,
            recentResults,
        ] =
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
                      (db as any).resultItem.count({ where: { schoolId: { in: campusIds } } }),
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
                      db.academicSession.findMany({
                          where: { schoolId: { in: campusIds }, isActive: true },
                          include: { terms: { where: { isActive: true }, take: 1 } },
                      }),
                      examCampusIds.length > 0
                          ? (db as any).omrExam.findMany({
                                where: { schoolId: { in: examCampusIds } },
                                orderBy: { createdAt: "desc" },
                                take: 100,
                                include: {
                                    school: { select: { id: true, campusName: true } },
                                    subject: { select: { name: true, code: true } },
                                    class: { select: { name: true } },
                                    classArm: { select: { name: true } },
                                    _count: { select: { resultItems: true, packages: true } },
                                },
                            })
                          : Promise.resolve([]),
                      examCampusIds.length > 0
                          ? (db as any).resultItem.findMany({
                                where: { schoolId: { in: examCampusIds } },
                                orderBy: { updatedAt: "desc" },
                                take: 60,
                                include: {
                                    school: { select: { id: true, campusName: true } },
                                    exam: { select: { id: true, title: true, examCode: true } },
                                    student: { select: { fullName: true, admissionNumber: true } },
                                },
                            })
                          : Promise.resolve([]),
                  ])
                : [[], [], [], [], 0, [], [], [], [], [], []];

        const studentCountMap = new Map<string, number>(
            (studentGroups as any[]).map((g: any) => [String(g.schoolId), Number(g._count?._all || 0)])
        );
        const examinerCountMap = new Map<string, number>(
            (examinerGroups as any[]).map((g: any) => [String(g.schoolId), Number(g._count?._all || 0)])
        );
        const examCountMap = new Map<string, number>(
            (examGroups as any[]).map((g: any) => [String(g.schoolId), Number(g._count?._all || 0)])
        );
        const classCountMap = new Map<string, number>(
            (classGroups as any[]).map((g: any) => [String(g.schoolId), Number(g._count?._all || 0)])
        );
        const sessionBySchool = new Map<string, any>();
        for (const ses of activeSessions as any[]) {
            if (!sessionBySchool.has(ses.schoolId)) {
                sessionBySchool.set(ses.schoolId, ses);
            }
        }

        let totalStudents = 0;
        let totalExaminers = 0;
        let totalExams = 0;

        const overviewCampuses = campuses.map((campus) => {
            const studentCount = studentCountMap.get(campus.id) || 0;
            const teacherCount = examinerCountMap.get(campus.id) || 0;
            const examCount = examCountMap.get(campus.id) || 0;
            const classesCount = classCountMap.get(campus.id) || 0;
            totalStudents += studentCount;
            totalExaminers += teacherCount;
            totalExams += examCount;
            const activeSession = sessionBySchool.get(campus.id) || null;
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
                classesCount,
                activeSessionName: activeSession?.name || "Not Configured",
                activeTermName: activeSession?.terms?.[0]?.name || "None",
                adminName: primaryAdmin?.name || "Unassigned",
                adminEmail: primaryAdmin?.email || "N/A",
                adminRoleTitle: primaryAdmin?.adminProfile?.roleTitle || "Campus Administrator",
            };
        });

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

        const shortCampuses = campuses.map((c) => ({
            id: c.id,
            name: c.name,
            campusName: c.campusName,
        }));

        return omrJson({
            success: true,
            overview: {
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
                    pendingApprovals: pendingAdmins.length,
                },
                campuses: overviewCampuses,
            },
            campuses: {
                success: true,
                maxCampuses: group.maxCampuses,
                campuses: detailedCampuses,
            },
            staff: {
                success: true,
                campuses: shortCampuses,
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
            },
            exams: {
                success: true,
                campuses: shortCampuses,
                exams: (exams as any[]).map((e: any) => ({
                    id: e.id,
                    schoolId: e.schoolId,
                    campusName: e.school?.campusName || "Main Campus",
                    examCode: e.examCode,
                    title: e.title,
                    status: e.status,
                    markingMode: e.markingMode,
                    totalQuestions: e.totalQuestions,
                    optionsCount: e.optionsCount,
                    totalMarks: e.totalMarks,
                    subjectName: e.subject?.name || "General",
                    className: e.class?.name || "",
                    classArmName: e.classArm?.name || null,
                    resultsCount: e._count?.resultItems || 0,
                    packagesCount: e._count?.packages || 0,
                    createdAt: e.createdAt.toISOString(),
                })),
                recentResults: (recentResults as any[]).map((r: any) => ({
                    id: r.id,
                    examId: r.examId,
                    examTitle: r.exam?.title || "",
                    examCode: r.exam?.examCode || "",
                    campusName: r.school?.campusName || "Main Campus",
                    studentName: r.student?.fullName || r.studentIdentifier || "Candidate",
                    admissionNumber: r.student?.admissionNumber || r.studentIdentifier,
                    rawScore: r.rawScore,
                    maxScore: r.maxScore,
                    percentage: r.percentage,
                    grade: r.grade,
                    status: r.status,
                    flaggedForReview: r.flaggedForReview,
                    updatedAt: r.updatedAt.toISOString(),
                })),
            },
        });
    } catch (error) {
        console.error("[Director Bootstrap GET] Error:", error);
        return omrJson({ error: "Failed to load Director portal." }, { status: 500 });
    }
}

async function requireDirectorAuth(req: Request) {
    const auth = await authenticatePortalApiRequest(req, ["DIRECTOR", "SUPERADMIN"]);
    if (!auth.ok) {
        return {
            ok: false as const,
            response: omrJson({ error: auth.error }, { status: auth.status }),
        };
    }
    const groupId = auth.context.user.groupId;
    if (!groupId) {
        return {
            ok: false as const,
            response: omrJson(
                { error: "School Group not linked to this account." },
                { status: 400 }
            ),
        };
    }
    return { ok: true as const, groupId };
}

