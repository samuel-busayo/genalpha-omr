import { prisma as db } from "@/lib/db";
import { omrJson, omrOptionsResponse } from "@/lib/omr-cors";
import { requireCampusPortalAuth } from "@/lib/omr-portal-helpers";

export async function OPTIONS() {
    return omrOptionsResponse();
}

export async function GET(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;

        const [sessions, classes, subjects, gradingSystems] = await Promise.all([
            db.academicSession.findMany({
                where: { schoolId },
                orderBy: { createdAt: "desc" },
                include: { terms: { orderBy: { startDate: "asc" } } },
            }),
            db.class.findMany({
                where: { schoolId },
                orderBy: { name: "asc" },
                include: {
                    arms: { orderBy: { name: "asc" } },
                    _count: { select: { students: true, subjects: true } },
                },
            }),
            db.subject.findMany({
                where: { class: { schoolId } },
                orderBy: { name: "asc" },
                include: {
                    class: { select: { id: true, name: true } },
                    classArm: { select: { id: true, name: true } },
                },
            }),
            db.gradingSystem.findMany({
                where: { schoolId },
                include: { rules: { orderBy: { minScore: "desc" } } },
            }),
        ]);

        return omrJson({
            success: true,
            sessions: sessions.map((s) => ({
                id: s.id,
                name: s.name,
                startDate: s.startDate.toISOString(),
                endDate: s.endDate.toISOString(),
                isActive: s.isActive,
                terms: s.terms.map((t) => ({
                    id: t.id,
                    name: t.name,
                    startDate: t.startDate.toISOString(),
                    endDate: t.endDate.toISOString(),
                    isActive: t.isActive,
                })),
            })),
            classes: classes.map((c) => ({
                id: c.id,
                name: c.name,
                status: c.status,
                studentsCount: c._count.students,
                subjectsCount: c._count.subjects,
                arms: c.arms.map((a) => ({ id: a.id, name: a.name })),
            })),
            subjects: subjects.map((sub) => ({
                id: sub.id,
                name: sub.name,
                code: sub.code,
                category: sub.category,
                status: sub.status,
                classId: sub.classId,
                className: sub.class?.name || "",
                classArmId: sub.classArmId,
                classArmName: sub.classArm?.name || null,
            })),
            gradingSystems: gradingSystems.map((g) => ({
                id: g.id,
                name: g.name,
                isDefault: g.isDefault,
                rules: g.rules,
            })),
        });
    } catch (error) {
        console.error("[Admin Academics GET] Error:", error);
        return omrJson({ error: "Failed to load academic setup." }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;

        const body = await req.json();
        const action = String(body?.action || "").trim();

        if (action === "create_session") {
            const name = String(body?.name || "").trim();
            if (!name) return omrJson({ error: "Session name is required." }, { status: 400 });
            const isActive = Boolean(body?.isActive);
            const startDate = body?.startDate ? new Date(body.startDate) : new Date();
            const endDate = body?.endDate
                ? new Date(body.endDate)
                : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

            if (isActive) {
                await db.academicSession.updateMany({ where: { schoolId }, data: { isActive: false } });
            }
            const created = await db.academicSession.create({
                data: { name, startDate, endDate, isActive, schoolId },
            });
            return omrJson({ success: true, id: created.id }, { status: 201 });
        }

        if (action === "activate_session") {
            const id = String(body?.id || "").trim();
            await db.academicSession.updateMany({ where: { schoolId }, data: { isActive: false } });
            await db.academicSession.updateMany({ where: { id, schoolId }, data: { isActive: true } });
            return omrJson({ success: true });
        }

        if (action === "create_term") {
            const name = String(body?.name || "").trim();
            const sessionId = String(body?.sessionId || "").trim();
            if (!name || !sessionId) {
                return omrJson({ error: "Term name and session are required." }, { status: 400 });
            }
            const isActive = Boolean(body?.isActive);
            if (isActive) {
                await db.academicTerm.updateMany({ where: { schoolId }, data: { isActive: false } });
            }
            const created = await db.academicTerm.create({
                data: {
                    name,
                    sessionId,
                    schoolId,
                    startDate: body?.startDate ? new Date(body.startDate) : new Date(),
                    endDate: body?.endDate
                        ? new Date(body.endDate)
                        : new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
                    isActive,
                },
            });
            return omrJson({ success: true, id: created.id }, { status: 201 });
        }

        if (action === "activate_term") {
            const id = String(body?.id || "").trim();
            await db.academicTerm.updateMany({ where: { schoolId }, data: { isActive: false } });
            await db.academicTerm.updateMany({ where: { id, schoolId }, data: { isActive: true } });
            return omrJson({ success: true });
        }

        if (action === "create_class") {
            const name = String(body?.name || "").trim();
            if (!name) return omrJson({ error: "Class name is required." }, { status: 400 });
            const dup = await db.class.findFirst({
                where: { schoolId, name: { equals: name, mode: "insensitive" } },
            });
            if (dup) return omrJson({ error: `Class "${name}" already exists.` }, { status: 400 });
            const arms = Array.isArray(body?.arms)
                ? body.arms.map((a: unknown) => String(a).trim()).filter(Boolean)
                : [];
            const created = await db.class.create({ data: { name, schoolId } });
            if (arms.length > 0) {
                await db.classArm.createMany({
                    data: arms.map((armName: string) => ({ name: armName, classId: created.id })),
                });
            }
            return omrJson({ success: true, id: created.id }, { status: 201 });
        }

        if (action === "create_arm") {
            const name = String(body?.name || "").trim();
            const classId = String(body?.classId || "").trim();
            const targetClass = await db.class.findFirst({ where: { id: classId, schoolId } });
            if (!name || !targetClass) {
                return omrJson({ error: "Valid class and arm name required." }, { status: 400 });
            }
            const created = await db.classArm.create({ data: { name, classId } });
            return omrJson({ success: true, id: created.id }, { status: 201 });
        }

        if (action === "create_subject") {
            const name = String(body?.name || "").trim();
            const code = String(body?.code || "").trim() || null;
            const classId = String(body?.classId || "").trim();
            const targetClass = await db.class.findFirst({ where: { id: classId, schoolId } });
            if (!name || !targetClass) {
                return omrJson({ error: "Subject name and valid class are required." }, { status: 400 });
            }
            const dup = await db.subject.findFirst({
                where: { classId, name: { equals: name, mode: "insensitive" } },
            });
            if (dup) return omrJson({ error: `Subject "${name}" already exists for this class.` }, { status: 400 });
            const created = await db.subject.create({
                data: {
                    name,
                    code,
                    classId,
                    classArmId: body?.classArmId || null,
                    category: String(body?.category || "Core"),
                },
            });
            return omrJson({ success: true, id: created.id }, { status: 201 });
        }

        if (action === "delete_class") {
            const id = String(body?.id || "").trim();
            await db.class.deleteMany({ where: { id, schoolId } });
            return omrJson({ success: true });
        }

        if (action === "delete_subject") {
            const id = String(body?.id || "").trim();
            await db.subject.deleteMany({ where: { id, class: { schoolId } } });
            return omrJson({ success: true });
        }

        return omrJson({ error: "Unsupported academic action." }, { status: 400 });
    } catch (error: any) {
        console.error("[Admin Academics POST] Error:", error);
        return omrJson({ error: "Operation failed (ensure no dependent records block removal)." }, { status: 400 });
    }
}

