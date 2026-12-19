import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import { normalizeHexBrandColor, requireCampusPortalAuth } from "@/lib/omr-portal-helpers";
import { resolveEffectiveSchoolBranding } from "@/lib/tenant";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;

        const school = await db.school.findUnique({
            where: { id: auth.schoolId },
            include: {
                group: {
                    select: {
                        name: true,
                        subdomain: true,
                        logoUrl: true,
                        themePrimary: true,
                        themeSecondary: true,
                    },
                },
            },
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
                ...resolveEffectiveSchoolBranding(school, school.group),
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

        const currentSchool = await db.school.findUnique({
            where: { id: auth.schoolId },
            select: { groupId: true },
        });
        const isGroupMember = Boolean(currentSchool?.groupId);

        const updateData: Record<string, any> = {};
        if (!isGroupMember && body?.name !== undefined && String(body.name).trim()) {
            updateData.name = String(body.name).trim();
        }
        if (body?.campusName !== undefined) {
            updateData.campusName = String(body.campusName || "").trim() || null;
        }
        if (body?.address !== undefined) updateData.address = String(body.address || "").trim() || null;
        if (body?.phone !== undefined) updateData.phone = String(body.phone || "").trim() || null;
        if (body?.slogan !== undefined) updateData.slogan = String(body.slogan || "").trim() || null;
        if (email !== undefined) updateData.email = email;
        if (!isGroupMember && body?.logoUrl !== undefined) {
            updateData.logoUrl = String(body.logoUrl || "").trim() || null;
        }

        const primary = !isGroupMember ? normalizeHexBrandColor(body?.themePrimary) : null;
        const secondary = !isGroupMember ? normalizeHexBrandColor(body?.themeSecondary) : null;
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
                group: {
                    select: {
                        logoUrl: true,
                        themePrimary: true,
                        themeSecondary: true,
                    },
                },
            },
        });

        const branding = resolveEffectiveSchoolBranding(updated, updated.group);
        return omrJson({
            success: true,
            school: {
                id: updated.id,
                name: updated.name,
                campusName: updated.campusName,
                address: updated.address,
                email: updated.email,
                phone: updated.phone,
                slogan: updated.slogan,
                ...branding,
            },
        });
    } catch (error) {
        console.error("[Admin Settings PATCH] Error:", error);
        return omrJson({ error: "Failed to update school settings." }, { status: 500 });
    }
}

