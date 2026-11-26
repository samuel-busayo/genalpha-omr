import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { signOmrSessionToken } from "@/lib/omr-token";

const OMR_AUTH_USER_SELECT = {
    id: true,
    name: true,
    email: true,
    role: true,
    schoolId: true,
    isActive: true,
    hashedPassword: true,
    directorProfile: { select: { groupId: true } },
    examinerProfile: { select: { id: true, schoolId: true, examinerCode: true } },
} as const;

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const {
            subdomain,
            email,
            identifier,
            examinerCode,
            password,
            pin,
            campusId,
        } = body || {};

        const rawSub = String(subdomain || "")
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//i, "")
            .split(/[/?#]/)[0]!
            .replace(/:\d+$/, "")
            .replace(/^www\./, "")
            .replace(
                /\.(?:omr\.)?(?:omrtech\.app|genalphaedtech\.com|genalphaomr\.com|omrportal\.(?:com|app|vercel\.app)|localhost)$/i,
                ""
            )
            .split(".")[0]!;
        const cleanSubdomain = rawSub.endsWith("-omr") ? rawSub.slice(0, -4) : rawSub;
        const cleanIdentifier = String(identifier || email || examinerCode || "").trim();
        const cleanPassword = String(password || pin || "").trim();
        const cleanCampusId = String(campusId || "").trim();

        if (!cleanSubdomain || !cleanIdentifier || !cleanPassword) {
            return NextResponse.json(
                { error: "School subdomain, Examiner ID/Email, and Password are required." },
                { status: 400 }
            );
        }

        const isEmail = cleanIdentifier.includes("@");

        // Fetch tenant metadata and user record in a single parallel DB round-trip
        const [group, schoolDirect, emailUser, examinerMatches] = await Promise.all([
            (prisma as any).schoolGroup.findFirst({
                where: { subdomain: { equals: cleanSubdomain, mode: "insensitive" } },
                select: {
                    id: true,
                    name: true,
                    logoUrl: true,
                    campuses: {
                        where: { status: "ACTIVE" },
                        select: { id: true, name: true, campusName: true, logoUrl: true },
                    },
                },
            }),
            (prisma as any).school.findFirst({
                where: { subdomain: { equals: cleanSubdomain, mode: "insensitive" } },
                select: {
                    id: true,
                    name: true,
                    campusName: true,
                    status: true,
                    logoUrl: true,
                    group: { select: { id: true, logoUrl: true } },
                },
            }),
            isEmail
                ? (prisma as any).user.findFirst({
                      where: { email: { equals: cleanIdentifier, mode: "insensitive" } },
                      select: OMR_AUTH_USER_SELECT,
                  })
                : Promise.resolve(null),
            !isEmail
                ? (prisma as any).examinerProfile.findMany({
                      where: { examinerCode: { equals: cleanIdentifier, mode: "insensitive" } },
                      select: {
                          id: true,
                          schoolId: true,
                          examinerCode: true,
                          user: { select: OMR_AUTH_USER_SELECT },
                      },
                  })
                : Promise.resolve([]),
        ]);

        let targetSchool: any = null;

        if (group) {
            if (!cleanCampusId) {
                return NextResponse.json(
                    {
                        error: "Please select your campus before signing in.",
                        code: "CAMPUS_REQUIRED",
                    },
                    { status: 400 }
                );
            }
            const matchedCampus = group.campuses.find((c: any) => c.id === cleanCampusId);
            if (!matchedCampus) {
                return NextResponse.json(
                    {
                        error: "The selected campus is not available. Please choose your campus again.",
                        code: "CAMPUS_INVALID",
                    },
                    { status: 400 }
                );
            }
            targetSchool = matchedCampus;
        } else {
            targetSchool = schoolDirect;
            if (!targetSchool) {
                return NextResponse.json({ error: "School not found." }, { status: 404 });
            }
            if (targetSchool.status === "SUSPENDED") {
                return NextResponse.json(
                    { error: "This school portal is currently suspended." },
                    { status: 403 }
                );
            }
        }

        const EXAMINER_ONLY_MSG =
            "Access denied: Only Authorized Examiners can sign in to the OMR Mobile App. School Administrators and Directors should sign in on the Web Portal.";

        let user: any = null;
        if (isEmail) {
            if (emailUser && emailUser.schoolId === targetSchool.id) {
                user = emailUser;
            }
        } else {
            const prof = examinerMatches.find(
                (p: any) => p.schoolId === targetSchool.id && p.user
            );
            if (prof) {
                user = {
                    ...prof.user,
                    examinerProfile: {
                        id: prof.id,
                        schoolId: prof.schoolId,
                        examinerCode: prof.examinerCode,
                    },
                };
            }
        }

        if (!user) {
            const groupId = group?.id || targetSchool?.group?.id || null;
            const campusIdSet = group
                ? new Set(group.campuses.map((c: any) => c.id))
                : new Set([targetSchool.id]);
            const isNonExaminerInTenant =
                isEmail &&
                emailUser &&
                (emailUser.role === "SUPERADMIN" ||
                    (groupId && emailUser.directorProfile?.groupId === groupId) ||
                    (emailUser.schoolId && campusIdSet.has(emailUser.schoolId) && emailUser.role !== "EXAMINER"));

            if (isNonExaminerInTenant) {
                return NextResponse.json(
                    { error: EXAMINER_ONLY_MSG, code: "EXAMINER_ONLY" },
                    { status: 403 }
                );
            }
            return NextResponse.json(
                { error: "No examiner account matched that email or ID for this school." },
                { status: 401 }
            );
        }

        if (user.role !== "EXAMINER") {
            return NextResponse.json(
                { error: EXAMINER_ONLY_MSG, code: "EXAMINER_ONLY" },
                { status: 403 }
            );
        }

        if (user.isActive === false) {
            return NextResponse.json(
                { error: "This examiner account has been disabled by an administrator." },
                { status: 403 }
            );
        }

        const storedHash = user.hashedPassword;
        if (!storedHash || !(await bcrypt.compare(cleanPassword, storedHash))) {
            return NextResponse.json(
                { error: "Incorrect password. Please try again." },
                { status: 401 }
            );
        }

        // Non-blocking audit update so login response is never delayed by extra DB round-trip
        (prisma as any).user
            .update({
                where: { id: user.id },
                data: { lastLoginAt: new Date() },
            })
            .catch(() => null);

        const resolvedCode = user.examinerProfile?.examinerCode || "EXAMINER";
        const schoolLogoUrl =
            targetSchool.logoUrl || group?.logoUrl || targetSchool.group?.logoUrl || null;

        const token = signOmrSessionToken({
            sub: user.id,
            examinerProfileId: user.examinerProfile?.id || null,
            schoolId: targetSchool.id,
            role: user.role,
        });

        return NextResponse.json({
            token,
            examiner: {
                id: user.examinerProfile?.id || user.id,
                userId: user.id,
                name: user.name || cleanIdentifier,
                email: user.email,
                examinerCode: resolvedCode,
                role: user.role,
                schoolName: targetSchool.name,
                schoolId: targetSchool.id,
                campusName: targetSchool.campusName || null,
                schoolLogoUrl,
            },
        });
    } catch (error) {
        console.error("[Web OMR Auth] Error:", error);
        return NextResponse.json(
            { error: "Server error during examiner login." },
            { status: 500 }
        );
    }
}
