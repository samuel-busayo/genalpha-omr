"use client";

import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface AdminRow {
    id: string;
    name: string;
    email: string;
    roleTitle: string;
    isApproved: boolean;
    mustChangePassword: boolean;
    createdAt: string;
}

export function AdministratorsTable({
    admins,
    currentUserId,
    isMultiCampus,
    themePrimary = "#1d4ed8",
}: {
    admins: AdminRow[];
    currentUserId: string;
    isMultiCampus: boolean;
    themePrimary?: string;
}) {
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<"ALL" | "APPROVED" | "PENDING">("ALL");

    const filteredAdmins = useMemo(() => {
        return admins.filter((admin) => {
            if (statusFilter === "APPROVED" && !admin.isApproved) return false;
            if (statusFilter === "PENDING" && admin.isApproved) return false;

            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const matchName = admin.name.toLowerCase().includes(q);
                const matchEmail = admin.email.toLowerCase().includes(q);
                const matchRole = admin.roleTitle.toLowerCase().includes(q);
                if (!matchName && !matchEmail && !matchRole) return false;
            }

            return true;
        });
    }, [admins, searchQuery, statusFilter]);

    const copyEmail = async (email: string) => {
        await navigator.clipboard.writeText(email);
        toast.success(`Copied ${email}`);
    };

    return (
        <div className="bg-white border border-slate-200 border-t-4 border-t-primary rounded-2xl shadow-sm overflow-hidden">
            {/* Section Header + Filters */}
            <div className="px-6 py-5 bg-primary/[0.03] border-b border-primary/15 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h2 className="text-lg md:text-xl font-black tracking-tight text-slate-900">
                            Administrative Directory
                        </h2>
                        <p className="text-sm font-medium text-slate-700 mt-1">
                            Showing {filteredAdmins.length} of {admins.length} administrator
                            {admins.length === 1 ? "" : "s"}
                        </p>
                    </div>

                    {isMultiCampus && (
                        <div className="inline-flex items-center bg-primary/[0.06] border border-primary/15 p-1 rounded-xl self-start sm:self-auto gap-1">
                            {[
                                { key: "ALL" as const, label: "All" },
                                { key: "APPROVED" as const, label: "Approved" },
                                { key: "PENDING" as const, label: "Pending" },
                            ].map((tab) => (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setStatusFilter(tab.key)}
                                    className={cn(
                                        "h-9 px-3.5 rounded-lg text-xs sm:text-sm transition-colors",
                                        statusFilter === tab.key
                                            ? "bg-primary text-white font-bold shadow-sm"
                                            : "text-slate-700 hover:text-primary hover:bg-white/80 font-semibold"
                                    )}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2.5">
                    <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by administrator name, email, or designation..."
                        className="h-10 rounded-xl border-slate-300 bg-white focus:border-primary text-sm font-bold text-slate-900"
                    />
                    {(searchQuery || statusFilter !== "ALL") && (
                        <button
                            type="button"
                            onClick={() => {
                                setSearchQuery("");
                                setStatusFilter("ALL");
                            }}
                            className="h-10 px-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs sm:text-sm font-bold text-rose-700 shrink-0"
                        >
                            Reset
                        </button>
                    )}
                </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow className="bg-primary/[0.05] hover:bg-primary/[0.05] border-b border-primary/15">
                            <TableHead className="py-3.5 px-6 text-xs sm:text-[13px] font-bold uppercase tracking-wider text-primary">
                                Administrator
                            </TableHead>
                            <TableHead className="py-3.5 px-4 text-xs sm:text-[13px] font-bold uppercase tracking-wider text-primary">
                                Designation
                            </TableHead>
                            <TableHead className="py-3.5 px-4 text-xs sm:text-[13px] font-bold uppercase tracking-wider text-primary">
                                Access &amp; Security
                            </TableHead>
                            <TableHead className="py-3.5 px-6 text-xs sm:text-[13px] font-bold uppercase tracking-wider text-primary text-right">
                                Date Added
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-slate-100 bg-white">
                        {filteredAdmins.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={4} className="py-16 text-center">
                                    <p className="text-base font-bold text-slate-900">
                                        No matching administrators found
                                    </p>
                                    <p className="text-sm font-medium text-slate-600 mt-1">
                                        Try clearing your search filter or add a new administrator on the left.
                                    </p>
                                </TableCell>
                            </TableRow>
                        ) : (
                            filteredAdmins.map((admin) => {
                                const initials = admin.name
                                    .split(" ")
                                    .filter(Boolean)
                                    .slice(0, 2)
                                    .map((p) => p[0]?.toUpperCase() || "")
                                    .join("") || "AD";
                                const isSelf = admin.id === currentUserId;

                                return (
                                    <TableRow
                                        key={admin.id}
                                        className="hover:bg-primary/[0.02] transition-colors"
                                    >
                                        <TableCell className="px-6 py-4">
                                            <div className="flex items-center gap-3.5">
                                                <div
                                                    className={cn(
                                                        "h-10 w-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 border",
                                                        isSelf
                                                            ? "bg-primary text-white border-primary"
                                                            : "bg-primary/10 border-primary/20 text-primary"
                                                    )}
                                                >
                                                    {initials}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm sm:text-[15px] font-bold text-slate-900 truncate">
                                                            {admin.name}
                                                        </span>
                                                        {isSelf && (
                                                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-lg bg-primary text-white">
                                                                You
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-2 mt-0.5">
                                                        <span className="text-xs sm:text-sm font-semibold text-slate-700 truncate">
                                                            {admin.email}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => copyEmail(admin.email)}
                                                            className="text-xs font-bold text-primary hover:underline"
                                                        >
                                                            Copy
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </TableCell>

                                        <TableCell className="px-4 py-4">
                                            <span className="inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200">
                                                {admin.roleTitle}
                                            </span>
                                        </TableCell>

                                        <TableCell className="px-4 py-4">
                                            <div className="flex flex-wrap items-center gap-2">
                                                {admin.isApproved ? (
                                                    <span className="inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                                                        Approved
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                                                        Pending Approval
                                                    </span>
                                                )}

                                                {admin.mustChangePassword && (
                                                    <span className="inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-lg bg-violet-50 text-violet-800 border border-violet-200">
                                                        Temp Password
                                                    </span>
                                                )}
                                            </div>
                                        </TableCell>

                                        <TableCell className="px-6 py-4 text-right text-xs sm:text-sm font-semibold text-slate-700 tabular-nums">
                                            {new Date(admin.createdAt).toLocaleDateString("en-GB", {
                                                day: "2-digit",
                                                month: "short",
                                                year: "numeric",
                                            })}
                                        </TableCell>
                                    </TableRow>
                                );
                            })
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}

