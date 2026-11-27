import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import { requireCampusPortalAuth } from "@/lib/omr-portal-helpers";
import {
    generateAnswerKeySampleFile,
    parseAnswerKeyUploadBuffer,
    type AnswerKeySampleFormat,
} from "@/lib/omr-answer-key-io";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(
    req: Request,
    context: { params: Promise<{ examId: string }> }
) {
    try {
        const auth = await requireCampusPortalAuth(req, [
            "ADMIN",
            "EXAMINER",
            "DIRECTOR",
            "SUPERADMIN",
        ]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;
        const { examId } = await context.params;

        const formatRaw = String(new URL(req.url).searchParams.get("format") || "xlsx")
            .trim()
            .toLowerCase();
        const format: AnswerKeySampleFormat =
            formatRaw === "txt" || formatRaw === "docx" || formatRaw === "csv"
                ? formatRaw
                : "xlsx";

        const exam = await (db as any).omrExam.findFirst({
            where: { id: examId, schoolId },
            include: {
                subject: { select: { name: true } },
                class: { select: { name: true } },
            },
        });
        if (!exam) return omrJson({ error: "OMR Exam not found." }, { status: 404 });

        const sample = await generateAnswerKeySampleFile({
            title: exam.title,
            examCode: exam.examCode,
            className: exam.class?.name || null,
            subjectName: exam.subject?.name || null,
            totalQuestions: Number(exam.totalQuestions) || 50,
            optionsCount: Number(exam.optionsCount) || 4,
            format,
        });

        return omrJson({
            success: true,
            ...sample,
        });
    } catch (error: any) {
        console.error("[Admin Exam Answer Key Sample GET] Error:", error);
        return omrJson(
            { error: error?.message || "Failed to generate answer key sample." },
            { status: 500 }
        );
    }
}

export async function POST(
    req: Request,
    context: { params: Promise<{ examId: string }> }
) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;
        const { examId } = await context.params;

        const exam = await (db as any).omrExam.findFirst({
            where: { id: examId, schoolId },
            select: {
                id: true,
                totalQuestions: true,
                optionsCount: true,
            },
        });
        if (!exam) return omrJson({ error: "OMR Exam not found." }, { status: 404 });

        const contentType = (req.headers.get("content-type") || "").toLowerCase();
        let fileName = "answer-key.txt";
        let buffer: Buffer;

        if (contentType.includes("multipart/form-data")) {
            const formData = await req.formData();
            const file = formData.get("file") as File | null;
            if (!file) {
                return omrJson({ error: "Answer Key file is required." }, { status: 400 });
            }
            fileName = file.name || fileName;
            buffer = Buffer.from(await file.arrayBuffer());
        } else {
            const body = await req.json();
            fileName = String(body?.fileName || fileName).trim();
            if (typeof body?.base64 === "string" && body.base64.trim()) {
                buffer = Buffer.from(body.base64.trim(), "base64");
            } else if (typeof body?.rawText === "string" && body.rawText.trim()) {
                fileName = fileName.endsWith(".txt") || fileName.endsWith(".csv")
                    ? fileName
                    : `${fileName}.txt`;
                buffer = Buffer.from(body.rawText, "utf-8");
            } else {
                return omrJson(
                    { error: "Uploaded file payload (base64 or rawText) is required." },
                    { status: 400 }
                );
            }
        }

        const parsed = await parseAnswerKeyUploadBuffer({
            fileName,
            buffer,
            totalQuestions: Number(exam.totalQuestions) || 50,
            optionsCount: Number(exam.optionsCount) || 4,
        });

        await (db as any).omrExam.update({
            where: { id: examId },
            data: { answerKey: parsed.answerKey },
        });

        return omrJson({
            success: true,
            ...parsed,
        });
    } catch (error: any) {
        console.error("[Admin Exam Answer Key Upload POST] Error:", error);
        return omrJson(
            { error: error?.message || "Failed to parse and upload Answer Key file." },
            { status: 400 }
        );
    }
}

