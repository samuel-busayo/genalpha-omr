import { NextResponse } from "next/server";

export const OMR_CORS_HEADERS: Record<string, string> = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Omr-Token, X-Omr-Campus-Id",
    "Access-Control-Max-Age": "86400",
};

export function omrOptionsResponse(): NextResponse {
    return new NextResponse(null, { status: 204, headers: OMR_CORS_HEADERS });
}

export function withOmrCors<T extends NextResponse>(res: T): T {
    Object.entries(OMR_CORS_HEADERS).forEach(([key, value]) => {
        res.headers.set(key, value);
    });
    return res;
}

export function omrJson(
    data: unknown,
    init?: { status?: number; headers?: Record<string, string> }
): NextResponse {
    return NextResponse.json(data, {
        status: init?.status ?? 200,
        headers: {
            ...OMR_CORS_HEADERS,
            ...(init?.headers || {}),
        },
    });
}

