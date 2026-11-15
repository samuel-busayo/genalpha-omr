import { NextResponse } from "next/server";
import { authenticateOmrRequest } from "@/lib/omr-token";

export async function POST(req: Request) {
    const auth = await authenticateOmrRequest(req);
    if (!auth.ok) {
        return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    try {
        const body = await req.json();
        const { action, examId, details } = body || {};
        console.info(
            `[Web OMR Telemetry] User=${auth.context.user.email} (${auth.context.user.id}) Exam=${examId || "-"} Action=${action || "EVENT"}`,
            details || ""
        );
        return NextResponse.json({ success: true });
    } catch {
        return NextResponse.json({ error: "Invalid log payload" }, { status: 400 });
    }
}

