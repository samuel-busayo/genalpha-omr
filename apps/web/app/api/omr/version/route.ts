import { getOmrAppReleaseInfo } from "@/lib/omr-app-release";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    const requestUrl = new URL(req.url);
    const portalBase =
        (process.env.NEXT_PUBLIC_PORTAL_URL || "").trim() ||
        `${requestUrl.protocol}//${requestUrl.host}` ||
        "https://www.omrtech.app";

    const info = getOmrAppReleaseInfo(portalBase);

    return omrJson(info, {
        headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
        },
    });
}
