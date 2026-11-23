import fs from "fs";
import { Readable } from "stream";
import { NextResponse } from "next/server";
import { resolveOmrInstallerBinary } from "@/lib/omr-app-release";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
    req: Request,
    { params }: { params: Promise<{ target: string }> }
) {
    const { target } = await params;
    const resolved = resolveOmrInstallerBinary(target);

    if (!resolved) {
        return NextResponse.json(
            {
                error: "Unsupported platform. Only android and ios mobile app downloads are available.",
            },
            { status: 400 }
        );
    }

    // Serve bundled static installers directly from /downloads/* on Vercel CDN / Next.js public dir
    // (avoids Vercel's 4.5 MB serverless response payload limit for ~60 MB APK binaries).
    if (resolved.publicPath) {
        return NextResponse.redirect(new URL(resolved.publicPath, req.url), 307);
    }

    if (resolved.externalUrl) {
        return NextResponse.redirect(resolved.externalUrl);
    }

    if (!resolved.filePath || !fs.existsSync(resolved.filePath)) {
        return NextResponse.json(
            {
                error: "The requested mobile app installer is not yet available. Please check back later or contact your administrator.",
            },
            { status: 404 }
        );
    }

    const nodeStream = fs.createReadStream(resolved.filePath);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;

    const headers: Record<string, string> = {
        "Content-Type": resolved.mimeType,
        "Content-Disposition": `attachment; filename="${resolved.fileName}"`,
        "Cache-Control": "no-store",
    };
    if (resolved.sizeBytes !== null) {
        headers["Content-Length"] = String(resolved.sizeBytes);
    }

    return new NextResponse(webStream, { status: 200, headers });
}

