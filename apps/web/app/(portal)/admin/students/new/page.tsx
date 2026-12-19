import { prisma as db } from "@/lib/db";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { resolveEffectiveSchoolBranding } from "@/lib/tenant";
import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ArrowLeft, UserPlus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StudentRegistrationForm } from "./student-form";

export default async function AddStudentPage() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) redirect("/login");
    const user = session.user as any;
    if (user.role !== "ADMIN" && user.role !== "SUPERADMIN") redirect("/login");
    if (!user.schoolId) return <div className="p-10 font-bold text-rose-500">Error: Admin not bound to a school database.</div>;

    // Parallel fetch school branding and classes with arms
    const [school, rawClasses] = await Promise.all([
        db.school.findUnique({
            where: { id: user.schoolId },
            select: {
                name: true,
                themePrimary: true,
                themeSecondary: true,
                group: { select: { themePrimary: true, themeSecondary: true } },
            },
        }),
        db.class.findMany({
            where: { schoolId: user.schoolId },
            select: { 
                id: true, 
                name: true,
                arms: {
                    select: { id: true, name: true, classId: true },
                    orderBy: { name: 'asc' }
                }
            },
            orderBy: { name: 'asc' }
        })
    ]);

    const schoolThemeColor =
        resolveEffectiveSchoolBranding(school, school?.group).themePrimary || "#141f52";
    const classes = rawClasses.map(c => ({ id: c.id, name: c.name }));
    const arms = rawClasses.flatMap(c => c.arms);

    return (
        <div className="space-y-6 animate-in fade-in duration-300 pb-12 max-w-5xl mx-auto">
            {/* Header with School Primary Double Outline */}
            <div 
                className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm flex items-center justify-between gap-4"
                style={{ 
                    border: `2px solid ${schoolThemeColor}`, 
                    outline: `2px solid ${schoolThemeColor}33`, 
                    outlineOffset: '2px' 
                }}
            >
                <div className="flex items-center gap-4">
                    <Button 
                        variant="outline" 
                        size="icon" 
                        className="h-10 w-10 shrink-0 border-slate-200 text-slate-500 hover:text-slate-900 shadow-sm rounded-xl" 
                        asChild
                    >
                        <Link href="/admin/students">
                            <ArrowLeft className="h-5 w-5" />
                        </Link>
                    </Button>
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider mb-1 bg-slate-100 text-slate-700">
                            <UserPlus className="h-3.5 w-3.5" style={{ color: schoolThemeColor }} />
                            Student Enrollment
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                            Enroll New Student
                        </h1>
                        <p className="text-slate-500 text-xs sm:text-sm mt-0.5 font-medium">
                            Create a new student profile and issue portal credentials for <span className="font-bold text-slate-700">{school?.name || "School Portal"}</span>.
                        </p>
                    </div>
                </div>
            </div>

            <Card className="shadow-sm border border-slate-200 overflow-hidden rounded-2xl bg-white">
                <CardHeader className="bg-white border-b border-slate-100 px-8 py-6">
                    <div className="flex items-center gap-3">
                        <div 
                            className="p-3 rounded-xl"
                            style={{ backgroundColor: `${schoolThemeColor}15`, color: schoolThemeColor }}
                        >
                            <UserPlus className="h-6 w-6" />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-extrabold text-slate-900">Student Identity & Placement</CardTitle>
                            <CardDescription className="font-medium mt-1">Please ensure information matches official school records.</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 bg-white">
                    <StudentRegistrationForm classes={classes} allArms={arms} />
                </CardContent>
            </Card>
        </div>
    );
}
