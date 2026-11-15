import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma as db } from "@/lib/db";
import { FileCheck2, Building2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default async function DirectorOmrResultsPage() {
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

    const results = await (db as any).resultItem.findMany({
        where: { schoolId: { in: campusIds } },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: {
            school: { select: { id: true, name: true, campusName: true } },
            exam: { select: { title: true, examCode: true, passingScore: true } },
            student: { select: { fullName: true } },
        },
    });

    return (
        <div className="space-y-6 pb-12">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 mb-2">
                    <Building2 className="h-3 w-3" /> Multi-Campus OMR Results
                </div>
                <h1 className="text-2xl font-black text-slate-900">
                    Group-Wide Graded OMR Sheets ({results.length})
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
                    Cross-campus OMR grading feed across {campuses.length} campus(es) in {director.group.name}.
                </p>
            </div>

            <Card className="rounded-3xl border-slate-200 bg-white overflow-hidden shadow-xs">
                <CardHeader className="border-b border-slate-100 bg-slate-50/50 px-6 py-4">
                    <CardTitle className="text-base font-black text-slate-900">
                        Latest Synced Candidate Sheets
                    </CardTitle>
                    <CardDescription className="text-xs">
                        Real-time feed of candidate sheets synced from the GenAlpha OMR Examiner App across all campuses.
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    {results.length === 0 ? (
                        <div className="p-12 text-center space-y-2">
                            <FileCheck2 className="h-10 w-10 text-slate-400 mx-auto" />
                            <div className="text-sm font-bold text-slate-800">No Graded Sheets Yet</div>
                            <p className="text-xs text-slate-500">
                                Synced OMR results from all campuses will appear here.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-100 text-[11px] font-black uppercase tracking-wider text-slate-500 bg-slate-50/50">
                                        <th className="py-3.5 px-5">Candidate</th>
                                        <th className="py-3.5 px-4">Campus</th>
                                        <th className="py-3.5 px-4">Examination</th>
                                        <th className="py-3.5 px-4">Score</th>
                                        <th className="py-3.5 px-5">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                    {results.map((r: any) => (
                                        <tr key={r.id} className="hover:bg-slate-50/70">
                                            <td className="py-4 px-5">
                                                <div className="font-mono font-black text-slate-900">
                                                    {r.studentIdentifier}
                                                </div>
                                                {r.student && (
                                                    <div className="text-slate-500">
                                                        {r.student.fullName}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-4 px-4">
                                                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                                                    {r.school?.campusName || r.school?.name}
                                                </span>
                                            </td>
                                            <td className="py-4 px-4">
                                                <div className="font-bold text-slate-900">{r.exam?.title}</div>
                                                <div className="font-mono text-[11px] text-slate-500">
                                                    {r.exam?.examCode}
                                                </div>
                                            </td>
                                            <td className="py-4 px-4 font-black text-slate-900">
                                                {r.rawScore} / {r.totalMarks} ({r.percentage}%)
                                            </td>
                                            <td className="py-4 px-5">
                                                {r.flaggedForReview ? (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-800">
                                                        <AlertTriangle className="h-3 w-3" /> Flagged
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800">
                                                        <CheckCircle2 className="h-3 w-3" /> Verified
                                                    </span>
                                                )}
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

