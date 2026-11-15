import { NextRequest, NextResponse } from "next/server";
import { resolveTenant, getTenantInfo } from "@/lib/tenant";

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const subdomain = searchParams.get("subdomain");

        if (!subdomain) {
            return NextResponse.json({ error: "Subdomain is required" }, { status: 400 });
        }

        const tenant = await resolveTenant(subdomain);
        const info = getTenantInfo(tenant);

        if (!info) {
            return NextResponse.json({ error: "School not found" }, { status: 404 });
        }

        return NextResponse.json({
            name: info.name,
            logoUrl: info.logoUrl,
            themePrimary: info.themePrimary,
            themeSecondary: info.themeSecondary
        });
    } catch (error) {
        console.error("School Info Resolve Error:", error);
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}
