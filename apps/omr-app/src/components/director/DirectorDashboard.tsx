import React, { useCallback, useEffect, useState } from "react";
import {
    ArrowLeft,
    Building2,
    CheckCircle2,
    Globe,
    LayoutDashboard,
    Loader2,
    Plus,
    ScanLine,
    Settings,
    ShieldCheck,
    Users,
    X,
} from "lucide-react";
import type { AppUserSession } from "../../lib/auth";
import { resolvePortalAssetUrl } from "../../lib/config";
import { openPortalInAppBrowser } from "../../lib/inAppBrowser";
import { portalFetch } from "../../lib/portalApi";
import { AdminDashboard } from "../admin/AdminDashboard";
import { UnifiedShellLayout, type ShellNavItem } from "../portal/UnifiedShellLayout";

interface DirectorDashboardProps {
    user: AppUserSession;
    token: string;
    onUserUpdated?: (patch: Partial<AppUserSession>) => void;
    onSignOut: () => void;
}

type DirectorTab = "overview" | "campuses" | "staff" | "exams" | "settings";

export function DirectorDashboard({
    user,
    token,
    onUserUpdated,
    onSignOut,
}: DirectorDashboardProps) {
    const [activeTab, setActiveTab] = useState<DirectorTab>("overview");
    const [inspectCampus, setInspectCampus] = useState<{ id: string; name: string } | null>(null);
    const [isOnline, setIsOnline] = useState(
        typeof navigator !== "undefined" ? navigator.onLine : true
    );
    const [isSyncing, setIsSyncing] = useState(false);
    const [banner, setBanner] = useState<{
        text: string;
        tone: "info" | "success" | "warn" | "error";
    } | null>(null);

    const [overview, setOverview] = useState<any>(null);
    const [campusesData, setCampusesData] = useState<any>(null);
    const [staffData, setStaffData] = useState<any>(null);
    const [examsData, setExamsData] = useState<any>(null);
    const [campusFilter, setCampusFilter] = useState("");

    // Modals & Forms
    const [showCreateCampus, setShowCreateCampus] = useState(false);
    const [campusForm, setCampusForm] = useState({
        campusName: "",
        adminName: "",
        adminEmail: "",
        adminPassword: "",
        roleTitle: "Campus Administrator",
    });

    const [showCreateAdmin, setShowCreateAdmin] = useState(false);
    const [adminForm, setAdminForm] = useState({
        campusId: "",
        name: "",
        email: "",
        roleTitle: "Campus Administrator",
        password: "",
    });

    const [settingsForm, setSettingsForm] = useState({
        name: user.schoolName || "",
        email: "",
        themePrimary: user.themePrimary || "#141f52",
        themeSecondary: user.themeSecondary || "#FFD700",
        logoUrl: user.schoolLogoUrl || "",
    });
    const [savingAction, setSavingAction] = useState(false);

    useEffect(() => {
        const up = () => setIsOnline(true);
        const down = () => setIsOnline(false);
        window.addEventListener("online", up);
        window.addEventListener("offline", down);
        return () => {
            window.removeEventListener("online", up);
            window.removeEventListener("offline", down);
        };
    }, []);

    const loadAllData = useCallback(async () => {
        setIsSyncing(true);
        try {
            const [ov, cp, st, ex] = await Promise.all([
                portalFetch("/director/overview", { token }),
                portalFetch("/director/campuses", { token }),
                portalFetch("/director/staff", { token }),
                portalFetch(
                    `/director/exams${campusFilter ? `?campusId=${encodeURIComponent(campusFilter)}` : ""}`,
                    { token }
                ),
            ]);
            setOverview(ov);
            setCampusesData(cp);
            setStaffData(st);
            setExamsData(ex);
            if (ov?.group) {
                setSettingsForm({
                    name: ov.group.name || user.schoolName,
                    email: ov.group.email || "",
                    themePrimary: ov.group.themePrimary || "#141f52",
                    themeSecondary: ov.group.themeSecondary || "#FFD700",
                    logoUrl: ov.group.logoUrl || "",
                });
                onUserUpdated?.({
                    schoolName: ov.group.name,
                    schoolLogoUrl: ov.group.logoUrl,
                    themePrimary: ov.group.themePrimary,
                    themeSecondary: ov.group.themeSecondary,
                });
            }
        } catch (err: any) {
            setBanner({
                text: err?.message || "Unable to sync latest School Group data.",
                tone: "error",
            });
        } finally {
            setIsSyncing(false);
        }
    }, [token, campusFilter]);

    useEffect(() => {
        loadAllData();
    }, [loadAllData]);

    if (inspectCampus) {
        return (
            <div className="h-screen w-screen flex flex-col overflow-hidden">
                <div className="bg-amber-500 text-slate-950 px-4 py-2 flex items-center justify-between text-xs font-black shrink-0">
                    <span className="truncate">
                        Director Campus View: Managing {inspectCampus.name}
                    </span>
                    <button
                        type="button"
                        onClick={() => {
                            setInspectCampus(null);
                            loadAllData();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-950 text-white px-3 py-1 text-[11px] font-black"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" /> Back to Director Overview
                    </button>
                </div>
                <div className="flex-1 min-h-0">
                    <AdminDashboard
                        user={{
                            ...user,
                            schoolId: inspectCampus.id,
                            campusName: inspectCampus.name,
                        }}
                        token={token}
                        campusOverrideId={inspectCampus.id}
                        onSignOut={onSignOut}
                    />
                </div>
            </div>
        );
    }

    const handleCreateCampus = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingAction(true);
        try {
            await portalFetch("/director/campuses", {
                method: "POST",
                token,
                body: campusForm,
            });
            setShowCreateCampus(false);
            setCampusForm({
                campusName: "",
                adminName: "",
                adminEmail: "",
                adminPassword: "",
                roleTitle: "Campus Administrator",
            });
            setBanner({ text: "New campus and initial Campus Admin created.", tone: "success" });
            await loadAllData();
        } catch (err: any) {
            setBanner({ text: err?.message || "Could not create campus.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handleToggleCampus = async (campusId: string) => {
        setSavingAction(true);
        try {
            await portalFetch("/director/campuses", {
                method: "PATCH",
                token,
                body: { campusId, action: "toggle_status" },
            });
            setBanner({ text: "Campus status updated.", tone: "success" });
            await loadAllData();
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to toggle campus.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handleStaffAction = async (body: Record<string, any>, successMsg: string) => {
        setSavingAction(true);
        try {
            const res = await portalFetch<any>("/director/staff", { method: "POST", token, body });
            setBanner({
                text: res?.tempPassword
                    ? `${successMsg} Temporary password: ${res.tempPassword}`
                    : res?.newPassword
                      ? `${successMsg} New password: ${res.newPassword}`
                      : successMsg,
                tone: "success",
            });
            setShowCreateAdmin(false);
            await loadAllData();
        } catch (err: any) {
            setBanner({ text: err?.message || "Staff action failed.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handleSaveSettings = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingAction(true);
        try {
            await portalFetch("/director/settings", {
                method: "PATCH",
                token,
                body: settingsForm,
            });
            setBanner({ text: "School Group branding saved across all campuses.", tone: "success" });
            await loadAllData();
        } catch (err: any) {
            setBanner({ text: err?.message || "Failed to save settings.", tone: "error" });
        } finally {
            setSavingAction(false);
        }
    };

    const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 1.8 * 1024 * 1024) {
            setBanner({ text: "Logo file must be under 1.8 MB.", tone: "warn" });
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === "string") {
                setSettingsForm((prev) => ({ ...prev, logoUrl: reader.result as string }));
            }
        };
        reader.readAsDataURL(file);
    };

    const navItems: ShellNavItem[] = [
        { id: "overview", label: "Executive Overview", shortLabel: "Overview", icon: LayoutDashboard },
        { id: "campuses", label: "Campuses", shortLabel: "Campuses", icon: Building2 },
        {
            id: "group-personnel",
            label: "Campus Personnel",
            shortLabel: "Staff",
            icon: Users,
            badge: overview?.kpis?.pendingApprovals || 0,
            children: [
                {
                    id: "staff",
                    label: "Admins & Examiners",
                    badge: overview?.kpis?.pendingApprovals || 0,
                },
            ],
        },
        {
            id: "group-omr",
            label: "OMR Examination Hub",
            shortLabel: "Exams",
            icon: ScanLine,
            children: [{ id: "exams", label: "OMR Examinations & Results" }],
        },
        {
            id: "group-institution",
            label: "Institution",
            shortLabel: "Settings",
            icon: Settings,
            children: [{ id: "settings", label: "Platform Settings" }],
        },
    ];

    const openDirectorWeb = (nextPath = "/director") =>
        openPortalInAppBrowser({
            token,
            nextPath,
            subdomain: user.subdomain,
            title: `${user.schoolName} — Director Portal`,
        });

    const kpis = overview?.kpis || {
        totalCampuses: 0,
        maxCampuses: 3,
        totalStudents: 0,
        totalExaminers: 0,
        totalExams: 0,
        totalResults: 0,
        pendingApprovals: 0,
    };

    return (
        <UnifiedShellLayout
            user={user}
            roleLabel="School Director"
            navItems={navItems}
            activeTab={activeTab}
            onSelectTab={(t) => setActiveTab(t as DirectorTab)}
            isOnline={isOnline}
            isSyncing={isSyncing}
            onRefresh={loadAllData}
            onOpenInAppBrowser={() => openDirectorWeb("/director")}
            onSignOut={onSignOut}
            banner={banner}
            onDismissBanner={() => setBanner(null)}
        >
            {activeTab === "overview" && (
                <div className="space-y-6">
                    {/* Web-Aligned Top Executive Header */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
                        <div className="flex items-center gap-3.5 min-w-0">
                            {(overview?.group?.logoUrl || user.schoolLogoUrl) && (
                                <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-2xl border border-slate-200 bg-white p-1.5 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                                    <img
                                        src={
                                            resolvePortalAssetUrl(
                                                overview?.group?.logoUrl || user.schoolLogoUrl
                                            ) || ""
                                        }
                                        alt={user.schoolName}
                                        className="w-full h-full object-contain"
                                    />
                                </div>
                            )}
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-primary/10 text-primary border border-primary/20">
                                        Executive Governance
                                    </span>
                                    <span className="text-xs text-slate-500 font-mono">
                                        {user.subdomain || "school"}.omrtech.app
                                    </span>
                                </div>
                                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-1 text-slate-900 truncate">
                                    {overview?.group?.name || user.schoolName}
                                </h1>
                                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                                    Cross-campus institutional dashboard overseeing {kpis.totalCampuses}{" "}
                                    operational {kpis.totalCampuses === 1 ? "campus" : "campuses"}.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => setActiveTab("settings")}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                            >
                                <Settings className="h-3.5 w-3.5 text-primary" /> Platform Branding
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowCreateCampus(true)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-black text-white shadow-sm"
                            >
                                <Plus className="h-3.5 w-3.5" /> Manage Campuses
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        {[
                            {
                                label: "Active Campuses",
                                value: `${kpis.totalCampuses} / ${kpis.maxCampuses}`,
                                sub: "Institutional Quota",
                            },
                            { label: "Total Candidates", value: kpis.totalStudents, sub: "All Campuses" },
                            { label: "OMR Examiners", value: kpis.totalExaminers, sub: "Authorized Staff" },
                            { label: "OMR Exams", value: kpis.totalExams, sub: `${kpis.totalResults} graded` },
                            {
                                label: "Pending Approvals",
                                value: kpis.pendingApprovals,
                                sub: "Co-Admin Queue",
                            },
                        ].map((card) => (
                            <div
                                key={card.label}
                                className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm"
                            >
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                    {card.label}
                                </p>
                                <p className="text-2xl font-black text-slate-900 mt-1">{card.value}</p>
                                <p className="text-[11px] text-slate-500 mt-0.5">{card.sub}</p>
                            </div>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="text-base font-black text-slate-900">
                            Campuses & Live Health
                        </h2>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowCreateCampus(true)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-black text-white shadow-sm"
                            >
                                <Plus className="h-3.5 w-3.5" /> Add Campus
                            </button>
                            <button
                                type="button"
                                onClick={() => openDirectorWeb("/director/broadsheet")}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                            >
                                <Globe className="h-3.5 w-3.5 text-primary" /> Broadsheet Web View
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {(overview?.campuses || []).map((c: any) => (
                            <div
                                key={c.id}
                                className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4"
                            >
                                <div className="space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <h3 className="text-sm font-black text-slate-900">
                                                {c.campusName}
                                            </h3>
                                            <p className="text-[11px] text-slate-500">
                                                Admin: {c.adminName} ({c.adminEmail})
                                            </p>
                                        </div>
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                                c.status === "ACTIVE"
                                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                                    : "bg-rose-50 text-rose-700 border border-rose-200"
                                            }`}
                                        >
                                            {c.status}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-2 text-center">
                                        <div className="rounded-xl bg-slate-50 p-2">
                                            <p className="text-xs font-black text-slate-900">
                                                {c.studentCount}
                                            </p>
                                            <p className="text-[10px] text-slate-500">Students</p>
                                        </div>
                                        <div className="rounded-xl bg-slate-50 p-2">
                                            <p className="text-xs font-black text-slate-900">
                                                {c.teacherCount}
                                            </p>
                                            <p className="text-[10px] text-slate-500">Examiners</p>
                                        </div>
                                        <div className="rounded-xl bg-slate-50 p-2">
                                            <p className="text-xs font-black text-slate-900">
                                                {c.examCount}
                                            </p>
                                            <p className="text-[10px] text-slate-500">Exams</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setInspectCampus({ id: c.id, name: c.campusName })
                                        }
                                        className="flex-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white py-2 text-xs font-black transition"
                                    >
                                        Manage Campus Workspace
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {activeTab === "campuses" && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-600">
                            Showing {campusesData?.campuses?.length || 0} of{" "}
                            {campusesData?.maxCampuses || 3} licensed campuses.
                        </p>
                        <button
                            type="button"
                            onClick={() => setShowCreateCampus(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-black text-white"
                        >
                            <Plus className="h-3.5 w-3.5" /> Provision Campus
                        </button>
                    </div>

                    <div className="space-y-3">
                        {(campusesData?.campuses || []).map((c: any) => (
                            <div
                                key={c.id}
                                className="rounded-2xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
                            >
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-sm font-black text-slate-900">
                                            {c.campusName}
                                        </h3>
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                                c.status === "ACTIVE"
                                                    ? "bg-emerald-100 text-emerald-800"
                                                    : "bg-rose-100 text-rose-800"
                                            }`}
                                        >
                                            {c.status}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500">
                                        {c.studentCount} candidates • {c.teacherCount} examiners •{" "}
                                        {c.classesCount} classes • {c.examCount} OMR exams
                                    </p>
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        {(c.admins || []).map((a: any) => (
                                            <span
                                                key={a.id}
                                                className="text-[11px] bg-slate-100 px-2 py-0.5 rounded-md font-semibold text-slate-700"
                                            >
                                                {a.name} ({a.roleTitle})
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setInspectCampus({ id: c.id, name: c.campusName })
                                        }
                                        className="rounded-xl bg-primary px-3.5 py-2 text-xs font-black text-white"
                                    >
                                        Open Campus
                                    </button>
                                    <button
                                        type="button"
                                        disabled={savingAction}
                                        onClick={() => handleToggleCampus(c.id)}
                                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                                    >
                                        {c.status === "ACTIVE" ? "Suspend" : "Activate"}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {activeTab === "staff" && (
                <div className="space-y-5">
                    {(staffData?.pendingApprovals || []).length > 0 && (
                        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-3">
                            <h3 className="text-sm font-black text-amber-900 flex items-center gap-2">
                                <ShieldCheck className="h-4 w-4" /> Pending Campus Co-Admin Approvals
                            </h3>
                            {(staffData.pendingApprovals || []).map((p: any) => (
                                <div
                                    key={p.id}
                                    className="rounded-xl bg-white border border-amber-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div>
                                        <p className="text-xs font-black text-slate-900">
                                            {p.name} ({p.roleTitle})
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                            {p.email} • Campus: {p.campusName}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={savingAction}
                                            onClick={() =>
                                                handleStaffAction(
                                                    { action: "approve_admin", adminProfileId: p.id },
                                                    `${p.name} approved!`
                                                )
                                            }
                                            className="rounded-xl bg-emerald-600 text-white px-3 py-1.5 text-xs font-black"
                                        >
                                            Approve
                                        </button>
                                        <button
                                            type="button"
                                            disabled={savingAction}
                                            onClick={() =>
                                                handleStaffAction(
                                                    { action: "reject_admin", adminProfileId: p.id },
                                                    `${p.name} request removed.`
                                                )
                                            }
                                            className="rounded-xl bg-rose-100 text-rose-800 px-3 py-1.5 text-xs font-bold"
                                        >
                                            Reject
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-black text-slate-900">
                            Campus Administrators ({staffData?.admins?.length || 0})
                        </h3>
                        <button
                            type="button"
                            onClick={() => {
                                setAdminForm((prev) => ({
                                    ...prev,
                                    campusId: staffData?.campuses?.[0]?.id || "",
                                }));
                                setShowCreateAdmin(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-black text-white"
                        >
                            <Plus className="h-3.5 w-3.5" /> Add Campus Admin
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {(staffData?.admins || []).map((a: any) => (
                            <div
                                key={a.id}
                                className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-3"
                            >
                                <div className="min-w-0">
                                    <p className="text-xs font-black text-slate-900 truncate">
                                        {a.name}
                                    </p>
                                    <p className="text-[11px] text-slate-500 truncate">{a.email}</p>
                                    <p className="text-[10px] font-bold text-indigo-700 mt-1">
                                        {a.campusName} • {a.roleTitle}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={savingAction}
                                    onClick={() =>
                                        handleStaffAction(
                                            { action: "reset_staff_password", userId: a.id },
                                            `Password reset for ${a.name}.`
                                        )
                                    }
                                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 shrink-0"
                                >
                                    Reset Password
                                </button>
                            </div>
                        ))}
                    </div>

                    <h3 className="text-sm font-black text-slate-900 pt-2">
                        Examiners Across Campuses ({staffData?.examiners?.length || 0})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        {(staffData?.examiners || []).map((ex: any) => (
                            <div
                                key={ex.id}
                                className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-black text-slate-900 truncate">
                                        {ex.name}
                                    </p>
                                    <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono font-bold">
                                        {ex.examinerCode}
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-500 truncate">{ex.email}</p>
                                <p className="text-[10px] font-bold text-emerald-700">
                                    {ex.campusName}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {activeTab === "exams" && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <select
                            value={campusFilter}
                            onChange={(e) => setCampusFilter(e.target.value)}
                            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold"
                        >
                            <option value="">All Campuses</option>
                            {(examsData?.campuses || []).map((c: any) => (
                                <option key={c.id} value={c.id}>
                                    {c.campusName || c.name}
                                </option>
                            ))}
                        </select>
                        <button
                            type="button"
                            onClick={() => openDirectorWeb("/director/exams")}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-3.5 py-2 text-xs font-black"
                        >
                            <Globe className="h-3.5 w-3.5 text-amber-400" /> Full Analytics in Built-In
                            Browser
                        </button>
                    </div>

                    <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-sm">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3">Exam</th>
                                        <th className="px-4 py-3">Campus</th>
                                        <th className="px-4 py-3">Class / Subject</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3">Graded</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(examsData?.exams || []).map((e: any) => (
                                        <tr key={e.id} className="hover:bg-slate-50">
                                            <td className="px-4 py-3">
                                                <p className="font-extrabold text-slate-900">
                                                    {e.title}
                                                </p>
                                                <p className="text-[10px] font-mono text-slate-500">
                                                    {e.examCode} • {e.totalQuestions}Q
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 font-semibold">{e.campusName}</td>
                                            <td className="px-4 py-3 text-slate-600">
                                                {e.className} {e.classArmName || ""} • {e.subjectName}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-[10px] font-black">
                                                    {e.status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 font-bold">{e.resultsCount}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === "settings" && (
                <form
                    onSubmit={handleSaveSettings}
                    className="max-w-xl rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-4"
                >
                    <h3 className="text-base font-black text-slate-900">
                        School Group Identity & Theme
                    </h3>
                    <div>
                        <label className="block text-[11px] font-extrabold uppercase text-slate-500 mb-1">
                            Institution / Group Name
                        </label>
                        <input
                            type="text"
                            required
                            value={settingsForm.name}
                            onChange={(e) =>
                                setSettingsForm((p) => ({ ...p, name: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-semibold"
                        />
                    </div>
                    <div>
                        <label className="block text-[11px] font-extrabold uppercase text-slate-500 mb-1">
                            Official Contact Email
                        </label>
                        <input
                            type="email"
                            value={settingsForm.email}
                            onChange={(e) =>
                                setSettingsForm((p) => ({ ...p, email: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-sm font-semibold"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[11px] font-extrabold uppercase text-slate-500 mb-1">
                                Primary Color
                            </label>
                            <input
                                type="color"
                                value={settingsForm.themePrimary || "#141f52"}
                                onChange={(e) =>
                                    setSettingsForm((p) => ({
                                        ...p,
                                        themePrimary: e.target.value,
                                    }))
                                }
                                className="w-full h-10 rounded-xl border border-slate-200 cursor-pointer"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-extrabold uppercase text-slate-500 mb-1">
                                Accent Color
                            </label>
                            <input
                                type="color"
                                value={settingsForm.themeSecondary || "#FFD700"}
                                onChange={(e) =>
                                    setSettingsForm((p) => ({
                                        ...p,
                                        themeSecondary: e.target.value,
                                    }))
                                }
                                className="w-full h-10 rounded-xl border border-slate-200 cursor-pointer"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-[11px] font-extrabold uppercase text-slate-500 mb-1">
                            Institution Logo Upload (Optional)
                        </label>
                        <input
                            type="file"
                            accept="image/*"
                            onChange={handleLogoFileChange}
                            className="block w-full text-xs text-slate-600"
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={savingAction}
                        className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-black text-white shadow-sm disabled:opacity-60"
                    >
                        {savingAction ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <CheckCircle2 className="h-4 w-4" />
                        )}
                        Save & Cascade to Campuses
                    </button>
                </form>
            )}

            {/* Create Campus Modal */}
            {showCreateCampus && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
                    <form
                        onSubmit={handleCreateCampus}
                        className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">
                                Create New Campus
                            </h3>
                            <button type="button" onClick={() => setShowCreateCampus(false)}>
                                <X className="h-4 w-4 text-slate-500" />
                            </button>
                        </div>
                        <input
                            type="text"
                            required
                            placeholder="Campus Name (e.g. Victoria Island Annex)"
                            value={campusForm.campusName}
                            onChange={(e) =>
                                setCampusForm((p) => ({ ...p, campusName: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                        />
                        <input
                            type="text"
                            required
                            placeholder="Initial Campus Admin Full Name"
                            value={campusForm.adminName}
                            onChange={(e) =>
                                setCampusForm((p) => ({ ...p, adminName: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                        />
                        <input
                            type="email"
                            required
                            placeholder="Admin Email"
                            value={campusForm.adminEmail}
                            onChange={(e) =>
                                setCampusForm((p) => ({ ...p, adminEmail: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                        />
                        <input
                            type="password"
                            required
                            placeholder="Initial Admin Password"
                            value={campusForm.adminPassword}
                            onChange={(e) =>
                                setCampusForm((p) => ({ ...p, adminPassword: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                        />
                        <button
                            type="submit"
                            disabled={savingAction}
                            className="w-full h-10 rounded-xl bg-primary text-white text-xs font-black"
                        >
                            {savingAction ? "Provisioning..." : "Create Campus"}
                        </button>
                    </form>
                </div>
            )}

            {/* Create Campus Admin Modal */}
            {showCreateAdmin && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleStaffAction(
                                { action: "create_campus_admin", ...adminForm },
                                "Campus Admin created!"
                            );
                        }}
                        className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-slate-900">
                                Add Campus Administrator
                            </h3>
                            <button type="button" onClick={() => setShowCreateAdmin(false)}>
                                <X className="h-4 w-4 text-slate-500" />
                            </button>
                        </div>
                        <select
                            required
                            value={adminForm.campusId}
                            onChange={(e) =>
                                setAdminForm((p) => ({ ...p, campusId: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-bold"
                        >
                            {(staffData?.campuses || []).map((c: any) => (
                                <option key={c.id} value={c.id}>
                                    {c.campusName || c.name}
                                </option>
                            ))}
                        </select>
                        <input
                            type="text"
                            required
                            placeholder="Administrator Full Name"
                            value={adminForm.name}
                            onChange={(e) =>
                                setAdminForm((p) => ({ ...p, name: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                        />
                        <input
                            type="email"
                            required
                            placeholder="Administrator Email"
                            value={adminForm.email}
                            onChange={(e) =>
                                setAdminForm((p) => ({ ...p, email: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                        />
                        <input
                            type="text"
                            required
                            placeholder="Role Title (e.g. Vice Principal Academics)"
                            value={adminForm.roleTitle}
                            onChange={(e) =>
                                setAdminForm((p) => ({ ...p, roleTitle: e.target.value }))
                            }
                            className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                        />
                        <button
                            type="submit"
                            disabled={savingAction}
                            className="w-full h-10 rounded-xl bg-primary text-white text-xs font-black"
                        >
                            {savingAction ? "Saving..." : "Create Campus Admin"}
                        </button>
                    </form>
                </div>
            )}
        </UnifiedShellLayout>
    );
}
