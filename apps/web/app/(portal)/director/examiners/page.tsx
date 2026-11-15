import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma as db } from "@/lib/db";
import { UserCheck, Building2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export default async function DirectorExaminersPage() {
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

    const examiners = await (db as any).examinerProfile.findMany({
        where: { schoolId: { in: campusIds } },
        orderBy: { createdAt: "desc" },
        include: {
            user: { select: { name: true, email: true, lastLoginAt: true } },
            school: { select: { id: true, name: true, campusName: true } },
            _count: { select: { assignedExams: true } },
        },
    });

    return (
        <div className="space-y-6 pb-12">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200 mb-2">
                    <Building2 className="h-3 w-3" /> Multi-Campus Examiner Registry
                </div>
                <h1 className="text-2xl font-black text-slate-900">
                    Group-Wide OMR Examiners ({examiners.length})
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
                    Cross-campus directory of authorized OMR Examiners across {campuses.length} campus(es) in {director.group.name}.
                </p>
            </div>

            <Card className="rounded-3xl border-slate-200 bg-white overflow-hidden shadow-xs">
                <CardHeader className="border-b border-slate-100 bg-slate-50/50 px-6 py-4">
                    <CardTitle className="text-base font-black text-slate-900">
                        Examiners Across All Campuses
                    </CardTitle>
                    <CardDescription className="text-xs">
                        Each examiner is scoped to their specific campus when signing in to the OMR Examiner App.
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    {examiners.length === 0 ? (
                        <div className="p-12 text-center space-y-2">
                            <UserCheck className="h-10 w-10 text-slate-400 mx-auto" />
                            <div className="text-sm font-bold text-slate-800">No Examiners Enrolled Yet</div>
                            <p className="text-xs text-slate-500">
                                Campus Administrators can enroll OMR Examiners from their respective campus portals.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-100 text-[11px] font-black uppercase tracking-wider text-slate-500 bg-slate-50/50">
                                        <th className="py-3.5 px-5">Examiner</th>
                                        <th className="py-3.5 px-4">Campus</th>
                                        <th className="py-3.5 px-4">Examiner Code</th>
                                        <th className="py-3.5 px-4">Assigned Exams</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                    {examiners.map((ex: any) => (
                                        <tr key={ex.id} className="hover:bg-slate-50/70">
                                            <td className="py-4 px-5">
                                                <div className="font-bold text-slate-900">
                                                    {ex.user?.name || `${ex.firstName} ${ex.lastName}`}
                                                </div>
                                                <div className="text-slate-500">{ex.user?.email}</div>
                                            </td>
                                            <td className="py-4 px-4">
                                                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                                                    {ex.school?.campusName || ex.school?.name || "Main Campus"}
                                                </span>
                                            </td>
                                            <td className="py-4 px-4 font-mono font-bold text-indigo-700">
                                                {ex.examinerCode}
                                            </td>
                                            <td className="py-4 px-4 font-bold">
                                                {ex._count?.assignedExams || 0} Exam(s)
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

