"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Bell, X } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface RejectedNotificationItem {
    id: string;
    examId: string;
    examCode: string;
    examTitle: string;
    studentIdentifier: string;
    studentName: string;
    rejectionReason: string;
    rejectedByName: string;
    rejectedAt: string;
}

interface NotificationBellProps {
    role: string;
}

export function NotificationBell({ role }: NotificationBellProps) {
    const upperRole = role.toUpperCase();
    const defaultHref =
        upperRole === "DIRECTOR"
            ? "/director/results"
            : upperRole === "EXAMINER"
            ? "/examiner/sync?filter=REJECTED"
            : "/admin/results";

    const [open, setOpen] = useState(false);
    const [rejectedItems, setRejectedItems] = useState<RejectedNotificationItem[]>([]);

    useEffect(() => {
        let active = true;
        fetch("/api/omr/notifications", { cache: "no-store" })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (active && Array.isArray(data?.rejectedItems)) {
                    setRejectedItems(data.rejectedItems);
                }
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);

    if (upperRole !== "EXAMINER" && rejectedItems.length === 0) {
        return (
            <Link
                href={defaultHref}
                className={cn(
                    "relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:border-primary/30 hover:bg-primary/5 hover:text-primary"
                )}
                aria-label="Notifications"
                title="Recent OMR Results & Activity"
            >
                <Bell className="h-4 w-4" />
            </Link>
        );
    }

    return (
        <div className="relative">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className={cn(
                    "relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition-all hover:border-primary/30 hover:bg-primary/5 hover:text-primary"
                )}
                aria-label="Notifications"
                title="Rejected Scripts & OMR Alerts"
            >
                <Bell className="h-4 w-4" />
                {rejectedItems.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                        {rejectedItems.length > 9 ? "9+" : rejectedItems.length}
                    </span>
                )}
            </button>

            {open && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                            Notifications ({rejectedItems.length})
                        </span>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="text-slate-400 hover:text-slate-700"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                        {rejectedItems.length === 0 ? (
                            <div className="p-5 text-center text-xs text-slate-500">
                                No rejected OMR scripts awaiting re-grading.
                            </div>
                        ) : (
                            rejectedItems.map((item) => (
                                <Link
                                    key={item.id}
                                    href={defaultHref}
                                    onClick={() => setOpen(false)}
                                    className="block p-3.5 hover:bg-rose-50/60 transition"
                                >
                                    <div className="flex items-start gap-2.5">
                                        <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                                        <div className="min-w-0">
                                            <div className="text-xs font-black text-slate-900 truncate">
                                                Rejected: {item.studentName} ({item.studentIdentifier})
                                            </div>
                                            <div className="text-[11px] font-mono text-slate-500">
                                                {item.examCode}
                                            </div>
                                            <p className="text-[11px] text-rose-700 font-semibold line-clamp-2 mt-0.5">
                                                {item.rejectionReason}
                                            </p>
                                        </div>
                                    </div>
                                </Link>
                            ))
                        )}
                    </div>
                    <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 text-right">
                        <Link
                            href={defaultHref}
                            onClick={() => setOpen(false)}
                            className="text-[11px] font-bold text-primary hover:underline"
                        >
                            View Sync &amp; Rejected Scripts &rarr;
                        </Link>
                    </div>
                </div>
            )}
        </div>
    );
}
