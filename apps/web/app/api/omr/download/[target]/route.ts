import fs from "fs";
import { Readable } from "stream";
import { NextResponse } from "next/server";
import { resolveOmrInstallerBinary } from "@/lib/omr-app-release";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function parseByteRange(
    rangeHeader: string | null,
    fileSize: number
): { start: number; end: number } | "invalid" | null {
    if (!rangeHeader) return null;
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
    if (!match) return "invalid";
    const rawStart = match[1] ?? "";
    const rawEnd = match[2] ?? "";
    if (rawStart === "" && rawEnd === "") return "invalid";

    let start: number;
    let end: number;
    if (rawStart === "") {
        const suffixLen = parseInt(rawEnd, 10);
        if (!Number.isFinite(suffixLen) || suffixLen <= 0) return "invalid";
        start = Math.max(0, fileSize - suffixLen);
        end = fileSize - 1;
    } else {
        start = parseInt(rawStart, 10);
        end = rawEnd === "" ? fileSize - 1 : parseInt(rawEnd, 10);
    }

    if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        start >= fileSize ||
        end < start
    ) {
        return "invalid";
    }
    return { start, end: Math.min(end, fileSize - 1) };
}

function buildFileResponseHeaders(
    resolved: NonNullable<ReturnType<typeof resolveOmrInstallerBinary>>,
    stat: fs.Stats
): Record<string, string> {
    const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
    return {
        "Content-Type": resolved.mimeType,
        "Content-Disposition": `attachment; filename="${resolved.fileName}"`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=3600",
        ETag: etag,
        "Last-Modified": stat.mtime.toUTCString(),
    };
}

export async function HEAD(
    req: Request,
    { params }: { params: Promise<{ target: string }> }
) {
    const { target } = await params;
    const resolved = resolveOmrInstallerBinary(target);

    if (!resolved) {
        return new NextResponse(null, { status: 400 });
    }
    if (resolved.publicPath) {
        return NextResponse.redirect(new URL(resolved.publicPath, req.url), 307);
    }
    if (resolved.externalUrl) {
        return NextResponse.redirect(resolved.externalUrl, 307);
    }
    if (!resolved.filePath || !fs.existsSync(resolved.filePath)) {
        return new NextResponse(null, { status: 404 });
    }

    const stat = fs.statSync(resolved.filePath);
    const headers = buildFileResponseHeaders(resolved, stat);
    headers["Content-Length"] = String(stat.size);
    return new NextResponse(null, { status: 200, headers });
}

export async function GET(
    req: Request,
    { params }: { params: Promise<{ target: string }> }
) {
    const { target } = await params;
    const resolved = resolveOmrInstallerBinary(target);

    if (!resolved) {
        return NextResponse.json(
            {
                error: "Unsupported platform. Available targets: android, ios, windows-exe, windows-msi.",
            },
            { status: 400 }
        );
    }

    // Serve bundled static installers directly from /downloads/* on Vercel CDN / Next.js public dir
    // (avoids Vercel's 4.5 MB serverless response payload limit for large installer binaries).
    if (resolved.publicPath) {
        return NextResponse.redirect(new URL(resolved.publicPath, req.url), 307);
    }

    if (resolved.externalUrl) {
        return NextResponse.redirect(resolved.externalUrl);
    }

    if (!resolved.filePath || !fs.existsSync(resolved.filePath)) {
        return NextResponse.json(
            {
                error: "The requested app installer is not yet available. Please check back later or contact your administrator.",
            },
            { status: 404 }
        );
    }

    const stat = fs.statSync(resolved.filePath);
    const fileSize = stat.size;
    const headers = buildFileResponseHeaders(resolved, stat);
    const parsedRange = parseByteRange(req.headers.get("range"), fileSize);

    if (parsedRange === "invalid") {
        return new NextResponse(null, {
            status: 416,
            headers: {
                "Content-Range": `bytes */${fileSize}`,
                "Accept-Ranges": "bytes",
            },
        });
    }

    if (parsedRange) {
        const { start, end } = parsedRange;
        const chunkLength = end - start + 1;
        const nodeStream = fs.createReadStream(resolved.filePath, {
            start,
            end,
            highWaterMark: 128 * 1024,
        });
        const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
        headers["Content-Range"] = `bytes ${start}-${end}/${fileSize}`;
        headers["Content-Length"] = String(chunkLength);
        return new NextResponse(webStream, { status: 206, headers });
    }

    const nodeStream = fs.createReadStream(resolved.filePath, {
        highWaterMark: 128 * 1024,
    });
    const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
    headers["Content-Length"] = String(fileSize);

    return new NextResponse(webStream, { status: 200, headers });
}
