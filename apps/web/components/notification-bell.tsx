"use client";

import React from "react";
import { Bell } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface NotificationBellProps {
    role: string;
}

export function NotificationBell({ role }: NotificationBellProps) {
    const upperRole = role.toUpperCase();
    const href =
        upperRole === "DIRECTOR"
            ? "/director/results"
            : upperRole === "EXAMINER"
            ? "/examiner"
            : "/admin/results";

    return (
        <Link
            href={href}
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
