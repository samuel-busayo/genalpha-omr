import { authenticatePortalApiRequest, type VerifiedPortalApiContext } from "@/lib/omr-token";
import { omrJson } from "@/lib/omr-cors";

export function countConfiguredAnswerKeyQuestions(
    answerKey: unknown,
    totalQuestions: number
): number {
    if (!answerKey || typeof answerKey !== "object") return 0;
    const record = answerKey as Record<string, unknown>;
    let configured = 0;
    for (let q = 1; q <= totalQuestions; q++) {
        const val = record[String(q)];
        if (Array.isArray(val) && val.length > 0) {
            configured += 1;
        }
    }
    return configured;
}

export async function requireCampusPortalAuth(
    req: Request,
    allowedRoles: Array<"EXAMINER" | "ADMIN" | "DIRECTOR" | "SUPERADMIN">,
    explicitCampusId?: string
): Promise<
    | { ok: true; context: VerifiedPortalApiContext; schoolId: string }
    | { ok: false; response: ReturnType<typeof omrJson> }
> {
    const urlCampusId = new URL(req.url).searchParams.get("campusId") || undefined;
    const auth = await authenticatePortalApiRequest(
        req,
        allowedRoles,
        explicitCampusId || urlCampusId
    );
    if (!auth.ok) {
        return {
            ok: false,
            response: omrJson({ error: auth.error }, { status: auth.status }),
        };
    }
    const schoolId = auth.context.activeSchoolId || auth.context.user.schoolId;
    if (!schoolId) {
        return {
            ok: false,
            response: omrJson(
                { error: "Please select an active campus first." },
                { status: 400 }
            ),
        };
    }
    return { ok: true, context: auth.context, schoolId };
}

export function normalizeHexBrandColor(value: unknown): string | undefined {
    const clean = String(value || "").trim();
    if (!clean) return undefined;
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean;
    if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
        return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
    }
    return undefined;
}

