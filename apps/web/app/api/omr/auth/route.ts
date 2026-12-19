import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import { signOmrSessionToken, verifyOmrSessionToken } from "@/lib/omr-token";
import { resolveEffectiveSchoolBranding } from "@/lib/tenant";

export async function OPTIONS() {
    return omrOptionsResponse();
}

/**
 * Lightweight session-token check for instant saved-account resume without
 * triggering full portal overview queries.
 */
export async function GET(req: Request) {
    try {
        const rawToken =
            req.headers.get("authorization") || req.headers.get("x-omr-token");
        const claims = verifyOmrSessionToken(rawToken);
        if (!claims || claims.purpose === "PORTAL_HANDOFF") {
            return omrJson(
                { valid: false, error: "Session expired. Please sign in again." },
                { status: 401 }
            );
        }

        const user = await (prisma as any).user.findUnique({
            where: { id: claims.sub },
            select: {
                id: true,
                role: true,
                isActive: true,
                school: {
                    select: {
                        id: true,
                        name: true,
                        campusName: true,
                        status: true,
                        logoUrl: true,
                        themePrimary: true,
                        themeSecondary: true,
                        group: {
                            select: {
                                id: true,
                                name: true,
                                logoUrl: true,
                                themePrimary: true,
                                themeSecondary: true,
                            },
                        },
                    },
                },
                directorProfile: {
                    select: {
                        group: {
                            select: {
                                id: true,
                                name: true,
                                logoUrl: true,
                                themePrimary: true,
                                themeSecondary: true,
                            },
                        },
                    },
                },
            },
        });
        if (!user || user.isActive === false) {
            return omrJson(
                { valid: false, error: "Account is inactive or unavailable." },
                { status: 403 }
            );
        }

        const roleUpper = String(user.role || "").toUpperCase();
        if (roleUpper !== "DIRECTOR" && roleUpper !== "SUPERADMIN") {
            if (!user.school || user.school.status === "SUSPENDED") {
                return omrJson(
                    { valid: false, error: "This school portal is currently unavailable." },
                    { status: 403 }
                );
            }
        }

        const dirGroup = roleUpper === "DIRECTOR" ? user.directorProfile?.group : null;
        const branding =
            roleUpper === "DIRECTOR"
                ? {
                    logoUrl: dirGroup?.logoUrl || null,
                    themePrimary: dirGroup?.themePrimary || null,
                    themeSecondary: dirGroup?.themeSecondary || null,
                }
                : resolveEffectiveSchoolBranding(user.school, user.school?.group);

        return omrJson({
            valid: true,
            userId: user.id,
            role: roleUpper,
            schoolId: claims.schoolId || user.school?.id || null,
            schoolName:
                roleUpper === "DIRECTOR"
                    ? dirGroup?.name || null
                    : user.school?.name || null,
            campusName:
                roleUpper === "DIRECTOR"
                    ? "Executive Network"
                    : user.school?.campusName || null,
            schoolLogoUrl: branding.logoUrl,
            themePrimary: branding.themePrimary,
            themeSecondary: branding.themeSecondary,
        });
    } catch {
        return omrJson({ valid: false, error: "Could not verify session." }, { status: 500 });
    }
}

const OMR_AUTH_USER_SELECT = {
    id: true,
    name: true,
    email: true,
    role: true,
    schoolId: true,
    isActive: true,
    hashedPassword: true,
    adminProfile: { select: { isApproved: true, roleTitle: true } },
    directorProfile: { select: { id: true, groupId: true, roleTitle: true } },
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
            loginMode,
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
        const requestedMode = String(loginMode || "").trim().toUpperCase();

        if (!cleanSubdomain || !cleanIdentifier || !cleanPassword) {
            return NextResponse.json(
                { error: "School subdomain, Email or ID, and Password are required." },
                { status: 400 }
            );
        }

        const isEmail = cleanIdentifier.includes("@");

        const [group, schoolDirect, emailUser, examinerMatches] = await Promise.all([
            (prisma as any).schoolGroup.findFirst({
                where: { subdomain: { equals: cleanSubdomain, mode: "insensitive" } },
                select: {
                    id: true,
                    subdomain: true,
                    name: true,
                    status: true,
                    logoUrl: true,
                    themePrimary: true,
                    themeSecondary: true,
                    campuses: {
                        where: { status: "ACTIVE" },
                        orderBy: { createdAt: "asc" },
                        select: {
                            id: true,
                            subdomain: true,
                            name: true,
                            campusName: true,
                            themePrimary: true,
                            themeSecondary: true,
                        },
                    },
                },
            }),
            (prisma as any).school.findFirst({
                where: { subdomain: { equals: cleanSubdomain, mode: "insensitive" } },
                select: {
                    id: true,
                    subdomain: true,
                    name: true,
                    campusName: true,
                    status: true,
                    logoUrl: true,
                    themePrimary: true,
                    themeSecondary: true,
                    group: {
                        select: {
                            id: true,
                            subdomain: true,
                            name: true,
                            status: true,
                            logoUrl: true,
                            themePrimary: true,
                            themeSecondary: true,
                        },
                    },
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
        let user: any = null;

        if (group) {
            if (group.status === "SUSPENDED") {
                return NextResponse.json(
                    { error: "This school portal network is currently suspended." },
                    { status: 403 }
                );
            }

            const directorCandidate =
                isEmail &&
                    emailUser?.role === "DIRECTOR" &&
                    emailUser.directorProfile?.groupId === group.id
                    ? emailUser
                    : null;

            if (
                requestedMode === "DIRECTOR" ||
                (directorCandidate && requestedMode !== "CAMPUS" && !cleanCampusId)
            ) {
                user = directorCandidate;
                if (!user) {
                    return NextResponse.json(
                        { error: "Invalid School Director email or password for this school network." },
                        { status: 401 }
                    );
                }
            } else {
                // If user signs in by unique Email on a Multi-Campus group and didn't pick a campus,
                // infer their exact campus from emailUser.schoolId automatically.
                const inferredCampusId =
                    isEmail && emailUser?.schoolId
                        ? group.campuses.find((c: any) => c.id === emailUser.schoolId)?.id || ""
                        : "";

                const campusIdToUse =
                    cleanCampusId ||
                    inferredCampusId ||
                    (group.campuses.length === 1 ? group.campuses[0]?.id : "");

                if (!campusIdToUse) {
                    return NextResponse.json(
                        {
                            error:
                                directorCandidate
                                    ? 'This is a School Director account. Switch to "School Director" mode above to sign in.'
                                    : isEmail
                                        ? "No matching account found for that email on this school network."
                                        : "Please select your campus before signing in.",
                            code: directorCandidate
                                ? "DIRECTOR_MODE_REQUIRED"
                                : isEmail
                                    ? "ACCOUNT_NOT_FOUND"
                                    : "CAMPUS_REQUIRED",
                        },
                        { status: isEmail && !directorCandidate ? 401 : 400 }
                    );
                }

                const matchedCampus = group.campuses.find((c: any) => c.id === campusIdToUse);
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

                if (isEmail) {
                    user = emailUser && emailUser.schoolId === targetSchool.id ? emailUser : null;
                    if (!user && directorCandidate) {
                        return NextResponse.json(
                            {
                                error: 'This is a School Director account. Switch to "School Director" mode above to sign in.',
                                code: "DIRECTOR_MODE_REQUIRED",
                            },
                            { status: 400 }
                        );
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
            }
        } else {
            targetSchool = schoolDirect;
            if (!targetSchool) {
                return NextResponse.json({ error: "School not found." }, { status: 404 });
            }
            if (targetSchool.status === "SUSPENDED" || targetSchool.group?.status === "SUSPENDED") {
                return NextResponse.json(
                    { error: "This school portal is currently suspended." },
                    { status: 403 }
                );
            }

            const directGroupId = targetSchool.group?.id || null;
            if (
                isEmail &&
                directGroupId &&
                emailUser?.role === "DIRECTOR" &&
                emailUser.directorProfile?.groupId === directGroupId
            ) {
                user = emailUser;
            } else if (isEmail) {
                user = emailUser && emailUser.schoolId === targetSchool.id ? emailUser : null;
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
        }

        if (!user) {
            return NextResponse.json(
                { error: "No matching account found for that Email/ID and school." },
                { status: 401 }
            );
        }

        const roleUpper = String(user.role || "").toUpperCase();
        if (!["EXAMINER", "ADMIN", "DIRECTOR"].includes(roleUpper)) {
            return NextResponse.json(
                {
                    error: "Access denied: Only Examiners, School Admins, and Directors can sign in here.",
                },
                { status: 403 }
            );
        }

        if (user.isActive === false) {
            return NextResponse.json(
                { error: "This account has been deactivated by an administrator." },
                { status: 403 }
            );
        }

        if (roleUpper === "ADMIN" && user.adminProfile?.isApproved === false) {
            return NextResponse.json(
                { error: "Your administrator account is pending approval by the School Director." },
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

        (prisma as any).user
            .update({
                where: { id: user.id },
                data: { lastLoginAt: new Date() },
            })
            .catch(() => null);

        if (roleUpper === "DIRECTOR") {
            const directorGroup =
                group ||
                (await (prisma as any).schoolGroup.findUnique({
                    where: { id: user.directorProfile?.groupId || targetSchool?.group?.id },
                    select: {
                        id: true,
                        subdomain: true,
                        name: true,
                        logoUrl: true,
                        themePrimary: true,
                        themeSecondary: true,
                        campuses: {
                            where: { status: "ACTIVE" },
                            orderBy: { createdAt: "asc" },
                            select: { id: true, name: true, campusName: true, subdomain: true },
                        },
                    },
                }));

            const token = signOmrSessionToken({
                sub: user.id,
                examinerProfileId: null,
                schoolId: null,
                groupId: directorGroup?.id || user.directorProfile?.groupId || null,
                role: "DIRECTOR",
            });

            const profilePayload = {
                id: user.directorProfile?.id || user.id,
                userId: user.id,
                name: user.name || cleanIdentifier,
                email: user.email,
                examinerCode: "DIRECTOR",
                role: "DIRECTOR",
                schoolName: directorGroup?.name || targetSchool?.name || "School Network",
                schoolId: "",
                groupId: directorGroup?.id || null,
                groupName: directorGroup?.name || null,
                subdomain: directorGroup?.subdomain || cleanSubdomain,
                campusName: "Executive Network",
                schoolLogoUrl: directorGroup?.logoUrl || null,
                themePrimary: directorGroup?.themePrimary || null,
                themeSecondary: directorGroup?.themeSecondary || null,
                campuses: (directorGroup?.campuses || []).map((c: any) => ({
                    id: c.id,
                    name: c.name,
                    campusName: c.campusName || c.name,
                    subdomain: c.subdomain,
                })),
            };

            return NextResponse.json({
                token,
                user: profilePayload,
                examiner: profilePayload,
            });
        }

        const resolvedCode =
            roleUpper === "ADMIN"
                ? user.adminProfile?.roleTitle || "ADMIN"
                : user.examinerProfile?.examinerCode || "EXAMINER";
        const effectiveBranding = resolveEffectiveSchoolBranding(
            targetSchool,
            group || targetSchool.group || null
        );
        const schoolLogoUrl = effectiveBranding.logoUrl;
        const themePrimary = effectiveBranding.themePrimary;
        const themeSecondary = effectiveBranding.themeSecondary;

        const token = signOmrSessionToken({
            sub: user.id,
            examinerProfileId: user.examinerProfile?.id || null,
            schoolId: targetSchool.id,
            groupId: group?.id || targetSchool.group?.id || null,
            role: roleUpper,
        });

        const profilePayload = {
            id: user.examinerProfile?.id || user.id,
            userId: user.id,
            name: user.name || cleanIdentifier,
            email: user.email,
            examinerCode: resolvedCode,
            role: roleUpper,
            schoolName: targetSchool.name,
            schoolId: targetSchool.id,
            groupId: group?.id || targetSchool.group?.id || null,
            subdomain: group?.subdomain || targetSchool.group?.subdomain || targetSchool.subdomain || cleanSubdomain,
            campusName: targetSchool.campusName || null,
            schoolLogoUrl,
            themePrimary,
            themeSecondary,
        };

        return NextResponse.json({
            token,
            user: profilePayload,
            examiner: profilePayload,
        });
    } catch (error) {
        console.error("[Web OMR Auth] Error:", error);
        return NextResponse.json(
            { error: "Server error during login." },
            { status: 500 }
        );
    }
}
