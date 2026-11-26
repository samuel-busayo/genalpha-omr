import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import { normalizeHexBrandColor, requireCampusPortalAuth } from "@/lib/omr-portal-helpers";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;

        const school = await db.school.findUnique({
            where: { id: auth.schoolId },
            include: { group: { select: { name: true, subdomain: true, logoUrl: true } } },
        });
        if (!school) return omrJson({ error: "School not found." }, { status: 404 });

        return omrJson({
            success: true,
            school: {
                id: school.id,
                name: school.name,
                campusName: school.campusName,
                subdomain: school.group?.subdomain || school.subdomain,
                email: school.email,
                phone: school.phone,
                address: school.address,
                slogan: school.slogan,
                logoUrl: school.logoUrl || school.group?.logoUrl || null,
                themePrimary: school.themePrimary,
                themeSecondary: school.themeSecondary,
                status: school.status,
                isGroupMember: Boolean(school.groupId),
            },
        });
    } catch (error) {
        return omrJson({ error: "Failed to load school settings." }, { status: 500 });
    }
}

export async function PATCH(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;

        const body = await req.json();
        const email = body?.email !== undefined ? String(body.email || "").trim() || null : undefined;
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return omrJson({ error: "Please enter a valid school email address." }, { status: 400 });
        }

        const updateData: Record<string, any> = {};
        if (body?.name !== undefined && String(body.name).trim()) {
            updateData.name = String(body.name).trim();
        }
        if (body?.campusName !== undefined) {
            updateData.campusName = String(body.campusName || "").trim() || null;
        }
        if (body?.address !== undefined) updateData.address = String(body.address || "").trim() || null;
        if (body?.phone !== undefined) updateData.phone = String(body.phone || "").trim() || null;
        if (body?.slogan !== undefined) updateData.slogan = String(body.slogan || "").trim() || null;
        if (email !== undefined) updateData.email = email;
        if (body?.logoUrl !== undefined) updateData.logoUrl = String(body.logoUrl || "").trim() || null;

        const primary = normalizeHexBrandColor(body?.themePrimary);
        const secondary = normalizeHexBrandColor(body?.themeSecondary);
        if (primary) updateData.themePrimary = primary;
        if (secondary) updateData.themeSecondary = secondary;

        const updated = await db.school.update({
            where: { id: auth.schoolId },
            data: updateData,
            select: {
                id: true,
                name: true,
                campusName: true,
                address: true,
                email: true,
                phone: true,
                slogan: true,
                logoUrl: true,
                themePrimary: true,
                themeSecondary: true,
            },
        });

        return omrJson({ success: true, school: updated });
    } catch (error) {
        console.error("[Admin Settings PATCH] Error:", error);
        return omrJson({ error: "Failed to update school settings." }, { status: 500 });
    }
}

