import { prisma as db } from "@/lib/db";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { resolveEffectiveSchoolBranding } from "@/lib/tenant";
import { redirect } from "next/navigation";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { StudentRowActions } from "./student-actions";
import { BulkUploadButton } from "./bulk-upload";
import { BulkRemoveButton } from "./bulk-remove";
import { StudentDirectoryFilters } from "./directory-filters";
import { StudentExportPdf } from "./student-export-pdf";

const PAGE_SIZE = 30;

export default async function StudentsDirectoryPage({
    searchParams,
}: {
    searchParams: Promise<{
        q?: string;
        classId?: string;
        status?: string;
        classArmId?: string;
        sex?: string;
        page?: string;
    }>;
}) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) redirect("/login");
    const user = session.user as any;
    if (user.role !== "ADMIN" && user.role !== "SUPERADMIN") redirect("/login");
    if (!user.schoolId) {
        return (
            <div className="p-8 rounded-2xl border border-rose-200 bg-rose-50 text-sm font-bold text-rose-800">
                Admin account is not bound to an active school.
            </div>
        );
    }

    const { q, classId, status, classArmId, sex, page } = await searchParams;
    const currentPage = Math.max(1, parseInt(page || "1", 10) || 1);

    const where: any = { schoolId: user.schoolId };

    if (q && q.trim()) {
        const queryTerm = q.trim();
        where.OR = [
            { fullName: { contains: queryTerm, mode: "insensitive" } },
            { admissionNumber: { contains: queryTerm, mode: "insensitive" } },
        ];
    }

    if (classId && classId !== "ALL") where.classId = classId;
    if (classArmId && classArmId !== "ALL") where.classArmId = classArmId;
    if (status && status !== "ALL") where.status = status;
    if (sex && sex !== "ALL") where.sex = sex;

    const [
        school,
        rawClasses,
        totalCount,
        totalSchoolStudents,
        activeSchoolStudents,
        inactiveSchoolStudents,
        students,
    ] = await Promise.all([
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
                    orderBy: { name: "asc" },
                },
            },
            orderBy: { name: "asc" },
        }),
        db.studentProfile.count({ where }),
        db.studentProfile.count({ where: { schoolId: user.schoolId } }),
        db.studentProfile.count({ where: { schoolId: user.schoolId, status: "ACTIVE" } }),
        db.studentProfile.count({ where: { schoolId: user.schoolId, status: "INACTIVE" } }),
        db.studentProfile.findMany({
            where,
            skip: (currentPage - 1) * PAGE_SIZE,
            take: PAGE_SIZE,
            select: {
                id: true,
                fullName: true,
                sex: true,
                admissionNumber: true,
                status: true,
                enrollmentDate: true,
                class: { select: { name: true } },
                classArm: { select: { name: true } },
            },
            orderBy: [{ fullName: "asc" }],
        }),
    ]);

    const schoolThemeColor =
        resolveEffectiveSchoolBranding(school, school?.group).themePrimary || "#141f52";
    const classes = rawClasses.map((c) => ({ id: c.id, name: c.name }));
    const allArms = rawClasses.flatMap((c) => c.arms);

    const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
    const startItem = totalCount === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
    const endItem = Math.min(currentPage * PAGE_SIZE, totalCount);

    const createUrl = (overrides: Record<string, string | undefined>) => {
        const params = new URLSearchParams();
        const merged: Record<string, string | undefined> = {
            q,
            classId,
            classArmId,
            sex,
            status,
            page: currentPage > 1 ? String(currentPage) : undefined,
            ...overrides,
        };
        Object.entries(merged).forEach(([k, v]) => {
            if (v && v !== "ALL" && !(k === "page" && v === "1")) {
                params.set(k, v);
            }
        });
        const qs = params.toString();
        return `/admin/students${qs ? `?${qs}` : ""}`;
    };

    // Compute visible pagination numbers (up to 5 centered around currentPage)
    const getPageNumbers = () => {
        const pages: number[] = [];
        const start = Math.max(1, currentPage - 2);
        const end = Math.min(totalPages, start + 4);
        const adjustedStart = Math.max(1, end - 4);
        for (let p = adjustedStart; p <= end; p++) pages.push(p);
        return pages;
    };

    const statusBadgeClass = (st: string) => {
        switch (st) {
            case "ACTIVE":
                return "bg-emerald-50 text-emerald-800 border-emerald-200";
            case "EXPELLED":
                return "bg-rose-50 text-rose-800 border-rose-200";
            default:
                return "bg-amber-50 text-amber-800 border-amber-200";
        }
    };

    const activeStatusTab = status || "ALL";

    return (
        <div className="space-y-6 pb-12">
            {/* Hero Banner */}
            <div className="rounded-3xl bg-white shadow-sm p-5 sm:p-7 border-2 border-primary ring-2 ring-primary/15 ring-offset-2 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-1.5">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase bg-primary/10 text-primary border border-primary/20">
                        School Personnel
                    </span>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-slate-900">
                        Student Directory
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-600 font-medium leading-relaxed max-w-2xl">
                        Manage enrolled OMR candidates and class placements for{" "}
                        <span className="font-bold text-primary">{school?.name || "your school"}</span>.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <StudentExportPdf
                        schoolName={school?.name || "School Portal"}
                        themePrimary={schoolThemeColor}
                        filters={{ q, classId, classArmId, status }}
                        totalCount={totalCount}
                    />
                    <BulkRemoveButton classes={classes} arms={allArms} />
                    <BulkUploadButton />
                    <Button
                        asChild
                        className="bg-primary hover:bg-primary/90 text-white font-bold text-xs px-4 h-10 rounded-xl shadow-sm"
                    >
                        <Link href="/admin/students/new">Enroll Student</Link>
                    </Button>
                </div>
            </div>

            {/* Enrollment KPI Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-primary shadow-sm p-4">
                    <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                        Total Registered
                    </p>
                    <p className="text-2xl sm:text-3xl font-black tracking-tight text-primary mt-1 tabular-nums">
                        {totalSchoolStudents.toLocaleString()}
                    </p>
                    <p className="text-xs font-medium text-slate-500 mt-0.5">
                        Cumulative student roster
                    </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-emerald-600 shadow-sm p-4">
                    <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-emerald-700">
                        Active Enrollment
                    </p>
                    <p className="text-2xl sm:text-3xl font-black tracking-tight text-emerald-700 mt-1 tabular-nums">
                        {activeSchoolStudents.toLocaleString()}
                    </p>
                    <p className="text-xs font-medium text-slate-500 mt-0.5">
                        Currently attending classes
                    </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-amber-500 shadow-sm p-4">
                    <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-amber-700">
                        Inactive / Deferred
                    </p>
                    <p className="text-2xl sm:text-3xl font-black tracking-tight text-amber-700 mt-1 tabular-nums">
                        {inactiveSchoolStudents.toLocaleString()}
                    </p>
                    <p className="text-xs font-medium text-slate-500 mt-0.5">
                        Paused or deferred status
                    </p>
                </div>
            </div>

            {/* Search & Filters */}
            <StudentDirectoryFilters
                classes={classes}
                arms={allArms}
                initialQ={q}
                initialClassId={classId}
                initialStatus={status}
                initialClassArmId={classArmId}
                initialSex={sex}
            />

            {/* Enrolled Students Section */}
            <div className="bg-white border border-primary/15 rounded-2xl shadow-sm overflow-hidden">
                {/* Section Header + Quick Status Segmented Tabs */}
                <div className="px-6 py-5 border-b border-primary/15 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-lg md:text-xl font-black tracking-tight text-slate-900">
                            Enrolled Students
                        </h2>
                        <p className="text-sm font-semibold text-slate-600 mt-0.5">
                            {totalCount === 0
                                ? "0 matching records"
                                : `Showing ${startItem}–${endItem} of ${totalCount.toLocaleString()} student${totalCount === 1 ? "" : "s"}`}
                        </p>
                    </div>

                    <div className="inline-flex flex-wrap items-center bg-primary/[0.06] border border-primary/15 p-1 rounded-xl gap-1 self-start md:self-auto">
                        {[
                            { key: "ALL", label: "All" },
                            { key: "ACTIVE", label: "Active" },
                            { key: "INACTIVE", label: "Inactive" },
                        ].map((tab) => {
                            const isCurrent = activeStatusTab === tab.key;
                            return (
                                <Link
                                    key={tab.key}
                                    href={createUrl({ status: tab.key, page: "1" })}
                                    className={`h-9 px-3.5 inline-flex items-center rounded-lg text-sm transition-colors ${isCurrent
                                            ? "bg-primary text-white font-bold shadow-sm"
                                            : "text-slate-700 hover:text-primary hover:bg-white/80 font-semibold"
                                        }`}
                                >
                                    {tab.label}
                                </Link>
                            );
                        })}
                    </div>
                </div>

                {/* Enrolled Students Table */}
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-primary/[0.05] hover:bg-primary/[0.05] border-b border-primary/15">
                                <TableHead className="py-3.5 px-6 text-xs sm:text-[13px] font-bold uppercase tracking-wider text-primary">
                                    Student Name
                                </TableHead>
                                <TableHead className="py-3.5 px-4 text-xs sm:text-[13px] font-bold uppercase tracking-wider text-primary">
                                    Admission No.
                                </TableHead>
                                <TableHead className="py-3.5 px-4 text-xs sm:text-[13px] font-bold uppercase tracking-wider text-primary">
                                    Class &amp; Arm
                                </TableHead>
                                <TableHead className="py-3.5 px-4 text-xs sm:text-[13px] font-bold uppercase tracking-wider text-primary">
                                    Sex
                                </TableHead>
                                <TableHead className="py-3.5 px-4 text-xs sm:text-[13px] font-bold uppercase tracking-wider text-primary">
                                    Enrollment Date
                                </TableHead>
                                <TableHead className="py-3.5 px-4 text-xs sm:text-[13px] font-bold uppercase tracking-wider text-primary">
                                    Status
                                </TableHead>
                                <TableHead className="py-3.5 px-6 text-xs sm:text-[13px] font-bold uppercase tracking-wider text-primary text-right">
                                    Actions
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-slate-200/70 bg-white">
                            {students.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="py-16 text-center">
                                        <p className="text-base font-bold text-slate-900">
                                            No student records found
                                        </p>
                                        <p className="text-sm font-medium text-slate-600 mt-1">
                                            {q || classId || status || classArmId || sex
                                                ? "Try adjusting or resetting your search filters above."
                                                : "Get started by enrolling an individual student or uploading an Excel/CSV roster."}
                                        </p>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                students.map((student: any) => {
                                    const nameParts = String(student.fullName || "")
                                        .trim()
                                        .split(/\s+/)
                                        .filter(Boolean);
                                    const initials =
                                        nameParts.length >= 2
                                            ? `${nameParts[0]?.[0] || ""}${nameParts[nameParts.length - 1]?.[0] || ""}`.toUpperCase()
                                            : (nameParts[0]?.slice(0, 2) || "C").toUpperCase();

                                    return (
                                        <TableRow
                                            key={student.id}
                                            className="hover:bg-primary/[0.03] transition-colors"
                                        >
                                            <TableCell className="px-6 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="h-10 w-10 rounded-full bg-primary/10 border border-primary/20 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                                                        {initials}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <Link
                                                            href={`/admin/students/profile/${student.id}`}
                                                            title={student.fullName}
                                                            className="text-sm sm:text-[15px] font-bold text-slate-900 hover:text-primary transition-colors block truncate"
                                                        >
                                                            {student.fullName}
                                                        </Link>
                                                    </div>
                                                </div>
                                            </TableCell>

                                            <TableCell className="px-4 py-4">
                                                <span className="inline-block bg-violet-50/80 text-violet-900 border border-violet-200 font-mono text-xs font-bold px-2.5 py-1 rounded-lg">
                                                    {student.admissionNumber}
                                                </span>
                                            </TableCell>

                                            <TableCell className="px-4 py-4">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="inline-flex items-center bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold px-2.5 py-1 rounded-lg">
                                                        {student.class?.name || "Unassigned"}
                                                    </span>
                                                    {student.classArm?.name && (
                                                        <span className="inline-flex items-center bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold px-2.5 py-1 rounded-lg">
                                                            {student.classArm.name}
                                                        </span>
                                                    )}
                                                </div>
                                            </TableCell>

                                            <TableCell className="px-4 py-4 text-sm font-medium text-slate-700">
                                                {student.sex || "—"}
                                            </TableCell>

                                            <TableCell className="px-4 py-4 text-sm font-medium text-slate-700">
                                                {student.enrollmentDate
                                                    ? new Date(student.enrollmentDate).toLocaleDateString()
                                                    : "—"}
                                            </TableCell>

                                            <TableCell className="px-4 py-4">
                                                <span
                                                    className={`inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-lg border ${statusBadgeClass(
                                                        student.status
                                                    )}`}
                                                >
                                                    {student.status}
                                                </span>
                                            </TableCell>

                                            <TableCell className="px-6 py-4 text-right">
                                                <StudentRowActions
                                                    studentProfileId={student.id}
                                                    studentName={student.fullName}
                                                />
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </div>

                {/* Pagination Footer */}
                {totalPages > 1 && (
                    <div className="border-t border-primary/15 bg-primary/[0.03] px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-slate-700">
                            Page <span className="font-black text-slate-900">{currentPage}</span> of{" "}
                            <span className="font-black text-slate-900">{totalPages}</span> (
                            {totalCount.toLocaleString()} total records)
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5">
                            {currentPage > 1 ? (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    asChild
                                    className="h-9 px-3.5 text-xs sm:text-sm font-bold bg-white hover:bg-primary/5 text-primary border border-primary/25 hover:border-primary/50 rounded-xl"
                                >
                                    <Link href={createUrl({ page: String(currentPage - 1) })}>
                                        Previous
                                    </Link>
                                </Button>
                            ) : (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled
                                    className="h-9 px-3.5 text-xs sm:text-sm font-bold border-slate-200 bg-white text-slate-600 rounded-xl opacity-50"
                                >
                                    Previous
                                </Button>
                            )}

                            {getPageNumbers().map((p) => (
                                <Button
                                    key={p}
                                    variant={p === currentPage ? "default" : "outline"}
                                    size="sm"
                                    asChild={p !== currentPage}
                                    className={`h-9 min-w-[36px] px-3 text-xs sm:text-sm font-bold rounded-xl ${p === currentPage
                                            ? "bg-primary hover:bg-primary/90 text-white shadow-sm"
                                            : "bg-white hover:bg-primary/5 text-primary border border-primary/25 hover:border-primary/50"
                                        }`}
                                >
                                    {p === currentPage ? (
                                        <span>{p}</span>
                                    ) : (
                                        <Link href={createUrl({ page: String(p) })}>{p}</Link>
                                    )}
                                </Button>
                            ))}

                            {currentPage < totalPages ? (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    asChild
                                    className="h-9 px-3.5 text-xs sm:text-sm font-bold bg-white hover:bg-primary/5 text-primary border border-primary/25 hover:border-primary/50 rounded-xl"
                                >
                                    <Link href={createUrl({ page: String(currentPage + 1) })}>
                                        Next
                                    </Link>
                                </Button>
                            ) : (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled
                                    className="h-9 px-3.5 text-xs sm:text-sm font-bold border-slate-200 bg-white text-slate-600 rounded-xl opacity-50"
                                >
                                    Next
                                </Button>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
