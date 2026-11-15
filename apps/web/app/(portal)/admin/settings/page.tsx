import { prisma as db } from "@/lib/db";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Building2, ShieldCheck, Lock } from "lucide-react";
import { SettingsForm } from "./settings-form";

export default async function SettingsPage() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) redirect("/login");
    const user = session.user as any;
    if (user.role !== "ADMIN" && user.role !== "SUPERADMIN") redirect("/login");
    if (!user.schoolId) return <div className="p-10 font-bold text-rose-500">Error: Admin not bound to a school database.</div>;

    const school = await db.school.findUnique({ 
        where: { id: user.schoolId },
        include: { group: true }
    });
    if (!school) return <div className="p-10 font-bold text-rose-500">Critical Error: School record missing.</div>;

    // ── Multi-Campus Unauthorized Modal View ────────────────────────────────
    // Multi-campus institution settings are restricted to School Directors
    if (school.groupId) {
        const institutionName = school.group?.name || school.name;
        const campusName = school.campusName || "This Campus";

        return (
            <div className="max-w-2xl mx-auto py-10 animate-in fade-in duration-500">
                <Card className="border-amber-200 bg-amber-50/30 rounded-3xl overflow-hidden shadow-lg shadow-amber-900/5">
                    <CardHeader className="bg-white border-b border-amber-100 p-8 text-center flex flex-col items-center">
                        <div className="h-16 w-16 bg-amber-100 text-amber-700 rounded-2xl flex items-center justify-center mb-4 ring-8 ring-amber-50">
                            <Lock className="h-8 w-8" />
                        </div>
                        <CardTitle className="text-2xl font-black text-slate-900 tracking-tight">
                            Institutional Settings Managed by Director
                        </CardTitle>
                        <CardDescription className="text-slate-500 mt-2 text-sm max-w-md">
                            Platform settings, institutional branding (name, logo, theme), and subscription configurations are managed globally by your <strong>School Director</strong>.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-8 space-y-6">
                        <div className="bg-white p-5 rounded-2xl border border-amber-200/70 space-y-3">
                            <div className="flex items-center justify-between text-xs pb-3 border-b border-slate-100">
                                <span className="font-bold text-slate-500 uppercase tracking-widest">Institution</span>
                                <span className="font-bold text-slate-900">{institutionName}</span>
                            </div>
                            <div className="flex items-center justify-between text-xs pb-3 border-b border-slate-100">
                                <span className="font-bold text-slate-500 uppercase tracking-widest">Your Assigned Campus</span>
                                <span className="font-bold text-primary">{campusName}</span>
                            </div>
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-500 uppercase tracking-widest">Access Level</span>
                                <span className="font-bold text-slate-700">Campus Administrator</span>
                            </div>
                        </div>

                        <div className="text-xs text-slate-600 leading-relaxed font-medium bg-amber-100/50 p-4 rounded-xl border border-amber-200/60">
                            <strong>Notice:</strong> As a Campus Admin, your administrative scope includes candidate enrollments, examiner management, class arm assignments, and OMR examination management for <strong>{campusName}</strong>. If you require institutional changes, please contact your School Director.
                        </div>

                        <div className="pt-2 flex justify-center">
                            <Button asChild className="rounded-xl px-8 font-black uppercase tracking-widest text-xs h-11 bg-primary text-white hover:bg-primary/90 shadow-md shadow-primary/20">
                                <Link href="/admin">
                                    Return to Campus Dashboard
                                </Link>
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-500 pb-10 max-w-4xl">
            <div>
                <h1 className="text-3xl font-bold tracking-tight text-slate-900">Platform Settings</h1>
                <p className="text-slate-500 mt-1">Manage your institution&apos;s profile, domains, and global preferences.</p>
            </div>

            <div className="grid gap-8">
                {/* School Profile Card — interactive form */}
                <Card className="shadow-sm border-slate-200 rounded-2xl overflow-hidden">
                    <CardHeader className="bg-white border-b px-6 py-5 flex flex-row items-center gap-4">
                        <div className="p-3 bg-primary/10 text-primary rounded-xl">
                            <Building2 className="h-6 w-6" />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-bold text-slate-900">Institutional Profile</CardTitle>
                            <CardDescription>Public-facing details for your portal.</CardDescription>
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 bg-slate-50/50">
                        <SettingsForm school={{ name: school.name, subdomain: school.subdomain, logoUrl: school.logoUrl, themePrimary: school.themePrimary, themeSecondary: school.themeSecondary }} />
                    </CardContent>
                </Card>

                {/* Security & Subscription */}
                <Card className="shadow-sm border-slate-200 rounded-2xl overflow-hidden">
                    <CardHeader className="bg-white border-b px-6 py-5 flex flex-row items-center gap-4">
                        <div className="p-3 bg-slate-100 text-slate-600 rounded-xl">
                            <ShieldCheck className="h-6 w-6" />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-bold text-slate-900">Security & Billing</CardTitle>
                            <CardDescription>Manage active subscription and admin accounts.</CardDescription>
                        </div>
                    </CardHeader>
                    <CardContent className="p-6 bg-slate-50/50">
                        <div className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-xl">
                            <div>
                                <h4 className="font-bold text-slate-900">Current Plan</h4>
                                <p className="text-sm font-medium text-emerald-600">Enterprise Edition (Active)</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
