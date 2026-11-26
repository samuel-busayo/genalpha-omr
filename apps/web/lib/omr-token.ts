import crypto from "crypto";
import { getServerSession } from "next-auth/next";
import { prisma } from "@/lib/db";
import { authOptions } from "@/lib/auth";

export interface OmrSessionClaims {
    sub: string;
    examinerProfileId: string | null;
    schoolId: string | null;
    groupId?: string | null;
    role: string;
    purpose?: string;
    iat: number;
    exp: number;
}

export interface VerifiedOmrRequestContext {
    claims: OmrSessionClaims;
    user: {
        id: string;
        name: string;
        email: string;
        role: string;
        schoolId: string;
        examinerProfileId: string | null;
        assignedExamIds: string[];
    };
}

export interface VerifiedPortalApiContext {
    user: {
        id: string;
        name: string;
        email: string;
        role: "EXAMINER" | "ADMIN" | "DIRECTOR" | "SUPERADMIN";
        schoolId: string | null;
        groupId: string | null;
        examinerProfileId: string | null;
        assignedExamIds: string[];
        subdomain: string | null;
    };
    /** Resolved target campus ID for this request (equals user.schoolId for Admin/Examiner, or active campus for Director). */
    activeSchoolId: string | null;
}

export function getOmrAuthSecret(): string {
    const secret =
        process.env.OMR_APP_AUTH_SECRET?.trim() ||
        process.env.NEXTAUTH_SECRET?.trim() ||
        process.env.INTERNAL_API_SECRET?.trim();
    if (secret) return secret;

    if (process.env.NODE_ENV === "production") {
        throw new Error(
            "Security configuration error: OMR_APP_AUTH_SECRET or NEXTAUTH_SECRET must be set in production."
        );
    }
    return "genalpha-omr-dev-session-secret";
}

function toBase64Url(input: string | Buffer): string {
    return Buffer.from(input)
        .toString("base64")
        .replace(/=/g, "")
        .replace(/\+/g, "-")
        .replace(/\//g, "_");
}

function fromBase64Url(input: string): Buffer {
    const padded =
        input.replace(/-/g, "+").replace(/_/g, "/") +
        "=".repeat((4 - (input.length % 4)) % 4);
    return Buffer.from(padded, "base64");
}

export function signOmrSessionToken(
    claims: Omit<OmrSessionClaims, "iat" | "exp">,
    ttlSeconds: number = 30 * 24 * 60 * 60
): string {
    const now = Math.floor(Date.now() / 1000);
    const fullClaims: OmrSessionClaims = {
        ...claims,
        iat: now,
        exp: now + ttlSeconds,
    };

    const header = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = toBase64Url(JSON.stringify(fullClaims));
    const signingInput = `${header}.${payload}`;
    const sig = toBase64Url(
        crypto.createHmac("sha256", getOmrAuthSecret()).update(signingInput).digest()
    );
    return `${signingInput}.${sig}`;
}

export function signPortalHandoffToken(claims: {
    sub: string;
    schoolId: string | null;
    groupId: string | null;
    role: string;
}): string {
    return signOmrSessionToken(
        {
            sub: claims.sub,
            examinerProfileId: null,
            schoolId: claims.schoolId,
            groupId: claims.groupId,
            role: claims.role,
            purpose: "PORTAL_HANDOFF",
        },
        90
    );
}

export function verifyOmrSessionToken(
    rawAuthHeader?: string | null
): OmrSessionClaims | null {
    const headerVal = String(rawAuthHeader || "").trim();
    if (!headerVal) return null;
    const token = headerVal.toLowerCase().startsWith("bearer ")
        ? headerVal.slice(7).trim()
        : headerVal;

    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [encodedHeader, encodedPayload, encodedSig] = parts;
    if (!encodedHeader || !encodedPayload || !encodedSig) return null;

    try {
        const expectedSig = crypto
            .createHmac("sha256", getOmrAuthSecret())
            .update(`${encodedHeader}.${encodedPayload}`)
            .digest();
        const actualSig = fromBase64Url(encodedSig);
        if (
            actualSig.length !== expectedSig.length ||
            !crypto.timingSafeEqual(actualSig, expectedSig)
        ) {
            return null;
        }

        const parsed = JSON.parse(
            fromBase64Url(encodedPayload).toString("utf8")
        ) as OmrSessionClaims;
        const now = Math.floor(Date.now() / 1000);
        if (!parsed?.sub || !parsed?.exp || parsed.exp < now) {
            return null;
        }
        const roleUpper = String(parsed.role || "").toUpperCase();
        if (
            !parsed.schoolId &&
            roleUpper !== "DIRECTOR" &&
            roleUpper !== "SUPERADMIN" &&
            parsed.purpose !== "PORTAL_HANDOFF"
        ) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

export function verifyPortalHandoffToken(token: string): OmrSessionClaims | null {
    const claims = verifyOmrSessionToken(token);
    if (!claims || claims.purpose !== "PORTAL_HANDOFF") return null;
    return claims;
}

/**
 * Examiner-scoped OMR sync authentication (used by offline scan ingest & exam package sync).
 */
export async function authenticateOmrRequest(
    req: Request,
    expectedSchoolId?: string
): Promise<
    | { ok: true; context: VerifiedOmrRequestContext }
    | { ok: false; status: number; error: string }
> {
    const rawToken =
        req.headers.get("authorization") || req.headers.get("x-omr-token");
    const claims = verifyOmrSessionToken(rawToken);
    if (!claims || claims.purpose === "PORTAL_HANDOFF") {
        return {
            ok: false,
            status: 401,
            error: "Authentication required or session expired. Please sign in again.",
        };
    }

    if (expectedSchoolId && claims.schoolId !== expectedSchoolId) {
        return {
            ok: false,
            status: 403,
            error: "Forbidden: token does not belong to the requested campus.",
        };
    }

    const user = await (prisma as any).user.findUnique({
        where: { id: claims.sub },
        select: {
            id: true,
            name: true,
            email: true,
            role: true,
            schoolId: true,
            isActive: true,
            school: { select: { id: true, status: true } },
            examinerProfile: { select: { id: true, assignedExamIds: true } },
        },
    });

    if (!user || !user.isActive) {
        return { ok: false, status: 403, error: "Examiner account is inactive or unauthorized." };
    }

    if (user.role !== "EXAMINER") {
        return {
            ok: false,
            status: 403,
            error: "Access denied: Only Authorized Examiners can use OMR scan sync.",
        };
    }

    if (!user.school || user.school.id !== claims.schoolId || user.school.status === "SUSPENDED") {
        return {
            ok: false,
            status: 403,
            error: "This school portal is currently suspended or unavailable.",
        };
    }

    return {
        ok: true,
        context: {
            claims,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                schoolId: user.schoolId,
                examinerProfileId: user.examinerProfile?.id || claims.examinerProfileId || null,
                assignedExamIds: Array.isArray(user.examinerProfile?.assignedExamIds)
                    ? user.examinerProfile.assignedExamIds
                    : [],
            },
        },
    };
}

/**
 * Multi-role dual authentication helper for unified in-app & web portal APIs.
 * Accepts either a signed `Authorization: Bearer <omrToken>` header or NextAuth session cookie.
 */
export async function authenticatePortalApiRequest(
    req: Request,
    allowedRoles: Array<"EXAMINER" | "ADMIN" | "DIRECTOR" | "SUPERADMIN">,
    requestedSchoolId?: string
): Promise<
    | { ok: true; context: VerifiedPortalApiContext }
    | { ok: false; status: number; error: string }
> {
    const rawToken =
        req.headers.get("authorization") || req.headers.get("x-omr-token");
    const claims = rawToken ? verifyOmrSessionToken(rawToken) : null;

    let userId: string | null = null;
    if (claims && claims.purpose !== "PORTAL_HANDOFF") {
        userId = claims.sub;
    } else if (!rawToken) {
        const session = await getServerSession(authOptions).catch(() => null);
        userId = (session?.user as any)?.id || null;
    }

    if (!userId) {
        return {
            ok: false,
            status: 401,
            error: "Authentication required or session expired. Please sign in again.",
        };
    }

    const user = await (prisma as any).user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            name: true,
            email: true,
            role: true,
            schoolId: true,
            isActive: true,
            school: {
                select: {
                    id: true,
                    subdomain: true,
                    status: true,
                    groupId: true,
                    group: { select: { subdomain: true, status: true } },
                },
            },
            adminProfile: { select: { isApproved: true } },
            directorProfile: {
                select: {
                    groupId: true,
                    group: { select: { subdomain: true, status: true } },
                },
            },
            examinerProfile: { select: { id: true, assignedExamIds: true } },
        },
    });

    if (!user || user.isActive === false) {
        return { ok: false, status: 403, error: "Account is inactive or unavailable." };
    }

    const roleUpper = String(user.role || "").toUpperCase() as
        | "EXAMINER"
        | "ADMIN"
        | "DIRECTOR"
        | "SUPERADMIN";
    if (!allowedRoles.includes(roleUpper)) {
        return {
            ok: false,
            status: 403,
            error: `Forbidden: Requires ${allowedRoles.join(" or ")} access.`,
        };
    }

    const cleanRequestedSchoolId = String(
        requestedSchoolId || req.headers.get("x-omr-campus-id") || ""
    ).trim();

    if (roleUpper === "ADMIN") {
        if (user.adminProfile && user.adminProfile.isApproved === false) {
            return {
                ok: false,
                status: 403,
                error: "Your administrator account is awaiting School Director approval.",
            };
        }
        if (!user.school || user.school.status === "SUSPENDED") {
            return {
                ok: false,
                status: 403,
                error: "This school portal is currently suspended or unavailable.",
            };
        }
        if (cleanRequestedSchoolId && cleanRequestedSchoolId !== user.school.id) {
            return {
                ok: false,
                status: 403,
                error: "Forbidden: Administrator cannot access another campus.",
            };
        }
        return {
            ok: true,
            context: {
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: roleUpper,
                    schoolId: user.school.id,
                    groupId: user.school.groupId || null,
                    examinerProfileId: null,
                    assignedExamIds: [],
                    subdomain: user.school.group?.subdomain || user.school.subdomain || null,
                },
                activeSchoolId: user.school.id,
            },
        };
    }

    if (roleUpper === "DIRECTOR") {
        const groupId = user.directorProfile?.groupId || null;
        if (!groupId || user.directorProfile?.group?.status === "SUSPENDED") {
            return {
                ok: false,
                status: 403,
                error: "School Group portal is unavailable or suspended.",
            };
        }

        let activeSchoolId: string | null = null;
        if (cleanRequestedSchoolId) {
            const campus = await (prisma as any).school.findFirst({
                where: { id: cleanRequestedSchoolId, groupId },
                select: { id: true },
            });
            if (!campus) {
                return {
                    ok: false,
                    status: 403,
                    error: "Selected campus does not belong to this School Group.",
                };
            }
            activeSchoolId = campus.id;
        }

        return {
            ok: true,
            context: {
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: roleUpper,
                    schoolId: null,
                    groupId,
                    examinerProfileId: null,
                    assignedExamIds: [],
                    subdomain: user.directorProfile?.group?.subdomain || null,
                },
                activeSchoolId,
            },
        };
    }

    if (roleUpper === "EXAMINER") {
        if (!user.school || user.school.status === "SUSPENDED") {
            return {
                ok: false,
                status: 403,
                error: "This school portal is currently suspended or unavailable.",
            };
        }
        if (cleanRequestedSchoolId && cleanRequestedSchoolId !== user.school.id) {
            return {
                ok: false,
                status: 403,
                error: "Forbidden: Examiner belongs to another campus.",
            };
        }
        return {
            ok: true,
            context: {
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: roleUpper,
                    schoolId: user.school.id,
                    groupId: user.school.groupId || null,
                    examinerProfileId: user.examinerProfile?.id || null,
                    assignedExamIds: Array.isArray(user.examinerProfile?.assignedExamIds)
                        ? user.examinerProfile.assignedExamIds
                        : [],
                    subdomain: user.school.group?.subdomain || user.school.subdomain || null,
                },
                activeSchoolId: user.school.id,
            },
        };
    }

    return {
        ok: true,
        context: {
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: roleUpper,
                schoolId: cleanRequestedSchoolId || user.schoolId || null,
                groupId: null,
                examinerProfileId: null,
                assignedExamIds: [],
                subdomain: null,
            },
            activeSchoolId: cleanRequestedSchoolId || user.schoolId || null,
        },
    };
}
