"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { cn } from "@/lib/utils";
import {
    LayoutDashboard,
    Users,
    GraduationCap,
    FileText,
    Settings,
    LogOut,
    ChevronLeft,
    ChevronDown,
    BookOpen,
    BarChart3,
    Building2,
    Megaphone,
    ScanLine,
    PackageCheck,
    UserCheck,
    CheckCircle2,
    CloudUpload,
    Smartphone,
} from "lucide-react";

interface SubMenuItem {
    name: string;
    href: string;
}

interface NavItem {
    name: string;
    icon: any;
    href?: string;
    children?: SubMenuItem[];
}

// Statically defined outside component to prevent re-creation and infinite re-render loops
const NAV_ITEMS: Record<string, NavItem[]> = {
    director: [
        { name: "Executive Overview", href: "/director", icon: LayoutDashboard },
        { name: "Announcements", href: "/director/announcements", icon: Megaphone },
        { name: "Campuses", href: "/director/campuses", icon: Building2 },
        {
            name: "Campus Personnel",
            icon: Users,
            children: [
                { name: "Campus Administrators", href: "/director/administrators" },
                { name: "OMR Examiners", href: "/director/examiners" },
                { name: "Co-Admin Approvals", href: "/director/approvals" },
            ]
        },
        {
            name: "OMR Examination Hub",
            icon: ScanLine,
            children: [
                { name: "OMR Examinations", href: "/director/exams" },
                { name: "Exam Results & Review", href: "/director/results" },
            ]
        },
        {
            name: "Campus Analytics",
            icon: BarChart3,
            children: [
                { name: "Students & Enrollment", href: "/director/analytics/students" },
                { name: "Academic Structure", href: "/director/analytics/academics" },
                { name: "Staff & Admins", href: "/director/analytics/staff" },
            ]
        },
        {
            name: "Institution",
            icon: Settings,
            children: [
                { name: "Platform Settings", href: "/director/settings" },
            ]
        },
    ],
    admin: [
        { name: "Dashboard", href: "/admin", icon: LayoutDashboard },
        { name: "Announcements", href: "/admin/announcements", icon: Megaphone },
        {
            name: "School Personnel",
            icon: Users,
            children: [
                { name: "Students Registry", href: "/admin/students" },
                { name: "OMR Examiners", href: "/admin/examiners" },
                { name: "Administrators", href: "/admin/administrators" },
            ]
        },
        {
            name: "OMR Examination Hub",
            icon: ScanLine,
            children: [
                { name: "OMR Examinations", href: "/admin/exams" },
                { name: "Offline Exam Packs", href: "/admin/packages" },
                { name: "Exam Results & Review", href: "/admin/results" },
            ]
        },
        {
            name: "Academic Structure",
            icon: BookOpen,
            children: [
                { name: "Sessions, Classes & Subjects", href: "/admin/academics" },
            ]
        },
        {
            name: "Management",
            icon: Settings,
            children: [
                { name: "Notifications", href: "/admin/notifications" },
                { name: "School Info", href: "/admin/school-info" },
                { name: "Portal Settings", href: "/admin/settings" },
            ]
        },
    ],
    examiner: [
        { name: "Dashboard", href: "/examiner", icon: LayoutDashboard },
        { name: "Assigned & Available Exams", href: "/examiner/exams", icon: ScanLine },
        { name: "Grading & Sync Tracker", href: "/examiner/sync", icon: CloudUpload },
        { name: "Download OMR-App", href: "/examiner/app", icon: Smartphone },
        { name: "My Profile", href: "/profile", icon: UserCheck },
    ],
    super: [
        { name: "Dashboard", href: "/control-room/dashboard", icon: LayoutDashboard },
        { name: "Client Analytics", href: "/control-room/analytics", icon: BarChart3 },
    ],
    guest: [
        { name: "Profile", href: "/profile", icon: Settings },
    ]
};

export function Sidebar({
    role = "admin",
    schoolLogoUrl = null
}: {
    role?: "admin" | "director" | "examiner" | "super" | "guest" | string;
    schoolLogoUrl?: string | null;
}) {
    const pathname = usePathname();
    const [isCollapsed, setIsCollapsed] = useState(false);

    const currentNav: NavItem[] = NAV_ITEMS[role] ?? NAV_ITEMS.guest ?? [];

    // Initialize open submenus based on current pathname
    const [openSubmenus, setOpenSubmenus] = useState<Record<string, boolean>>(() => {
        const initial: Record<string, boolean> = {};
        if (pathname) {
            for (const item of currentNav) {
                if (item.children?.some((c) => pathname === c.href || pathname.startsWith(`${c.href}/`))) {
                    initial[item.name] = true;
                }
            }
        }
        return initial;
    });

    // Auto-expand any submenu containing the active pathname
    useEffect(() => {
        if (!pathname) return;
        for (const item of currentNav) {
            if (item.children) {
                const hasActiveChild = item.children.some((child) =>
                    pathname === child.href || pathname.startsWith(`${child.href}/`)
                );
                if (hasActiveChild) {
                    setOpenSubmenus((prev) => {
                        if (prev[item.name]) return prev;
                        return { ...prev, [item.name]: true };
                    });
                }
            }
        }
    }, [pathname, role]);

    const toggleSubmenu = (name: string) => {
        setOpenSubmenus((prev) => ({ ...prev, [name]: !prev[name] }));
    };

    return (
        <div className={cn(
            "flex h-full flex-col bg-primary text-slate-50 transition-all duration-300 relative shadow-lg z-20 select-none",
            isCollapsed ? "w-[70px]" : "w-[260px]"
        )}>
            {/* Collapse Toggle Button */}
            <button
                type="button"
                onClick={() => setIsCollapsed(!isCollapsed)}
                className="absolute -right-3 top-5 flex h-6 w-6 items-center justify-center rounded-full bg-secondary text-secondary-foreground shadow-md hover:bg-secondary/90 z-30 ring-2 ring-primary"
                title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
                {isCollapsed ? <ChevronLeft className="h-3.5 w-3.5 rotate-180" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>

            {/* School Brand Header */}
            <div className="flex h-14 items-center border-b border-white/10 px-4">
                <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-white hover:text-secondary transition-colors w-full overflow-hidden">
                    {role === "super" ? (
                        <>
                            <div className="min-w-[28px] h-7 w-7 flex items-center justify-center bg-white/15 rounded-lg shrink-0">
                                <ScanLine className="h-4 w-4 text-secondary" />
                            </div>
                            {!isCollapsed && <span className="truncate text-lg font-black tracking-tight">GenAlpha OMR</span>}
                        </>
                    ) : (
                        <>
                            {schoolLogoUrl ? (
                                <div className="min-w-[28px] h-7 w-7 bg-white rounded-lg overflow-hidden flex items-center justify-center p-0.5 shrink-0 shadow-xs">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={schoolLogoUrl} alt="School Logo" className="w-full h-full object-contain" />
                                </div>
                            ) : (
                                <div className="min-w-[28px] h-7 w-7 flex items-center justify-center bg-white/10 rounded-lg shrink-0">
                                    <ScanLine className="h-4 w-4 text-secondary" />
                                </div>
                            )}
                            {!isCollapsed && <span className="truncate text-sm ml-1.5 font-black tracking-wide">GenAlpha OMR</span>}
                        </>
                    )}
                </Link>
            </div>

            {/* Navigation Menus & Submenus */}
            <div className="flex-1 overflow-x-hidden overflow-y-auto py-3">
                <nav className="grid gap-1 px-3">
                    {currentNav.map((item) => {
                        const Icon = item.icon;

                        // Case 1: Item has sub-menus (accordion group)
                        if (item.children && item.children.length > 0) {
                            const isChildActive = item.children.some((child) =>
                                pathname === child.href || pathname?.startsWith(`${child.href}/`)
                            );
                            const isOpen = !!openSubmenus[item.name];

                            return (
                                <div key={item.name} className="space-y-0.5">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (isCollapsed) {
                                                setIsCollapsed(false);
                                                setOpenSubmenus((prev) => ({ ...prev, [item.name]: true }));
                                            } else {
                                                toggleSubmenu(item.name);
                                            }
                                        }}
                                        className={cn(
                                            "w-full flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors",
                                            isChildActive
                                                ? "bg-white/15 text-white"
                                                : "text-slate-200 hover:bg-white/10 hover:text-white"
                                        )}
                                        title={isCollapsed ? item.name : undefined}
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <Icon className={cn("h-[18px] w-[18px] min-w-[18px]", isChildActive ? "text-secondary" : "text-slate-300")} />
                                            {!isCollapsed && <span className="truncate">{item.name}</span>}
                                        </div>
                                        {!isCollapsed && (
                                            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-200 text-slate-300 shrink-0", isOpen ? "rotate-180" : "")} />
                                        )}
                                    </button>

                                    {/* Submenu Children Links */}
                                    {!isCollapsed && isOpen && (
                                        <div className="ml-5 pl-3 border-l-2 border-white/15 space-y-0.5 py-1">
                                            {item.children.map((child) => {
                                                const isActive = pathname === child.href || pathname?.startsWith(`${child.href}/`);
                                                return (
                                                    <Link
                                                        key={child.href}
                                                        href={child.href}
                                                        prefetch={false}
                                                        className={cn(
                                                            "flex items-center rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                                                            isActive
                                                                ? "bg-secondary text-secondary-foreground font-bold shadow-xs"
                                                                : "text-slate-300 hover:bg-white/10 hover:text-white"
                                                        )}
                                                    >
                                                        <span className="truncate">{child.name}</span>
                                                    </Link>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        }

                        // Case 2: Standalone direct link
                        const isDirectActive = item.href === `/${role}` || item.href === "/admin" || item.href === "/examiner" || item.href === "/director" || item.href === "/control-room/dashboard"
                            ? pathname === item.href
                            : pathname === item.href || (item.href && pathname?.startsWith(`${item.href}/`));

                        return (
                            <Link
                                key={item.name}
                                href={item.href || "#"}
                                prefetch={false}
                                className={cn(
                                    "flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors",
                                    isDirectActive
                                        ? "bg-secondary text-secondary-foreground shadow-xs font-bold"
                                        : "text-slate-200 hover:bg-white/10 hover:text-white"
                                )}
                                title={isCollapsed ? item.name : undefined}
                            >
                                <Icon className={cn("h-[18px] w-[18px] min-w-[18px]", isDirectActive ? "text-secondary-foreground" : "text-slate-300")} />
                                {!isCollapsed && <span className="truncate">{item.name}</span>}
                            </Link>
                        );
                    })}
                </nav>
            </div>

            {/* Logout Footer */}
            <div className="p-3 border-t border-white/10 mb-1">
                <button
                    type="button"
                    onClick={async () => {
                        await signOut({ redirect: false });
                        window.location.href = role === "super" ? "/" : "/login";
                    }}
                    className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                    title={isCollapsed ? "Log out" : undefined}
                >
                    <LogOut className="h-[18px] w-[18px] min-w-[18px]" />
                    {!isCollapsed && <span>Log out</span>}
                </button>
            </div>
        </div>
    );
}
