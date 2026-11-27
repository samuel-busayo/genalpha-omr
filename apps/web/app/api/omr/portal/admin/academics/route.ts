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

        if (action === "create_subjects") {
            const rawItems = Array.isArray(body?.subjects) ? body.subjects : [];
            const cleaned: Array<{
                name: string;
                code: string | null;
                classId: string;
                classArmId: string | null;
                category: string;
            }> = rawItems
                .map((s: any) => ({
                    name: String(s?.name || "").trim(),
                    code: String(s?.code || "").trim() || null,
                    classId: String(s?.classId || "").trim(),
                    classArmId: s?.classArmId ? String(s.classArmId).trim() : null,
                    category: String(s?.category || body?.category || "Core").trim() || "Core",
                }))
                .filter((s: any) => s.name && s.classId);

            if (cleaned.length === 0) {
                return omrJson(
                    { error: "Select at least one target class and enter at least one subject name." },
                    { status: 400 }
                );
            }

            const validClasses = await db.class.findMany({
                where: { schoolId, id: { in: Array.from(new Set(cleaned.map((s) => s.classId))) } },
                select: { id: true },
            });
            const validClassIds = new Set(validClasses.map((c) => c.id));
            if (cleaned.some((s) => !validClassIds.has(s.classId))) {
                return omrJson({ error: "One or more selected classes are invalid for this campus." }, { status: 400 });
            }

            const batchSet = new Set(
                cleaned.map(
                    (s) => `${s.name.toLowerCase()}::${s.classId}::${s.classArmId || "all"}`
                )
            );
            if (batchSet.size !== cleaned.length) {
                return omrJson(
                    { error: "Duplicate subject assignments detected in the batch for the same class/arm." },
                    { status: 400 }
                );
            }

            const existingSubjects = await db.subject.findMany({
                where: {
                    class: { schoolId },
                    name: { in: Array.from(new Set(cleaned.map((s) => s.name))), mode: "insensitive" },
                },
                select: { name: true, classId: true, classArmId: true },
            });
            const conflictNames: string[] = [];
            for (const inc of cleaned) {
                const incLower = inc.name.toLowerCase();
                if (
                    existingSubjects.some(
                        (ex) =>
                            ex.name.toLowerCase() === incLower &&
                            ex.classId === inc.classId &&
                            (ex.classArmId || null) === (inc.classArmId || null)
                    )
                ) {
                    conflictNames.push(inc.name);
                }
            }
            if (conflictNames.length > 0) {
                return omrJson(
                    {
                        error: `Subject(s) already exist in the selected class/arm: ${Array.from(
                            new Set(conflictNames)
                        ).join(", ")}`,
                    },
                    { status: 400 }
                );
            }

            await db.subject.createMany({ data: cleaned });
            return omrJson({ success: true, count: cleaned.length }, { status: 201 });
        }

        if (action === "update_subject") {
            const id = String(body?.id || "").trim();
            const existing = await db.subject.findFirst({
                where: { id, class: { schoolId } },
                select: { id: true, name: true, classId: true, classArmId: true },
            });
            if (!existing) {
                return omrJson({ error: "Subject not found." }, { status: 404 });
            }
            const nextName =
                body?.name !== undefined ? String(body.name).trim() : existing.name;
            if (!nextName) {
                return omrJson({ error: "Subject name cannot be empty." }, { status: 400 });
            }
            const nextClassId = body?.classId ? String(body.classId).trim() : existing.classId;
            const nextArmId =
                body?.classArmId !== undefined
                    ? body.classArmId
                        ? String(body.classArmId).trim()
                        : null
                    : existing.classArmId;

            const conflict = await db.subject.findFirst({
                where: {
                    name: { equals: nextName, mode: "insensitive" },
                    classId: nextClassId,
                    classArmId: nextArmId,
                    NOT: { id },
                },
                select: { id: true },
            });
            if (conflict) {
                return omrJson(
                    { error: `A subject named "${nextName}" already exists in that class/arm.` },
                    { status: 400 }
                );
            }

            await db.subject.update({
                where: { id },
                data: {
                    name: nextName,
                    ...(body?.code !== undefined
                        ? { code: String(body.code || "").trim() || null }
                        : {}),
                    ...(body?.category !== undefined
                        ? { category: String(body.category || "Core").trim() || "Core" }
                        : {}),
                    ...(body?.status !== undefined ? { status: String(body.status) } : {}),
                    classId: nextClassId,
                    classArmId: nextArmId,
                },
            });
            return omrJson({ success: true });
        }

        if (action === "sync_subject_group") {
            const oldName = String(body?.oldName || "").trim();
            const newName = String(body?.newName || oldName).trim();
            const nextCode = body?.code !== undefined ? String(body.code || "").trim() || null : undefined;
            const nextCategory = body?.category !== undefined ? String(body.category || "Core").trim() || "Core" : undefined;
            const targetsRaw = Array.isArray(body?.targets) ? body.targets : [];
            const targets: Array<{ classId: string; classArmId: string | null }> = targetsRaw
                .map((t: any) => ({
                    classId: String(t?.classId || "").trim(),
                    classArmId: t?.classArmId ? String(t.classArmId).trim() : null,
                }))
                .filter((t: any) => t.classId);

            if (!oldName || !newName || targets.length === 0) {
                return omrJson(
                    { error: "Subject name and at least one target class allocation are required." },
                    { status: 400 }
                );
            }

            const existingRows = await db.subject.findMany({
                where: { class: { schoolId }, name: { equals: oldName, mode: "insensitive" } },
                select: { id: true, classId: true, classArmId: true },
            });

            if (oldName.toLowerCase() !== newName.toLowerCase()) {
                const nameCollision = await db.subject.findFirst({
                    where: {
                        class: { schoolId },
                        name: { equals: newName, mode: "insensitive" },
                        OR: targets.map((t) => ({
                            classId: t.classId,
                            classArmId: t.classArmId,
                        })),
                        NOT: existingRows.map((r) => ({ id: r.id })),
                    },
                    select: { id: true },
                });
                if (nameCollision) {
                    return omrJson(
                        { error: `A subject named "${newName}" already exists in one of the selected classes.` },
                        { status: 400 }
                    );
                }
            }

            const targetKey = (cId: string, aId: string | null) => `${cId}::${aId || "all"}`;
            const targetKeys = new Set(targets.map((t) => targetKey(t.classId, t.classArmId)));
            const existingByKey = new Map(
                existingRows.map((r) => [targetKey(r.classId, r.classArmId), r])
            );

            const toKeepIds = existingRows
                .filter((r) => targetKeys.has(targetKey(r.classId, r.classArmId)))
                .map((r) => r.id);
            const toDeleteIds = existingRows
                .filter((r) => !targetKeys.has(targetKey(r.classId, r.classArmId)))
                .map((r) => r.id);
            const toCreate = targets
                .filter((t) => !existingByKey.has(targetKey(t.classId, t.classArmId)))
                .map((t) => ({
                    name: newName,
                    ...(nextCode !== undefined ? { code: nextCode } : {}),
                    ...(nextCategory ? { category: nextCategory } : {}),
                    classId: t.classId,
                    classArmId: t.classArmId,
                }));

            await db.$transaction(async (tx) => {
                if (toKeepIds.length > 0) {
                    await tx.subject.updateMany({
                        where: { id: { in: toKeepIds } },
                        data: {
                            name: newName,
                            ...(nextCode !== undefined ? { code: nextCode } : {}),
                            ...(nextCategory ? { category: nextCategory } : {}),
                        },
                    });
                }
                if (toDeleteIds.length > 0) {
                    await tx.subject.deleteMany({
                        where: { id: { in: toDeleteIds } },
                    });
                }
                if (toCreate.length > 0) {
                    await tx.subject.createMany({ data: toCreate });
                }
            });

            return omrJson({ success: true });
        }

        if (action === "toggle_subject_status") {
            const id = String(body?.id || "").trim();
            const name = String(body?.name || "").trim();
            const status = String(body?.status || "").trim().toUpperCase();
            if (!["ACTIVE", "DISABLED"].includes(status) || (!id && !name)) {
                return omrJson({ error: "Valid subject identifier and status required." }, { status: 400 });
            }
            if (id) {
                await db.subject.updateMany({ where: { id, class: { schoolId } }, data: { status } });
            } else {
                await db.subject.updateMany({
                    where: { class: { schoolId }, name: { equals: name, mode: "insensitive" } },
                    data: { status },
                });
            }
            return omrJson({ success: true });
        }

        if (action === "delete_subject_group") {
            const name = String(body?.name || "").trim();
            if (!name) return omrJson({ error: "Subject name is required." }, { status: 400 });
            await db.subject.deleteMany({
                where: { class: { schoolId }, name: { equals: name, mode: "insensitive" } },
            });
            return omrJson({ success: true });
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

