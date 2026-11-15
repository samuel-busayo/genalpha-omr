import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma as db } from "@/lib/db";
import { ScanLine, Building2, CheckCircle2, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default async function DirectorOmrExamsPage() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) redirect("/login");
    const user = session.user as any;
    if (user.role !== "DIRECTOR" && user.role !== "SUPERADMIN") redirect("/login");

    const director = await db.directorProfile.findUnique({
        where: { userId: user.id },
        include: { group: true },
    });

    if (!director?.group) {
        return <div className="p-8 font-bold text-rose-600">School Group not found.</div>;
    }

    const campuses = await db.school.findMany({
        where: { groupId: director.groupId },
        orderBy: { createdAt: "asc" },
    });
    const campusIds = campuses.map((c) => c.id);

    const exams = await (db as any).omrExam.findMany({
        where: { schoolId: { in: campusIds } },
        orderBy: { createdAt: "desc" },
        include: {
            school: { select: { id: true, name: true, campusName: true } },
            subject: { select: { name: true, code: true } },
            class: { select: { name: true } },
            classArm: { select: { name: true } },
            _count: { select: { resultItems: true, packages: true } },
        },
    });

    return (
        <div className="space-y-6 pb-12">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200 mb-2">
                    <Building2 className="h-3 w-3" /> Multi-Campus OMR Oversight
                </div>
                <h1 className="text-2xl font-black text-slate-900">
                    Group-Wide OMR Examinations ({exams.length})
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
                    Monitor all OMR examinations, published `.omrpkg` packages, and graded sheets across {campuses.length} campus(es).
                </p>
            </div>

            <Card className="rounded-3xl border-slate-200 bg-white overflow-hidden shadow-xs">
                <CardHeader className="border-b border-slate-100 bg-slate-50/50 px-6 py-4">
                    <CardTitle className="text-base font-black text-slate-900">
                        OMR Examinations Across Campuses
                    </CardTitle>
                    <CardDescription className="text-xs">
                        Executive view of OMR papers and grading progress per campus.
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    {exams.length === 0 ? (
                        <div className="p-12 text-center space-y-2">
                            <ScanLine className="h-10 w-10 text-slate-400 mx-auto" />
                            <div className="text-sm font-bold text-slate-800">No OMR Examinations Created</div>
                            <p className="text-xs text-slate-500">
                                OMR Examinations created by campus administrators will appear here.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-100 text-[11px] font-black uppercase tracking-wider text-slate-500 bg-slate-50/50">
                                        <th className="py-3.5 px-5">Examination</th>
                                        <th className="py-3.5 px-4">Campus</th>
                                        <th className="py-3.5 px-4">Class & Subject</th>
                                        <th className="py-3.5 px-4">Questions</th>
                                        <th className="py-3.5 px-4">Graded Sheets</th>
                                        <th className="py-3.5 px-5">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                    {exams.map((exam: any) => (
                                        <tr key={exam.id} className="hover:bg-slate-50/70">
                                            <td className="py-4 px-5">
                                                <div className="font-bold text-slate-900">{exam.title}</div>
                                                <div className="font-mono text-[11px] text-indigo-700">
                                                    {exam.examCode}
                                                </div>
                                            </td>
                                            <td className="py-4 px-4">
                                                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                                                    {exam.school?.campusName || exam.school?.name}
                                                </span>
                                            </td>
                                            <td className="py-4 px-4">
                                                <div className="font-bold text-slate-800">{exam.subject?.name}</div>
                                                <div className="text-slate-500">
                                                    {exam.class?.name}{" "}
                                                    {exam.classArm?.name ? `(${exam.classArm.name})` : ""}
                                                </div>
                                            </td>
                                            <td className="py-4 px-4 font-bold">
                                                {exam.totalQuestions} ({exam.optionsCount} Opts)
                                            </td>
                                            <td className="py-4 px-4 font-black text-emerald-700">
                                                {exam._count?.resultItems || 0} Sheets
                                            </td>
                                            <td className="py-4 px-5">
                                                <span
                                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                                        exam.status === "PUBLISHED"
                                                            ? "bg-emerald-100 text-emerald-800"
                                                            : "bg-amber-100 text-amber-800"
                                                    }`}
                                                >
                                                    {exam.status === "PUBLISHED" ? (
                                                        <CheckCircle2 className="h-3 w-3" />
                                                    ) : (
                                                        <Clock className="h-3 w-3" />
                                                    )}
                                                    {exam.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
