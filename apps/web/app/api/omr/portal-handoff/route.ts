import { NextRequest, NextResponse } from "next/server";
import { encode } from "next-auth/jwt";
import { prisma } from "@/lib/db";
import { authOptions } from "@/lib/auth";
import {
    authenticatePortalApiRequest,
    signPortalHandoffToken,
    verifyPortalHandoffToken,
} from "@/lib/omr-token";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";

export async function OPTIONS() {
    return omrOptionsResponse();
}

function sanitizeNextPath(rawPath: string | null | undefined, role: string): string {
    const clean = String(rawPath || "").trim();
    if (clean && clean.startsWith("/") && !clean.startsWith("//") && !clean.includes("\\")) {
        return clean;
    }
    if (role === "DIRECTOR") return "/director";
    if (role === "ADMIN") return "/admin";
    if (role === "EXAMINER") return "/examiner";
    if (role === "SUPERADMIN") return "/super";
    return "/login";
}

function resolveTenantOrigin(req: NextRequest, subdomain: string | null): string {
    const protoHeader = (req.headers.get("x-forwarded-proto") || "").split(",")[0]?.trim();
    const hostHeader = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").trim();
    const urlObj = new URL(req.url);
    const isLocal = hostHeader.includes("localhost") || hostHeader.startsWith("127.");
    const protocol = protoHeader || (isLocal ? "http:" : urlObj.protocol);
    const normalizedProto = protocol.endsWith(":") ? protocol.slice(0, -1) : protocol;

    if (isLocal) {
        const port = hostHeader.includes(":") ? `:${hostHeader.split(":")[1]}` : ":3000";
        return subdomain
            ? `${normalizedProto}://${subdomain}.localhost${port}`
            : `${normalizedProto}://localhost${port}`;
    }

    const rootDomain = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "omrtech.app")
        .replace(/^https?:\/\//i, "")
        .replace(/^www\./i, "")
        .split("/")[0]!;

    return subdomain
        ? `https://${subdomain}.${rootDomain}`
        : `https://www.${rootDomain}`;
}

/**
 * POST /api/omr/portal-handoff
 * Authenticated app client calls this with Bearer token to obtain a 90s single-use
 * URL that silently establishes a NextAuth session inside the app's Built-In Browser.
 */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const requestedCampusId = String(body?.campusId || "").trim() || undefined;
        const auth = await authenticatePortalApiRequest(
            req,
            ["EXAMINER", "ADMIN", "DIRECTOR", "SUPERADMIN"],
            requestedCampusId
        );
        if (!auth.ok) {
            return omrJson({ error: auth.error }, { status: auth.status });
        }

        const nextPath = sanitizeNextPath(body?.nextPath, auth.context.user.role);
        const handoffToken = signPortalHandoffToken({
            sub: auth.context.user.id,
            schoolId: auth.context.activeSchoolId || auth.context.user.schoolId,
            groupId: auth.context.user.groupId,
            role: auth.context.user.role,
        });

        const origin = resolveTenantOrigin(req, auth.context.user.subdomain);
        const handoffUrl = `${origin}/api/omr/portal-handoff?token=${encodeURIComponent(
            handoffToken
        )}&next=${encodeURIComponent(nextPath)}`;

        return omrJson({
            handoffUrl,
            token: handoffToken,
            expiresInSeconds: 90,
            nextPath,
        });
    } catch (error) {
        console.error("[Portal Handoff POST] Error:", error);
        return omrJson({ error: "Failed to prepare in-app browser session." }, { status: 500 });
    }
}

/**
 * GET /api/omr/portal-handoff?token=...&next=/admin
 * Consumed directly inside the app's Built-In Browser WebView to mint the NextAuth JWT
 * cookie on the school domain and redirect cleanly into the portal page.
 */
export async function GET(req: NextRequest) {
    const url = new URL(req.url);
    const token = url.searchParams.get("token") || "";
    const rawNext = url.searchParams.get("next") || "";

    const origin = `${url.protocol}//${url.host}`;
    const claims = verifyPortalHandoffToken(token);
    if (!claims) {
        return NextResponse.redirect(`${origin}/login?error=SessionHandoffExpired`);
    }

    try {
        const user = await (prisma as any).user.findUnique({
            where: { id: claims.sub },
            select: {
                id: true,
                name: true,
                email: true,
                role: true,
                schoolId: true,
                isActive: true,
                adminProfile: { select: { isApproved: true } },
                directorProfile: { select: { groupId: true, group: { select: { status: true } } } },
                school: { select: { id: true, status: true, groupId: true } },
            },
        });

        if (!user || user.isActive === false) {
            return NextResponse.redirect(`${origin}/login?error=AccountInactive`);
        }

        const roleUpper = String(user.role || "").toUpperCase();
        if (roleUpper === "ADMIN") {
            if (user.adminProfile && user.adminProfile.isApproved === false) {
                return NextResponse.redirect(`${origin}/login?error=PendingDirectorApproval`);
            }
            if (!user.school || user.school.status === "SUSPENDED") {
                return NextResponse.redirect(`${origin}/login?error=PortalSuspended`);
            }
        } else if (roleUpper === "DIRECTOR") {
            if (!user.directorProfile?.groupId || user.directorProfile.group?.status === "SUSPENDED") {
                return NextResponse.redirect(`${origin}/login?error=GroupPortalUnavailable`);
            }
        } else if (roleUpper === "EXAMINER") {
            if (!user.school || user.school.status === "SUSPENDED") {
                return NextResponse.redirect(`${origin}/login?error=PortalSuspended`);
            }
        }

        const secret = authOptions.secret;
        if (!secret) {
            return NextResponse.redirect(`${origin}/login?error=AuthConfigurationError`);
        }

        const groupId = user.directorProfile?.groupId ?? user.school?.groupId ?? null;
        const maxAge = 30 * 24 * 60 * 60;
        const jwtValue = await encode({
            token: {
                name: user.name,
                email: user.email,
                sub: user.id,
                id: user.id,
                role: roleUpper,
                schoolId: user.schoolId ?? null,
                groupId,
            },
            secret,
            maxAge,
        });

        const nextPath = sanitizeNextPath(rawNext, roleUpper);
        const res = NextResponse.redirect(`${origin}${nextPath}`);

        const forwardedProto = req.headers.get("x-forwarded-proto") || "";
        const isSecure = forwardedProto.includes("https") || url.protocol === "https:";
        const cookieName = isSecure
            ? "__Secure-next-auth.session-token"
            : "next-auth.session-token";

        res.cookies.set(cookieName, jwtValue, {
            httpOnly: true,
            sameSite: "lax",
            path: "/",
            secure: isSecure,
            maxAge,
        });

        return res;
    } catch (error) {
        console.error("[Portal Handoff GET] Error:", error);
        return NextResponse.redirect(`${origin}/login?error=HandoffFailed`);
    }
}

