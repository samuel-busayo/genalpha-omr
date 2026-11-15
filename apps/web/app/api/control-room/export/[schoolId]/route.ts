import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import JSZip from "jszip";

/**
 * GET /api/control-room/export/[schoolId]
 *
 * Downloads a ZIP archive containing all school data as separate JSON files.
 * Strictly scoped to a single school by `schoolId` — no other school's data
 * is ever touched. Protected to SUPERADMIN session only.
 */
export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ schoolId: string }> }
) {
    // ── Auth guard ─────────────────────────────────────────────────────────────
    const session = await getServerSession(authOptions);
    if (!session?.user || (session.user as any).role !== "SUPERADMIN") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { schoolId } = await params;

    // ── Verify school exists & belongs to this platform ────────────────────────
    const school = await prisma.school.findUnique({
        where: { id: schoolId },
        select: { id: true, name: true, subdomain: true, createdAt: true, status: true },
    });

    if (!school) {
        return NextResponse.json({ error: "School not found." }, { status: 404 });
    }

    // ── Fetch all data, strictly scoped to this school's ID ────────────────────
    // Every query uses `schoolId` (or navigates through a relation that does).
    // This guarantees zero cross-tenant data leakage.
    const [
        users,
        studentProfiles,
        examinerProfiles,
        classes,
        classArms,
        subjects,
        sessions,
        terms,
        exams,
        questions,
        options,
        submissions,
        answers,
        scores,
        eNotes,
        gradingSystems,
    ] = await Promise.all([
        prisma.user.findMany({
            where: { schoolId },
            select: { id: true, name: true, email: true, role: true, createdAt: true },
            // Exclude hashed passwords from exports for security
        }),
        prisma.studentProfile.findMany({
            where: { schoolId },
            include: { class: { select: { name: true } }, classArm: { select: { name: true } } },
        }),
        prisma.examinerProfile.findMany({
            where: { schoolId },
        }),
        prisma.class.findMany({ where: { schoolId } }),
        prisma.classArm.findMany({ where: { class: { schoolId } } }),
        prisma.subject.findMany({ where: { class: { schoolId } } }),
        prisma.academicSession.findMany({ where: { schoolId } }),
        prisma.academicTerm.findMany({ where: { schoolId } }),
        prisma.exam.findMany({ where: { schoolId } }),
        prisma.question.findMany({ where: { exam: { schoolId } } }),
        prisma.option.findMany({ where: { question: { exam: { schoolId } } } }),
        prisma.examSubmission.findMany({ where: { schoolId } }),
        prisma.examAnswer.findMany({ where: { submission: { schoolId } } }),
        prisma.score.findMany({ where: { student: { schoolId } } }),
        prisma.eNote.findMany({ where: { schoolId } }),
        prisma.gradingSystem.findMany({ where: { schoolId } }),
    ]);

    // ── Build manifest ─────────────────────────────────────────────────────────
    const exportedAt = new Date().toISOString();
    const manifest = {
        exportedAt,
        exportedBy: (session.user as any).email ?? "superadmin",
        school: {
            id: school.id,
            name: school.name,
            subdomain: school.subdomain,
            status: school.status,
            registeredAt: school.createdAt,
        },
        recordCounts: {
            users: users.length,
            students: studentProfiles.length,
            examiners: examinerProfiles.length,
            classes: classes.length,
            classArms: classArms.length,
            subjects: subjects.length,
            sessions: sessions.length,
            terms: terms.length,
            exams: exams.length,
            questions: questions.length,
            options: options.length,
            submissions: submissions.length,
            answers: answers.length,
            scores: scores.length,
            eNotes: eNotes.length,
            gradingSystems: gradingSystems.length,
        },
    };

    // ── Pack into ZIP ──────────────────────────────────────────────────────────
    const zip = new JSZip();
    const folder = zip.folder(`${school.subdomain}-export`)!;

    const addJson = (name: string, data: unknown) =>
        folder.file(name, JSON.stringify(data, null, 2));

    addJson("_manifest.json", manifest);
    addJson("users.json", users);
    addJson("students.json", studentProfiles);
    addJson("examiners.json", examinerProfiles);
    addJson("classes.json", classes);
    addJson("class-arms.json", classArms);
    addJson("subjects.json", subjects);
    addJson("academic-sessions.json", sessions);
    addJson("academic-terms.json", terms);
    addJson("exams.json", exams);
    addJson("questions.json", questions);
    addJson("options.json", options);
    addJson("exam-submissions.json", submissions);
    addJson("exam-answers.json", answers);
    addJson("scores.json", scores);
    addJson("e-notes.json", eNotes);
    addJson("grading-systems.json", gradingSystems);

    const zipBuffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    // NextResponse body must be BodyInit (Uint8Array/ArrayBuffer) — Buffer is Node-only
    const zipUint8 = new Uint8Array(zipBuffer);

    const dateTag = exportedAt.slice(0, 10); // YYYY-MM-DD
    const filename = `${school.subdomain}-export-${dateTag}.zip`;

    return new NextResponse(zipUint8, {
        status: 200,
        headers: {
            "Content-Type": "application/zip",
            "Content-Disposition": `attachment; filename="${filename}"`,
            "Content-Length": zipUint8.byteLength.toString(),
            // Prevent caching — each export should be fresh
            "Cache-Control": "no-store",
        },
    });
}
