import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
    _req: Request,
    context: { params: Promise<{ subdomain: string }> }
) {
    try {
        const { subdomain } = await context.params;
        const rawSub = String(subdomain || "").trim().toLowerCase();
        const cleanSub = rawSub.endsWith("-omr") ? rawSub.slice(0, -4) : rawSub;

        if (!cleanSub) {
            return NextResponse.json({ error: "School subdomain is required." }, { status: 400 });
        }

        const group = await (prisma as any).schoolGroup.findFirst({
            where: { subdomain: { equals: cleanSub, mode: "insensitive" } },
            select: {
                subdomain: true,
                name: true,
                logoUrl: true,
                themePrimary: true,
                themeSecondary: true,
                campuses: {
                    where: { status: "ACTIVE" },
                    orderBy: { createdAt: "asc" },
                    select: { id: true, name: true, campusName: true },
                },
            },
        });

        if (group) {
            return NextResponse.json({
                isMultiCampus: true,
                subdomain: group.subdomain,
                name: group.name,
                logoUrl: group.logoUrl,
                themePrimary: group.themePrimary,
                themeSecondary: group.themeSecondary,
                campuses: group.campuses.map((c: any) => ({
                    id: c.id,
                    name: c.name,
                    campusName: c.campusName || "Main Campus",
                })),
            });
        }

        const school = await (prisma as any).school.findFirst({
            where: { subdomain: { equals: cleanSub, mode: "insensitive" } },
            select: {
                id: true,
                subdomain: true,
                name: true,
                logoUrl: true,
                themePrimary: true,
                themeSecondary: true,
            },
        });

        if (!school) {
            return NextResponse.json(
                { error: "School not found. Please verify your School Subdomain / ID." },
                { status: 404 }
            );
        }

        return NextResponse.json({
            isMultiCampus: false,
            subdomain: school.subdomain,
            name: school.name,
            logoUrl: school.logoUrl,
            themePrimary: school.themePrimary,
            themeSecondary: school.themeSecondary,
            campuses: [],
        });
    } catch (error) {
        console.error("[Web OMR Provision] Error:", error);
        return NextResponse.json(
            { error: "Server error during school provisioning." },
            { status: 500 }
        );
    }
}

