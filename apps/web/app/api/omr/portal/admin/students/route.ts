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

        const url = new URL(req.url);
        const classId = String(url.searchParams.get("classId") || "").trim();
        const search = String(url.searchParams.get("q") || "").trim();

        const where: any = { schoolId };
        if (classId) where.classId = classId;
        if (search) {
            where.OR = [
                { fullName: { contains: search, mode: "insensitive" } },
                { admissionNumber: { contains: search, mode: "insensitive" } },
            ];
        }

        const [students, classes] = await Promise.all([
            db.studentProfile.findMany({
                where,
                orderBy: [{ fullName: "asc" }],
                take: 400,
                include: {
                    class: { select: { id: true, name: true } },
                    classArm: { select: { id: true, name: true } },
                },
            }),
            db.class.findMany({
                where: { schoolId },
                orderBy: { name: "asc" },
                include: { arms: { orderBy: { name: "asc" } } },
            }),
        ]);

        return omrJson({
            success: true,
            classes: classes.map((c) => ({
                id: c.id,
                name: c.name,
                arms: c.arms.map((a) => ({ id: a.id, name: a.name })),
            })),
            students: students.map((s) => ({
                id: s.id,
                fullName: s.fullName,
                admissionNumber: s.admissionNumber,
                sex: s.sex,
                status: s.status,
                classId: s.classId,
                className: s.class?.name || "",
                classArmId: s.classArmId,
                classArmName: s.classArm?.name || null,
                enrollmentDate: s.enrollmentDate.toISOString(),
            })),
        });
    } catch (error) {
        console.error("[Admin Students GET] Error:", error);
        return omrJson({ error: "Failed to load student directory." }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const auth = await requireCampusPortalAuth(req, ["ADMIN", "DIRECTOR", "SUPERADMIN"]);
        if (!auth.ok) return auth.response;
        const { schoolId } = auth;

        const body = await req.json();
        const action = String(body?.action || "create").trim();

        if (action === "create") {
            const fullName = String(body?.fullName || "").trim().replace(/\s+/g, " ");
            const rawSex = String(body?.sex || "").trim();
            const classId = String(body?.classId || "").trim();
            const rawArmId = String(body?.classArmId || "").trim();
            const classArmId = !rawArmId || rawArmId === "NONE" ? null : rawArmId;
            let admissionNumber = String(body?.admissionNumber || "").trim();
            const sex = /^(m|male|boy)$/i.test(rawSex)
                ? "Male"
                : /^(f|female|girl)$/i.test(rawSex)
                  ? "Female"
                  : rawSex;

            if (!fullName || !sex || !classId) {
                return omrJson({ error: "Full name, sex, and class are required." }, { status: 400 });
            }

            const targetClass = await db.class.findFirst({ where: { id: classId, schoolId } });
            if (!targetClass) return omrJson({ error: "Invalid class selection." }, { status: 400 });

            if (!admissionNumber) {
                const yearStr = new Date().getFullYear().toString().substring(2);
                const prefix = `STD/${yearStr}/`;
                const lastStudent = await db.studentProfile.findFirst({
                    where: { schoolId, admissionNumber: { startsWith: prefix } },
                    orderBy: { admissionNumber: "desc" },
                });
                let nextNum = 1;
                if (lastStudent) {
                    const lastNum = parseInt(lastStudent.admissionNumber.split("/").pop() || "0", 10);
                    if (!isNaN(lastNum)) nextNum = lastNum + 1;
                }
                admissionNumber = `${prefix}${nextNum.toString().padStart(4, "0")}`;
            }

            const existing = await db.studentProfile.findFirst({
                where: { schoolId, admissionNumber },
            });
            if (existing) {
                return omrJson(
                    { error: `Candidate ID (${admissionNumber}) is already registered.` },
                    { status: 400 }
                );
            }

            const created = await db.studentProfile.create({
                data: {
                    schoolId,
                    admissionNumber,
                    status: "ACTIVE",
                    classId,
                    classArmId,
                    fullName,
                    sex,
                    enrollmentDate: body?.enrollmentDate ? new Date(body.enrollmentDate) : new Date(),
                },
            });
            return omrJson({ success: true, student: created }, { status: 201 });
        }

        if (action === "update") {
            const studentId = String(body?.id || "").trim();
            const fullName = String(body?.fullName || "").trim().replace(/\s+/g, " ");
            const rawSex = String(body?.sex || "").trim();
            const classId = String(body?.classId || "").trim();
            const rawArmId = String(body?.classArmId || "").trim();
            const classArmId = !rawArmId || rawArmId === "NONE" ? null : rawArmId;
            const status = String(body?.status || "ACTIVE").trim();
            const sex = /^(m|male|boy)$/i.test(rawSex)
                ? "Male"
                : /^(f|female|girl)$/i.test(rawSex)
                  ? "Female"
                  : rawSex;

            const existing = await db.studentProfile.findFirst({ where: { id: studentId, schoolId } });
            if (!existing) return omrJson({ error: "Candidate not found." }, { status: 404 });
            if (!fullName || !sex || !classId) {
                return omrJson({ error: "Full name, sex, and class are required." }, { status: 400 });
            }

            await db.studentProfile.update({
                where: { id: studentId },
                data: { fullName, sex, status, classId, classArmId },
            });
            return omrJson({ success: true });
        }

        if (action === "bulk_create") {
            const rows = Array.isArray(body?.rows) ? body.rows : [];
            if (rows.length === 0) {
                return omrJson({ error: "Provide at least one student row." }, { status: 400 });
            }
            const classes = await db.class.findMany({
                where: { schoolId },
                include: { arms: true },
            });
            const yearStr = new Date().getFullYear().toString().substring(2);
            const prefix = `STD/${yearStr}/`;
            const lastStudent = await db.studentProfile.findFirst({
                where: { schoolId, admissionNumber: { startsWith: prefix } },
                orderBy: { admissionNumber: "desc" },
            });
            let nextNum = 1;
            if (lastStudent) {
                const parsed = parseInt(lastStudent.admissionNumber.split("/").pop() || "0", 10);
                if (!isNaN(parsed)) nextNum = parsed + 1;
            }

            let countSucceeded = 0;
            const errors: { row: number; error: string }[] = [];
            for (let i = 0; i < rows.length; i++) {
                const row = rows[i] || {};
                const fullName = String(row.fullName || "").trim().replace(/\s+/g, " ");
                const rawSex = String(row.sex || row.gender || "Male").trim();
                const sex = /^(f|female|girl)$/i.test(rawSex) ? "Female" : "Male";
                const classMatch = classes.find(
                    (c) =>
                        c.id === row.classId ||
                        c.name.toLowerCase() === String(row.className || row.class || "").trim().toLowerCase()
                );
                if (!fullName || !classMatch) {
                    errors.push({ row: i + 1, error: "Missing fullName or matching class." });
                    continue;
                }
                const armMatch = row.classArmId
                    ? classMatch.arms.find((a) => a.id === row.classArmId)
                    : row.armName
                      ? classMatch.arms.find(
                            (a) => a.name.toLowerCase() === String(row.armName).trim().toLowerCase()
                        )
                      : null;
                let admissionNumber = String(row.admissionNumber || "").trim();
                if (!admissionNumber) {
                    admissionNumber = `${prefix}${nextNum.toString().padStart(4, "0")}`;
                    nextNum += 1;
                }
                try {
                    await db.studentProfile.create({
                        data: {
                            schoolId,
                            admissionNumber,
                            fullName,
                            sex,
                            status: "ACTIVE",
                            classId: classMatch.id,
                            classArmId: armMatch?.id || null,
                        },
                    });
                    countSucceeded += 1;
                } catch (err: any) {
                    errors.push({ row: i + 1, error: err?.message || "Duplicate or invalid record" });
                }
            }
            return omrJson({ success: true, countSucceeded, countFailed: errors.length, errors });
        }

        if (action === "delete") {
            const studentId = String(body?.id || "").trim();
            await db.studentProfile.deleteMany({ where: { id: studentId, schoolId } });
            return omrJson({ success: true });
        }

        return omrJson({ error: "Unsupported student action." }, { status: 400 });
    } catch (error) {
        console.error("[Admin Students POST] Error:", error);
        return omrJson({ error: "Failed to save candidate record." }, { status: 500 });
    }
}

