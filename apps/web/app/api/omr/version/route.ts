import { NextResponse } from "next/server";
import { getOmrAppReleaseInfo } from "@/lib/omr-app-release";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
    const requestUrl = new URL(req.url);
    const portalBase =
        (process.env.NEXT_PUBLIC_PORTAL_URL || "").trim() ||
        `${requestUrl.protocol}//${requestUrl.host}` ||
        "https://genalphaedtech.com";

    const info = getOmrAppReleaseInfo(portalBase);

    return NextResponse.json(info, {
        headers: {
            "Cache-Control": "no-store",
        },
    });
}
