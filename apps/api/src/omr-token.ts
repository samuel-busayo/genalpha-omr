import crypto from "crypto";
import type { Request } from "express";
import { prisma } from "@repo/db";

export interface OmrSessionClaims {
    sub: string;
    examinerProfileId: string | null;
    schoolId: string;
    role: string;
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

function getOmrAuthSecret(): string {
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
    const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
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

export function verifyOmrSessionToken(rawAuthHeader?: string | null): OmrSessionClaims | null {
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

        const parsed = JSON.parse(fromBase64Url(encodedPayload).toString("utf8")) as OmrSessionClaims;
        const now = Math.floor(Date.now() / 1000);
        if (!parsed?.sub || !parsed?.schoolId || !parsed?.exp || parsed.exp < now) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

export async function authenticateOmrExpressRequest(
    req: Request,
    expectedSchoolId?: string
): Promise<
    | { ok: true; context: VerifiedOmrRequestContext }
    | { ok: false; status: number; error: string }
> {
    const rawToken =
        req.headers.authorization ||
        (Array.isArray(req.headers["x-omr-token"])
            ? req.headers["x-omr-token"][0]
            : req.headers["x-omr-token"]);
    const claims = verifyOmrSessionToken(rawToken);
    if (!claims) {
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
            error: "Access denied: Only Authorized Examiners can use the OMR Mobile App.",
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

