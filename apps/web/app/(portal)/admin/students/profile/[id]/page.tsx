import { prisma as db } from "@/lib/db";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { resolveEffectiveSchoolBranding } from "@/lib/tenant";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { StudentProfileForm } from "./profile-form";

export default async function StudentProfilePage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;

    const session = await getServerSession(authOptions);
    if (!session || !session.user) redirect("/login");
    const user = session.user as any;
    if (user.role !== "ADMIN" && user.role !== "SUPERADMIN") redirect("/login");
    if (!user.schoolId) {
        return (
            <div className="p-8 rounded-xl border border-rose-200 bg-rose-50 text-sm font-semibold text-rose-700">
                Admin account is not bound to an active school.
            </div>
        );
    }

    const [school, student, rawClasses] = await Promise.all([
        db.school.findUnique({
            where: { id: user.schoolId },
            select: {
                name: true,
                themePrimary: true,
                themeSecondary: true,
                group: { select: { themePrimary: true, themeSecondary: true } },
            },
        }),
        db.studentProfile.findFirst({
            where: { id, schoolId: user.schoolId },
            include: {
                class: { select: { id: true, name: true } },
                classArm: { select: { id: true, name: true } },
                _count: {
                    select: {
                        scores: true,
                        omrResultItems: true,
                    },
                },
            },
        }),
        db.class.findMany({
            where: { schoolId: user.schoolId },
            select: {
                id: true,
                name: true,
                arms: {
                    select: { id: true, name: true, classId: true },
                    orderBy: { name: "asc" },
                },
            },
            orderBy: { name: "asc" },
        }),
    ]);

    if (!student) {
        notFound();
    }

    const schoolThemeColor =
        resolveEffectiveSchoolBranding(school, school?.group).themePrimary || "#141f52";
    const classes = rawClasses.map((c) => ({ id: c.id, name: c.name }));
    const allArms = rawClasses.flatMap((c) => c.arms);

    const statusBadgeClass = (st: string) => {
        switch (st) {
            case "ACTIVE":
                return "bg-emerald-50 text-emerald-700 border-emerald-200";
            case "EXPELLED":
                return "bg-rose-50 text-rose-700 border-rose-200";
            default:
                return "bg-slate-100 text-slate-600 border-slate-200";
        }
    };

    return (
        <div className="space-y-6 pb-16 max-w-6xl mx-auto">
            {/* Breadcrumb */}
            <div className="flex items-center justify-between">
                <Link
                    href="/admin/students"
                    className="text-sm font-bold text-primary hover:underline transition-colors flex items-center gap-1.5"
                >
                    &larr; Back to Student Directory
                </Link>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 bg-slate-100 px-3 py-1 rounded-full border border-slate-200">
                    {school?.name || "School Portal"}
                </span>
            </div>

            {/* Hero Record Header */}
            <div className="rounded-3xl bg-white shadow-sm p-5 sm:p-7 border-2 border-primary ring-2 ring-primary/15 ring-offset-2 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase bg-primary/10 text-primary border border-primary/20">
                        Student Bio-Data Record
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-slate-900">
                            {student.fullName}
                        </h1>
                        <span
                            className={`inline-flex items-center rounded-lg px-2.5 py-0.5 text-xs font-bold border ${statusBadgeClass(
                                student.status
                            )}`}
                        >
                            {student.status}
                        </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
                        Candidate / Exam ID:{" "}
                        <span className="font-mono font-bold text-violet-900 bg-violet-50 px-2 py-0.5 rounded border border-violet-200">
                            {student.admissionNumber}
                        </span>{" "}
                        &bull; Academic Placement:{" "}
                        <span className="font-bold text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/20">
                            {student.class?.name || "Unassigned"}
                            {student.classArm ? ` (${student.classArm.name})` : ""}
                        </span>
                    </p>
                </div>

                {/* Record Quick Stats */}
                <div className="grid grid-cols-2 gap-3 shrink-0 border-t md:border-t-0 pt-4 md:pt-0 border-primary/15">
                    <div className="px-3.5 py-2.5 rounded-2xl bg-white border border-slate-200 border-t-4 border-t-primary shadow-xs text-center">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">OMR Graded</p>
                        <p className="text-xl font-black text-slate-900 tabular-nums mt-0.5">
                            {student._count.omrResultItems}
                        </p>
                    </div>
                    <div className="px-3.5 py-2.5 rounded-2xl bg-white border border-slate-200 border-t-4 border-t-indigo-600 shadow-xs text-center">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Term Scores</p>
                        <p className="text-xl font-black text-slate-900 tabular-nums mt-0.5">
                            {student._count.scores}
                        </p>
                    </div>
                </div>
            </div>

            {/* Profile Form & Sidebar */}
            <StudentProfileForm
                student={student}
                classes={classes}
                allArms={allArms}
                themePrimary={schoolThemeColor}
            />
        </div>
    );
}
