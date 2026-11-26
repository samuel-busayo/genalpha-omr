import { prisma as db } from "@/lib/db";
import { authenticatePortalApiRequest } from "@/lib/omr-token";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import { normalizeHexBrandColor } from "@/lib/omr-portal-helpers";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await authenticatePortalApiRequest(req, ["DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return omrJson({ error: auth.error }, { status: auth.status });

        const groupId = auth.context.user.groupId;
        if (!groupId) return omrJson({ error: "Group ID missing." }, { status: 400 });

        const group = await db.schoolGroup.findUnique({ where: { id: groupId } });
        if (!group) return omrJson({ error: "School Group not found." }, { status: 404 });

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
        });
    } catch (error) {
        return omrJson({ error: "Failed to load group settings." }, { status: 500 });
    }
}

export async function PATCH(req: Request) {
    try {
        const auth = await authenticatePortalApiRequest(req, ["DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return omrJson({ error: auth.error }, { status: auth.status });

        const groupId = auth.context.user.groupId;
        if (!groupId) return omrJson({ error: "Group ID missing." }, { status: 400 });

        const body = await req.json();
        const name = String(body?.name || "").trim();
        const email = body?.email !== undefined ? String(body.email || "").trim() || null : undefined;
        const themePrimary = normalizeHexBrandColor(body?.themePrimary);
        const themeSecondary = normalizeHexBrandColor(body?.themeSecondary);
        const logoUrl = body?.logoUrl !== undefined ? String(body.logoUrl || "").trim() || null : undefined;

        if (!name) return omrJson({ error: "Institution name cannot be blank." }, { status: 400 });

        await db.$transaction(async (tx) => {
            await tx.schoolGroup.update({
                where: { id: groupId },
                data: {
                    name,
                    ...(email !== undefined ? { email } : {}),
                    ...(themePrimary ? { themePrimary } : {}),
                    ...(themeSecondary ? { themeSecondary } : {}),
                    ...(logoUrl !== undefined ? { logoUrl } : {}),
                },
            });

            await tx.school.updateMany({
                where: { groupId },
                data: {
                    name,
                    ...(themePrimary ? { themePrimary } : {}),
                    ...(themeSecondary ? { themeSecondary } : {}),
                    ...(logoUrl !== undefined ? { logoUrl } : {}),
                },
            });
        });

        return omrJson({ success: true, name, themePrimary, themeSecondary, logoUrl });
    } catch (error) {
        console.error("[Director Settings PATCH] Error:", error);
        return omrJson({ error: "Failed to save group settings." }, { status: 500 });
    }
}

