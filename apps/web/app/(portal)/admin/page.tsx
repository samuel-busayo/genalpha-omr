import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Users,
    GraduationCap,
    Plus,
    BookOpen,
    Clock,
    ChevronRight,
    UserCheck,
    FileCheck2,
    Calendar,
    ShieldCheck,
    Settings2,
    ArrowUpRight,
    CheckCircle2,
    AlertCircle,
    ScanLine,
    PackageCheck,
    AlertTriangle,
} from "lucide-react";
import Link from "next/link";
import { prisma as db } from "@/lib/db";
import { formatStudentListName } from "@/lib/utils";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SetupWizard } from "@/components/onboarding/setup-wizard";
import { getOmrAppReleaseInfo } from "@/lib/omr-app-release";

export default async function AdminDashboardPage() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        redirect("/login");
    }
    const user = session.user as any;

    if (user.role !== "ADMIN" && user.role !== "SUPERADMIN") {
        redirect("/login");
    }

    if (!user.schoolId) {
        return (
            <div className="p-10 font-bold text-rose-500 bg-rose-50 rounded-2xl border border-rose-200">
                Error: Administrator account is not linked to an active school profile.
            </div>
        );
    }

    const schoolId = user.schoolId;

    const [
        examinerCount,
        classCount,
        armCount,
        omrExamCount,
        publishedExamsCount,
        packageCount,
        gradedSheetsCount,
        openConflictsCount,
        latestStudents,
        activeSessionData,
        recentOmrExams,
        openConflicts,
        schoolInfo,
        dbUser,
        genderStats,
    ] = await Promise.all([
        (db as any).examinerProfile.count({ where: { schoolId } }).catch(() => 0),
        db.class.count({ where: { schoolId } }).catch(() => 0),
        (db as any).classArm.count({ where: { class: { schoolId } } }).catch(() => 0),
        (db as any).omrExam.count({ where: { schoolId } }).catch(() => 0),
        (db as any).omrExam
            .count({ where: { schoolId, status: { in: ["PUBLISHED", "ACTIVE"] } } })
            .catch(() => 0),
        (db as any).examPackage.count({ where: { schoolId } }).catch(() => 0),
        (db as any).resultItem.count({ where: { schoolId } }).catch(() => 0),
        (db as any).resultConflict.count({ where: { schoolId, status: "OPEN" } }).catch(() => 0),
        db.studentProfile
            .findMany({
                where: { schoolId },
                take: 5,
                orderBy: { createdAt: "desc" },
                select: {
                    id: true,
                    fullName: true,
                    admissionNumber: true,
                    createdAt: true,
                    class: { select: { name: true } },
                    classArm: { select: { name: true } },
                },
            })
            .catch(() => []),
        (db as any).academicSession
            .findFirst({
                where: { schoolId, isActive: true },
                include: { terms: { where: { isActive: true } } },
            })
            .catch(() => null),
        (db as any).omrExam
            .findMany({
                where: { schoolId },
                take: 5,
                orderBy: { createdAt: "desc" },
                include: {
                    subject: { select: { name: true, code: true } },
                    class: { select: { name: true } },
                    classArm: { select: { name: true } },
                    _count: { select: { resultItems: true, packages: true } },
                },
            })
            .catch(() => []),
        (db as any).resultConflict
            .findMany({
                where: { schoolId, status: "OPEN" },
                take: 5,
                orderBy: { createdAt: "desc" },
            })
            .catch(() => []),
        (db as any).school
            .findUnique({
                where: { id: schoolId },
                select: {
                    name: true,
                    campusName: true,
                    groupId: true,
                    logoUrl: true,
                    themePrimary: true,
                    themeSecondary: true,
                    onboardingCompleted: true,
                    group: {
                        select: {
                            name: true,
                            logoUrl: true,
                            themePrimary: true,
                            themeSecondary: true,
                        },
                    },
                },
            })
            .catch(() => null),
        db.user
            .findUnique({
                where: { id: user.id },
                select: { name: true, adminProfile: { select: { roleTitle: true } } },
            })
            .catch(() => null),
        db.studentProfile
            .groupBy({
                by: ["sex"],
                where: { schoolId },
                _count: { _all: true },
            })
            .catch(() => []),
    ]);

    const studentCount = Array.isArray(genderStats)
        ? (genderStats as any[]).reduce((acc: number, curr: any) => acc + (curr._count?._all || 0), 0)
        : 0;

    const activeSession = activeSessionData ? activeSessionData.name : "Not Set";
    const activeTerm = activeSessionData?.terms?.[0] ? activeSessionData.terms[0].name : "Not Set";
    const adminName = dbUser?.name || user.name || "Administrator";
    const roleTitle = dbUser?.adminProfile?.roleTitle || "School Administrator";
    const schoolLogoUrl = schoolInfo?.logoUrl || schoolInfo?.group?.logoUrl || null;
    const schoolThemeColor =
        schoolInfo?.themePrimary || schoolInfo?.group?.themePrimary || "hsl(var(--primary))";
    const needsOnboarding = schoolInfo && schoolInfo.onboardingCompleted === false && classCount === 0;

    const maleCount = Array.isArray(genderStats)
        ? (genderStats as any[]).find((g) => (g.sex || "").toLowerCase() === "male")?._count?._all || 0
        : 0;
    const femaleCount = Array.isArray(genderStats)
        ? (genderStats as any[]).find((g) => (g.sex || "").toLowerCase() === "female")?._count?._all || 0
        : 0;

    const getInitials = (name: string) =>
        (name || "ST")
            .split(" ")
            .filter(Boolean)
            .map((n) => n[0])
            .slice(0, 2)
            .join("")
            .toUpperCase();

    const formatDate = (date: Date | string | null | undefined) => {
        if (!date) return "Recently";
        try {
            return new Date(date).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
            });
        } catch {
            return "Recently";
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 pb-12">
            {/* ONBOARDING WIZARD MODAL IF NOT COMPLETED */}
            {needsOnboarding && (
                <SetupWizard
                    schoolName={schoolInfo?.group?.name || schoolInfo?.name || "Your Institution"}
                    campusName={schoolInfo?.campusName}
                    isMultiCampusChild={Boolean(schoolInfo?.groupId)}
                    initialPrimary={schoolInfo?.themePrimary || schoolInfo?.group?.themePrimary}
                    initialSecondary={schoolInfo?.themeSecondary || schoolInfo?.group?.themeSecondary}
                />
            )}

            {/* ── EXECUTIVE HERO COMMAND BANNER ──── */}
            <div
                className="relative overflow-hidden rounded-3xl bg-white shadow-sm p-6 md:p-8"
                style={{
                    border: `2px solid ${schoolThemeColor}`,
                    outline: `2px solid ${schoolThemeColor}33`,
                    outlineOffset: "2px",
                }}
            >
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="space-y-3 max-w-2xl">
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] md:text-xs font-black tracking-wider uppercase bg-slate-100 text-slate-800 border border-slate-200">
                                <ShieldCheck className="h-3.5 w-3.5 text-slate-600" />
                                {roleTitle}
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] md:text-xs font-black tracking-wider uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <ScanLine className="h-3.5 w-3.5" />
                                GenAlpha OMR Engine v{getOmrAppReleaseInfo().version}
                            </span>
                        </div>

                        <div className="flex items-start gap-3.5">
                            {schoolLogoUrl && (
                                <div className="h-14 w-14 rounded-2xl border border-slate-200 bg-white p-1.5 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={schoolLogoUrl}
                                        alt={`${schoolInfo?.name || "School"} Logo`}
                                        className="w-full h-full object-contain"
                                    />
                                </div>
                            )}
                            <div>
                                <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-tight text-slate-900">
                                    Welcome back, {adminName}
                                </h1>
                                <p className="text-slate-600 text-sm md:text-base font-medium mt-1 leading-relaxed">
                                    {schoolInfo?.name
                                        ? `${schoolInfo.name}${schoolInfo.campusName ? ` (${schoolInfo.campusName})` : ""} OMR Portal`
                                        : "GenAlpha OMR Portal"}{" "}
                                    • Create exams, print answer sheets, and track examiner grading in one place.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <div className="px-3 py-1.5 rounded-xl bg-slate-100/80 border border-slate-200/80 text-xs font-semibold text-slate-700 flex items-center gap-2">
                                <Calendar className="h-3.5 w-3.5 text-slate-600" />
                                <span className="text-slate-500 font-normal">Session:</span>
                                <strong className="text-slate-900 font-bold">{activeSession}</strong>
                            </div>
                            <div className="px-3 py-1.5 rounded-xl bg-slate-100/80 border border-slate-200/80 text-xs font-semibold text-slate-700 flex items-center gap-2">
                                <Clock className="h-3.5 w-3.5 text-slate-600" />
                                <span className="text-slate-500 font-normal">Term:</span>
                                <strong className="text-slate-900 font-bold">{activeTerm}</strong>
                            </div>
                            <div className="px-3 py-1.5 rounded-xl bg-slate-100/80 border border-slate-200/80 text-xs font-semibold text-slate-700 flex items-center gap-2">
                                <GraduationCap className="h-3.5 w-3.5 text-slate-600" />
                                <span className="text-slate-500 font-normal">Candidates:</span>
                                <strong className="text-slate-900 font-bold">{studentCount.toLocaleString()} Students</strong>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
                        <Button
                            className="text-white font-bold text-xs uppercase tracking-wider px-5 h-11 rounded-xl shadow-sm transition-all hover:-translate-y-0.5"
                            style={{ backgroundColor: schoolThemeColor }}
                            asChild
                        >
                            <Link href="/admin/exams">
                                <Plus className="mr-1.5 h-4 w-4" /> Create OMR Exam
                            </Link>
                        </Button>
                        <Button
                            variant="outline"
                            className="bg-white hover:bg-slate-50 text-slate-700 border-slate-200 font-bold text-xs uppercase tracking-wider px-5 h-11 rounded-xl"
                            asChild
                        >
                            <Link href="/admin/examiners">
                                <UserCheck className="mr-1.5 h-4 w-4" /> Examiners
                            </Link>
                        </Button>
                        <Button
                            variant="outline"
                            className="bg-white hover:bg-slate-50 text-slate-700 border-slate-200 font-bold text-xs uppercase tracking-wider px-4 h-11 rounded-xl"
                            asChild
                        >
                            <Link href="/admin/results">
                                <FileCheck2 className="mr-1.5 h-4 w-4 text-slate-700" /> Results
                            </Link>
                        </Button>
                    </div>
                </div>
            </div>

            {/* ── CORE METRICS STATS GRID ──────────────────────────────────── */}
            <div className="grid gap-3 sm:gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
                <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white group rounded-2xl">
                    <CardContent className="p-4 sm:p-5">
                        <div className="flex items-center justify-between pb-3">
                            <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Candidates</span>
                            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                                <GraduationCap className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-slate-900">{studentCount.toLocaleString()}</div>
                        <div className="flex items-center gap-1.5 mt-2.5 text-[10px] sm:text-[11px] font-semibold text-slate-500">
                            <span className="text-indigo-600 font-bold">{maleCount}M</span>
                            <span>•</span>
                            <span className="text-purple-600 font-bold">{femaleCount}F</span>
                            <span>enrolled</span>
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white group rounded-2xl">
                    <CardContent className="p-4 sm:p-5">
                        <div className="flex items-center justify-between pb-3">
                            <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">OMR Examiners</span>
                            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                                <UserCheck className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-slate-900">{examinerCount.toLocaleString()}</div>
                        <div className="flex items-center gap-1 mt-2.5 text-[10px] sm:text-[11px] font-semibold text-emerald-600">
                            <span>Authorized scanners</span>
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white group rounded-2xl">
                    <CardContent className="p-4 sm:p-5">
                        <div className="flex items-center justify-between pb-3">
                            <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Class Streams</span>
                            <div className="p-2 bg-violet-50 text-violet-600 rounded-xl">
                                <BookOpen className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-slate-900">{classCount.toLocaleString()}</div>
                        <div className="flex items-center gap-1 mt-2.5 text-[10px] sm:text-[11px] font-semibold text-slate-500">
                            <span>{armCount} Class arm{armCount !== 1 ? "s" : ""}</span>
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white group rounded-2xl">
                    <CardContent className="p-4 sm:p-5">
                        <div className="flex items-center justify-between pb-3">
                            <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">OMR Exams</span>
                            <div className="p-2 bg-sky-50 text-sky-600 rounded-xl">
                                <ScanLine className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-slate-900">{omrExamCount.toLocaleString()}</div>
                        <div className="flex items-center gap-1 mt-2.5 text-[10px] sm:text-[11px] font-semibold text-sky-600">
                            <span>{publishedExamsCount} Published</span>
                        </div>
                    </CardContent>
                </Card>

                <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white group rounded-2xl">
                    <CardContent className="p-4 sm:p-5">
                        <div className="flex items-center justify-between pb-3">
                            <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">.omrpkg Bundles</span>
                            <div className="p-2 bg-teal-50 text-teal-600 rounded-xl">
                                <PackageCheck className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-slate-900">{packageCount.toLocaleString()}</div>
                        <div className="flex items-center gap-1 mt-2.5 text-[10px] sm:text-[11px] font-semibold text-teal-600">
                            <span>Signed offline manifests</span>
                        </div>
                    </CardContent>
                </Card>

                <Card
                    className={`border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white group rounded-2xl ${
                        openConflictsCount > 0 ? "ring-2 ring-amber-400/40 bg-amber-50/20" : ""
                    }`}
                >
                    <CardContent className="p-4 sm:p-5">
                        <div className="flex items-center justify-between pb-3">
                            <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">Graded Sheets</span>
                            <div
                                className={`p-2 rounded-xl ${
                                    openConflictsCount > 0 ? "bg-amber-100 text-amber-700" : "bg-rose-50 text-rose-600"
                                }`}
                            >
                                <FileCheck2 className="h-4 w-4" />
                            </div>
                        </div>
                        <div className="text-2xl sm:text-3xl font-black text-slate-900">
                            {gradedSheetsCount.toLocaleString()}
                        </div>
                        <div className="flex items-center gap-1 mt-2.5 text-[10px] sm:text-[11px] font-semibold">
                            {openConflictsCount > 0 ? (
                                <span className="text-amber-700 font-bold flex items-center gap-1">
                                    <AlertCircle className="h-3 w-3" /> {openConflictsCount} Conflict{openConflictsCount !== 1 ? "s" : ""}
                                </span>
                            ) : (
                                <span className="text-emerald-600 font-bold flex items-center gap-1">
                                    <CheckCircle2 className="h-3 w-3" /> Zero conflicts
                                </span>
                            )}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* ── QUICK OPERATIONS COMMAND HUB ────────────────────────────── */}
            <div className="space-y-3">
                <div>
                    <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">
                        OMR Operations Command Hub
                    </h2>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                        Direct shortcuts to OMR exam authoring, answer keys, bubble sheet printing, examiner provisioning, and result reconciliation.
                    </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                    <Link
                        href="/admin/exams"
                        className="group p-4 bg-white hover:bg-indigo-50/40 rounded-2xl border border-slate-200 hover:border-indigo-300 shadow-xs transition-all flex flex-col justify-between"
                    >
                        <div className="flex items-center justify-between">
                            <div className="h-10 w-10 rounded-xl bg-indigo-50 group-hover:bg-indigo-600 group-hover:text-white text-indigo-600 flex items-center justify-center transition-colors">
                                <ScanLine className="h-5 w-5" />
                            </div>
                            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-600" />
                        </div>
                        <div className="mt-3">
                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-indigo-600">OMR Examinations</h3>
                            <p className="text-[11px] text-slate-500 font-medium mt-0.5 line-clamp-1">
                                Create exams, answer keys & print bubble sheets
                            </p>
                        </div>
                    </Link>

                    <Link
                        href="/admin/examiners"
                        className="group p-4 bg-white hover:bg-emerald-50/40 rounded-2xl border border-slate-200 hover:border-emerald-300 shadow-xs transition-all flex flex-col justify-between"
                    >
                        <div className="flex items-center justify-between">
                            <div className="h-10 w-10 rounded-xl bg-emerald-50 group-hover:bg-emerald-600 group-hover:text-white text-emerald-600 flex items-center justify-center transition-colors">
                                <UserCheck className="h-5 w-5" />
                            </div>
                            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-emerald-600" />
                        </div>
                        <div className="mt-3">
                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-600">OMR Examiners</h3>
                            <p className="text-[11px] text-slate-500 font-medium mt-0.5 line-clamp-1">
                                Enroll examiners & generate OMR App credentials
                            </p>
                        </div>
                    </Link>

                    <Link
                        href="/admin/packages"
                        className="group p-4 bg-white hover:bg-teal-50/40 rounded-2xl border border-slate-200 hover:border-teal-300 shadow-xs transition-all flex flex-col justify-between"
                    >
                        <div className="flex items-center justify-between">
                            <div className="h-10 w-10 rounded-xl bg-teal-50 group-hover:bg-teal-600 group-hover:text-white text-teal-600 flex items-center justify-center transition-colors">
                                <PackageCheck className="h-5 w-5" />
                            </div>
                            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-teal-600" />
                        </div>
                        <div className="mt-3">
                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-teal-600">Offline Packages</h3>
                            <p className="text-[11px] text-slate-500 font-medium mt-0.5 line-clamp-1">
                                Signed .omrpkg manifests for offline grading
                            </p>
                        </div>
                    </Link>

                    <Link
                        href="/admin/results"
                        className="group p-4 bg-white hover:bg-amber-50/40 rounded-2xl border border-slate-200 hover:border-amber-300 shadow-xs transition-all flex flex-col justify-between"
                    >
                        <div className="flex items-center justify-between">
                            <div className="h-10 w-10 rounded-xl bg-amber-50 group-hover:bg-amber-600 group-hover:text-white text-amber-600 flex items-center justify-center transition-colors">
                                <FileCheck2 className="h-5 w-5" />
                            </div>
                            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-amber-600" />
                        </div>
                        <div className="mt-3">
                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-amber-600">Results & Conflicts</h3>
                            <p className="text-[11px] text-slate-500 font-medium mt-0.5 line-clamp-1">
                                Inspect scanned sheets, overrides & conflict queue
                            </p>
                        </div>
                    </Link>

                    <Link
                        href="/admin/students"
                        className="group p-4 bg-white hover:bg-sky-50/40 rounded-2xl border border-slate-200 hover:border-sky-300 shadow-xs transition-all flex flex-col justify-between"
                    >
                        <div className="flex items-center justify-between">
                            <div className="h-10 w-10 rounded-xl bg-sky-50 group-hover:bg-sky-600 group-hover:text-white text-sky-600 flex items-center justify-center transition-colors">
                                <GraduationCap className="h-5 w-5" />
                            </div>
                            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-sky-600" />
                        </div>
                        <div className="mt-3">
                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-sky-600">Student Registry</h3>
                            <p className="text-[11px] text-slate-500 font-medium mt-0.5 line-clamp-1">
                                Enroll candidates & manage admission numbers
                            </p>
                        </div>
                    </Link>

                    <Link
                        href="/admin/academics"
                        className="group p-4 bg-white hover:bg-violet-50/40 rounded-2xl border border-slate-200 hover:border-violet-300 shadow-xs transition-all flex flex-col justify-between"
                    >
                        <div className="flex items-center justify-between">
                            <div className="h-10 w-10 rounded-xl bg-violet-50 group-hover:bg-violet-600 group-hover:text-white text-violet-600 flex items-center justify-center transition-colors">
                                <BookOpen className="h-5 w-5" />
                            </div>
                            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-violet-600" />
                        </div>
                        <div className="mt-3">
                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-violet-600">Academic Structure</h3>
                            <p className="text-[11px] text-slate-500 font-medium mt-0.5 line-clamp-1">
                                Sessions, terms, classes, arms & subjects
                            </p>
                        </div>
                    </Link>

                    <Link
                        href="/admin/administrators"
                        className="group p-4 bg-white hover:bg-rose-50/40 rounded-2xl border border-slate-200 hover:border-rose-300 shadow-xs transition-all flex flex-col justify-between"
                    >
                        <div className="flex items-center justify-between">
                            <div className="h-10 w-10 rounded-xl bg-rose-50 group-hover:bg-rose-600 group-hover:text-white text-rose-600 flex items-center justify-center transition-colors">
                                <Users className="h-5 w-5" />
                            </div>
                            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-rose-600" />
                        </div>
                        <div className="mt-3">
                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-rose-600">Co-Administrators</h3>
                            <p className="text-[11px] text-slate-500 font-medium mt-0.5 line-clamp-1">
                                Manage campus administrative personnel
                            </p>
                        </div>
                    </Link>

                    <Link
                        href="/admin/settings"
                        className="group p-4 bg-white hover:bg-slate-100 rounded-2xl border border-slate-200 hover:border-slate-400 shadow-xs transition-all flex flex-col justify-between"
                    >
                        <div className="flex items-center justify-between">
                            <div className="h-10 w-10 rounded-xl bg-slate-100 group-hover:bg-slate-800 group-hover:text-white text-slate-700 flex items-center justify-center transition-colors">
                                <Settings2 className="h-5 w-5" />
                            </div>
                            <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-slate-800" />
                        </div>
                        <div className="mt-3">
                            <h3 className="text-sm font-bold text-slate-900 group-hover:text-slate-800">Portal Branding</h3>
                            <p className="text-[11px] text-slate-500 font-medium mt-0.5 line-clamp-1">
                                School logo, theme colors & security settings
                            </p>
                        </div>
                    </Link>
                </div>
            </div>

            {/* ── TWO-COLUMN OPERATIONAL WORKLISTS ─────────────────────────── */}
            <div className="grid gap-6 lg:grid-cols-7 items-start">
                {/* Column 1 (4/7): Recent OMR Examinations */}
                <Card className="lg:col-span-4 border-slate-200/90 shadow-sm rounded-3xl overflow-hidden bg-white">
                    <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-5 py-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="h-9 w-9 rounded-xl bg-indigo-500/10 text-indigo-700 flex items-center justify-center">
                                    <ScanLine className="h-5 w-5" />
                                </div>
                                <div>
                                    <CardTitle className="text-base font-black text-slate-900 tracking-tight">
                                        OMR Examinations & Answer Keys
                                    </CardTitle>
                                    <CardDescription className="text-xs text-slate-500 font-medium">
                                        Latest OMR papers, offline `.omrpkg` packages, and graded sheets.
                                    </CardDescription>
                                </div>
                            </div>
                            <Button variant="ghost" size="sm" className="text-primary font-bold text-xs hover:bg-primary/10 rounded-xl" asChild>
                                <Link href="/admin/exams">
                                    Manage All <ChevronRight className="h-3.5 w-3.5 ml-1" />
                                </Link>
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        {recentOmrExams.length > 0 ? (
                            <div className="divide-y divide-slate-100">
                                {recentOmrExams.map((exam: any) => (
                                    <div
                                        key={exam.id}
                                        className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                                    >
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            <div className="h-10 w-10 rounded-xl bg-indigo-50 border border-indigo-200/70 text-indigo-700 font-black text-xs flex items-center justify-center shrink-0">
                                                {exam.subject?.code || exam.subject?.name?.substring(0, 3).toUpperCase() || "OMR"}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <h4 className="text-sm font-black text-slate-900 truncate">{exam.title}</h4>
                                                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                                                        {exam.examCode}
                                                    </span>
                                                    <span
                                                        className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                                            exam.status === "PUBLISHED"
                                                                ? "bg-emerald-100 text-emerald-800"
                                                                : "bg-amber-100 text-amber-800"
                                                        }`}
                                                    >
                                                        {exam.status}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-500 font-medium truncate mt-0.5">
                                                    {exam.class?.name || "Class"}{" "}
                                                    {exam.classArm?.name ? `(${exam.classArm.name})` : ""} •{" "}
                                                    {exam.totalQuestions} Questions ({exam.optionsCount} Options) •{" "}
                                                    <strong className="text-slate-700">
                                                        {exam._count?.resultItems || 0} Graded
                                                    </strong>
                                                </p>
                                            </div>
                                        </div>

                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="font-bold text-xs h-8 px-3.5 rounded-xl shrink-0"
                                            asChild
                                        >
                                            <Link href={`/admin/exams/${exam.id}`}>Configure</Link>
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="p-8 text-center space-y-3">
                                <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                                    <ScanLine className="h-6 w-6" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-slate-800">No OMR Examinations Yet</h3>
                                    <p className="text-xs text-slate-500 font-medium max-w-sm mx-auto mt-1">
                                        Create your first OMR examination to configure an answer key, print bubble sheets, and sync results from the OMR Examiner App.
                                    </p>
                                </div>
                                <Button size="sm" className="rounded-xl font-bold text-xs" asChild>
                                    <Link href="/admin/exams">
                                        <Plus className="h-4 w-4 mr-1" /> Create First OMR Exam
                                    </Link>
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Column 2 (3/7): Recent Student Admissions & Conflicts */}
                <div className="lg:col-span-3 space-y-6">
                    {openConflicts.length > 0 && (
                        <Card className="border-amber-300 shadow-sm rounded-3xl overflow-hidden bg-amber-50/30">
                            <CardHeader className="border-b border-amber-200/60 bg-amber-100/50 px-5 py-4">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2.5">
                                        <AlertTriangle className="h-5 w-5 text-amber-700" />
                                        <CardTitle className="text-sm font-black text-amber-950">
                                            Open OMR Sync Conflicts ({openConflicts.length})
                                        </CardTitle>
                                    </div>
                                    <Button size="sm" variant="ghost" className="text-amber-900 font-bold text-xs h-7" asChild>
                                        <Link href="/admin/results">Resolve</Link>
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent className="p-4 space-y-2">
                                {openConflicts.map((c: any) => (
                                    <div
                                        key={c.id}
                                        className="p-3 rounded-xl bg-white border border-amber-200 flex items-center justify-between text-xs"
                                    >
                                        <div>
                                            <div className="font-bold text-slate-900">
                                                Candidate: {c.studentIdentifier}
                                            </div>
                                            <div className="text-[11px] text-slate-500">{c.conflictType}</div>
                                        </div>
                                        <Button size="sm" className="h-7 text-[11px] bg-amber-600 hover:bg-amber-700" asChild>
                                            <Link href="/admin/results">Inspect</Link>
                                        </Button>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    )}

                    <Card className="border-slate-200/90 shadow-sm rounded-3xl overflow-hidden bg-white">
                        <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-5 py-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="h-9 w-9 rounded-xl bg-indigo-500/10 text-indigo-700 flex items-center justify-center">
                                        <GraduationCap className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <CardTitle className="text-base font-black text-slate-900 tracking-tight">
                                            Recent Candidates
                                        </CardTitle>
                                        <CardDescription className="text-xs text-slate-500 font-medium">
                                            Latest enrolled students.
                                        </CardDescription>
                                    </div>
                                </div>
                                <Button variant="ghost" size="sm" className="text-primary font-bold text-xs hover:bg-primary/10 rounded-xl" asChild>
                                    <Link href="/admin/students">
                                        View All <ChevronRight className="h-3.5 w-3.5 ml-1" />
                                    </Link>
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0">
                            {latestStudents.length > 0 ? (
                                <div className="divide-y divide-slate-100">
                                    {latestStudents.map((st: any) => {
                                        const studentName = formatStudentListName(st.fullName);
                                        const initials = getInitials(st.fullName || "ST");
                                        return (
                                            <div
                                                key={st.id}
                                                className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="h-9 w-9 rounded-full bg-slate-800 text-white font-bold text-xs flex items-center justify-center shrink-0">
                                                        {initials}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-bold text-slate-900 truncate">
                                                            {studentName}
                                                        </p>
                                                        <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                                                            {st.class?.name || "Class unassigned"}{" "}
                                                            {st.classArm?.name ? `• ${st.classArm.name}` : ""}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="text-right shrink-0">
                                                    <span className="text-[10px] font-mono font-bold text-slate-600 block">
                                                        {st.admissionNumber || "Pending ID"}
                                                    </span>
                                                    <span className="text-[9px] font-semibold text-slate-400 block mt-0.5">
                                                        {formatDate(st.createdAt)}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="p-8 text-center text-slate-500 text-xs font-medium">
                                    No candidates registered yet.
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
