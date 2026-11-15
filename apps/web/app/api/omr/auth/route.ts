import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { signOmrSessionToken } from "@/lib/omr-token";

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

        const rawSub = String(subdomain || "").trim().toLowerCase();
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

        const group = await (prisma as any).schoolGroup.findFirst({
            where: { subdomain: { equals: cleanSubdomain, mode: "insensitive" } },
            select: {
                id: true,
                name: true,
                campuses: {
                    where: { status: "ACTIVE" },
                    select: { id: true, name: true, campusName: true },
                },
            },
        });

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
            targetSchool = await (prisma as any).school.findFirst({
                where: { subdomain: { equals: cleanSubdomain, mode: "insensitive" } },
                select: { id: true, name: true, campusName: true, status: true },
            });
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

        let user = await (prisma as any).user.findFirst({
            where: {
                schoolId: targetSchool.id,
                email: { equals: cleanIdentifier, mode: "insensitive" },
                role: { in: ["EXAMINER", "ADMIN"] },
            },
            include: {
                examinerProfile: true,
            },
        });

        if (!user) {
            const examinerProf = await (prisma as any).examinerProfile.findFirst({
                where: {
                    schoolId: targetSchool.id,
                    examinerCode: { equals: cleanIdentifier, mode: "insensitive" },
                },
                include: { user: true },
            });
            if (examinerProf?.user) {
                user = {
                    ...examinerProf.user,
                    examinerProfile: examinerProf,
                };
            }
        }

        if (!user) {
            return NextResponse.json(
                { error: "Invalid Examiner Email / Code for the selected school or campus." },
                { status: 401 }
            );
        }

        if (user.isActive === false) {
            return NextResponse.json(
                { error: "This examiner account has been disabled by an administrator." },
                { status: 403 }
            );
        }

        const storedHash = user.passwordHash || user.hashedPassword;
        if (!storedHash || !(await bcrypt.compare(cleanPassword, storedHash))) {
            return NextResponse.json(
                { error: "Incorrect password. Please try again." },
                { status: 401 }
            );
        }

        await (prisma as any).user
            .update({
                where: { id: user.id },
                data: { lastLoginAt: new Date() },
            })
            .catch(() => null);

        const resolvedCode =
            user.examinerProfile?.examinerCode ||
            (user.role === "ADMIN" ? "CAMPUS-ADMIN" : "EXAMINER");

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

