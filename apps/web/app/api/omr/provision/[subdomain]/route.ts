import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { resolveEffectiveSchoolBranding } from "@/lib/tenant";

function cleanSubdomainParam(raw: string): string {
    let s = decodeURIComponent(String(raw || "")).trim().toLowerCase();
    s = s.replace(/^https?:\/\//i, "").split(/[/?#]/)[0] || "";
    s = s.replace(/:\d+$/, "").replace(/^www\./, "");
    s = s.replace(
        /\.(?:omr\.)?(?:omrtech\.app|genalphaedtech\.com|genalphaomr\.com|omrportal\.(?:com|app|vercel\.app)|localhost)$/i,
        ""
    );
    if (s.includes(".")) s = s.split(".")[0] || s;
    return s.endsWith("-omr") ? s.slice(0, -4) : s;
}

export async function GET(
    _req: Request,
    context: { params: Promise<{ subdomain: string }> }
) {
    try {
        const { subdomain } = await context.params;
        const cleanSub = cleanSubdomainParam(subdomain);

        if (!cleanSub) {
            return NextResponse.json({ error: "School subdomain is required." }, { status: 400 });
        }

        const [group, school] = await Promise.all([
            (prisma as any).schoolGroup.findFirst({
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
            }),
            (prisma as any).school.findFirst({
                where: { subdomain: { equals: cleanSub, mode: "insensitive" } },
                select: {
                    id: true,
                    subdomain: true,
                    name: true,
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
            }),
        ]);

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

        if (!school) {
            return NextResponse.json(
                { error: "School not found. Please verify your School Subdomain / ID." },
                { status: 404 }
            );
        }

        const effectiveBranding = resolveEffectiveSchoolBranding(school, school.group);

        return NextResponse.json({
            isMultiCampus: false,
            subdomain: school.subdomain,
            name: school.name,
            logoUrl: effectiveBranding.logoUrl,
            themePrimary: effectiveBranding.themePrimary,
            themeSecondary: effectiveBranding.themeSecondary,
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

