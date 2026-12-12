import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import {
    duplicateOmrExamCore,
    OmrExamMutationError,
} from "@/lib/omr-exam-mutations";
import { requireCampusPortalAuth } from "@/lib/omr-portal-helpers";
import { prisma as db } from "@/lib/db";

export async function OPTIONS() {
    return omrOptionsResponse();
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

        const body = await req.json().catch(() => ({}));
        const result = await duplicateOmrExamCore(
            db,
            schoolId,
            examId,
            body || {},
            auth.context.user.id
        );

        return omrJson(
            {
                success: true,
                ...result,
            },
            { status: 201 }
        );
    } catch (error: any) {
        if (error instanceof OmrExamMutationError) {
            return omrJson(
                { error: error.message, code: error.code },
                { status: error.status }
            );
        }
        console.error("[Admin Exam Duplicate POST] Error:", error);
        return omrJson({ error: "Failed to duplicate OMR exam." }, { status: 500 });
    }
}

