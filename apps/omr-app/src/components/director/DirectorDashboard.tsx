import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ArrowLeft,
    Building2,
    Check,
    CheckCircle2,
    Copy,
    Eye,
    EyeOff,
    FileCheck2,
    KeyRound,
    LayoutDashboard,
    Loader2,
    Plus,
    ScanLine,
    Search,
    Settings,
    ShieldCheck,
    Users,
    X,
} from "lucide-react";
import type { AppUserSession } from "../../lib/auth";
import { resolvePortalAssetUrl } from "../../lib/config";
import { portalFetch } from "../../lib/portalApi";
import { useAppVersion } from "../../lib/useAppVersion";
import {
    buildPortalCacheKey,
    getCachedPortalData,
    setCachedPortalData,
} from "../../lib/portalCache";
import { AdminDashboard } from "../admin/AdminDashboard";
import { triggerAppUpdateCheck } from "../UpdateChecker";
import { UnifiedShellLayout, type ShellNavItem } from "../portal/UnifiedShellLayout";

interface DirectorDashboardProps {
    user: AppUserSession;
    token: string;
    onUserUpdated?: (patch: Partial<AppUserSession>) => void;
    onSignOut: () => void;
}

type DirectorTab = "overview" | "campuses" | "staff" | "exams" | "settings";

interface DirectorBootstrapPayload {
    overview?: any;
    campuses?: any;
    staff?: any;
    exams?: any;
}

const PRIMARY_PALETTE = [
    "#141f52",
    "#0f172a",
    "#0369a1",
    "#3730a3",
    "#5b21b6",
    "#881337",
    "#064e3b",
    "#1d4ed8",
];
const ACCENT_PALETTE = ["#FF6D1F", "#f59e0b", "#eab308", "#10b981", "#3b82f6", "#ec4899"];

export function DirectorDashboard({
    user,
    token,
    onUserUpdated,
    onSignOut,
}: DirectorDashboardProps) {
    const bootstrapCacheKey = buildPortalCacheKey("director", user.groupId || user.userId, "bootstrap");
    const [cachedSeed] = useState<DirectorBootstrapPayload | null>(() =>
        getCachedPortalData<DirectorBootstrapPayload>(bootstrapCacheKey)
    );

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

    const [overview, setOverview] = useState<any>(() => cachedSeed?.overview || null);
    const appVersion = useAppVersion();
    const [campusesData, setCampusesData] = useState<any>(() => cachedSeed?.campuses || null);
    const [staffData, setStaffData] = useState<any>(() => cachedSeed?.staff || null);
    const [examsData, setExamsData] = useState<any>(() => cachedSeed?.exams || null);
    const [campusFilter, setCampusFilter] = useState("");
    const [examSearch, setExamSearch] = useState("");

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

    const [settingsForm, setSettingsForm] = useState(() => ({
        name: cachedSeed?.overview?.group?.name || user.schoolName || "",
        email: cachedSeed?.overview?.group?.email || "",
        themePrimary: cachedSeed?.overview?.group?.themePrimary || user.themePrimary || "#141f52",
        themeSecondary:
            cachedSeed?.overview?.group?.themeSecondary || user.themeSecondary || "#FFD700",
        logoUrl: cachedSeed?.overview?.group?.logoUrl || user.schoolLogoUrl || "",
    }));
    const [savingAction, setSavingAction] = useState(false);
    const [visibleExaminerPasswords, setVisibleExaminerPasswords] = useState<Record<string, boolean>>({});
    const [copiedStaffKey, setCopiedStaffKey] = useState<string | null>(null);

    const onUserUpdatedRef = useRef(onUserUpdated);
    onUserUpdatedRef.current = onUserUpdated;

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

    const applyOverviewSnapshot = useCallback(
        (ov: any) => {
            if (!ov) return;
            setOverview(ov);
            if (ov?.group) {
                setSettingsForm({
                    name: ov.group.name || user.schoolName,
                    email: ov.group.email || "",
                    themePrimary: ov.group.themePrimary || "#141f52",
                    themeSecondary: ov.group.themeSecondary || "#FFD700",
                    logoUrl: ov.group.logoUrl || "",
                });
                onUserUpdatedRef.current?.({
                    schoolName: ov.group.name,
                    schoolLogoUrl: ov.group.logoUrl,
                    themePrimary: ov.group.themePrimary,
                    themeSecondary: ov.group.themeSecondary,
                });
            }
        },
        [user.schoolName]
    );

    const persistBootstrapSection = useCallback(
        (patch: Partial<DirectorBootstrapPayload>) => {
            const cur = getCachedPortalData<DirectorBootstrapPayload>(bootstrapCacheKey) || {};
            setCachedPortalData(bootstrapCacheKey, { ...cur, ...patch });
        },
        [bootstrapCacheKey]
    );

    /**
     * Single-roundtrip bootstrap fetch (replaces 4 separate serverless + N+1 DB calls).
     */
    const loadBootstrap = useCallback(
        async (showSpinner = false) => {
            if (showSpinner || !getCachedPortalData(bootstrapCacheKey)) {
                setIsSyncing(true);
            }
            try {
                const res = await portalFetch<DirectorBootstrapPayload & { success: boolean }>(
                    "/director/bootstrap",
                    { token }
                );
                if (res.overview) applyOverviewSnapshot(res.overview);
                if (res.campuses) setCampusesData(res.campuses);
                if (res.staff) setStaffData(res.staff);
                if (res.exams) setExamsData(res.exams);
                setCachedPortalData(bootstrapCacheKey, {
                    overview: res.overview,
                    campuses: res.campuses,
                    staff: res.staff,
                    exams: res.exams,
                });
            } catch (err: any) {
                setBanner({
                    text: err?.message || "Unable to sync latest School Group data.",
                    tone: "error",
                });
            } finally {
                setIsSyncing(false);
            }
        },
        [token, bootstrapCacheKey, applyOverviewSnapshot]
    );

    useEffect(() => {
        loadBootstrap(false);
    }, [loadBootstrap]);

    const refreshCampusesAndOverview = useCallback(async () => {
        const [ov, cp, st] = await Promise.all([
            portalFetch("/director/overview", { token }),
            portalFetch("/director/campuses", { token }),
            portalFetch("/director/staff", { token }),
        ]);
        applyOverviewSnapshot(ov);
        setCampusesData(cp);
        setStaffData(st);
        persistBootstrapSection({ overview: ov, campuses: cp, staff: st });
    }, [token, applyOverviewSnapshot, persistBootstrapSection]);

    const refreshStaffAndOverview = useCallback(async () => {
        const [ov, st] = await Promise.all([
            portalFetch("/director/overview", { token }),
            portalFetch("/director/staff", { token }),
        ]);
        applyOverviewSnapshot(ov);
        setStaffData(st);
        persistBootstrapSection({ overview: ov, staff: st });
    }, [token, applyOverviewSnapshot, persistBootstrapSection]);

    const refreshOverviewOnly = useCallback(async () => {
        const ov = await portalFetch("/director/overview", { token });
        applyOverviewSnapshot(ov);
        persistBootstrapSection({ overview: ov });
    }, [token, applyOverviewSnapshot, persistBootstrapSection]);

    const filteredExams = useMemo(() => {
        const list: any[] = examsData?.exams || [];
        const q = examSearch.trim().toLowerCase();
        return list.filter((e) => {
            if (campusFilter && e.schoolId !== campusFilter) return false;
            if (q) {
                return `${e.title} ${e.examCode} ${e.campusName} ${e.className} ${e.subjectName}`
                    .toLowerCase()
                    .includes(q);
            }
            return true;
        });
    }, [examsData?.exams, campusFilter, examSearch]);

    const kpis = overview?.kpis || {
        totalCampuses: 0,
        maxCampuses: 3,
        totalStudents: 0,
        totalExaminers: 0,
        totalExams: 0,
        totalResults: 0,
        pendingApprovals: 0,
    };

    const quotaPercentage = Math.min(
        100,
        Math.round((kpis.totalCampuses / Math.max(1, kpis.maxCampuses || 1)) * 100)
    );

    const navItems: ShellNavItem[] = useMemo(
        () => [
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
        ],
        [overview?.kpis?.pendingApprovals]
    );

    if (inspectCampus) {
        return (
            <div className="h-dvh w-screen flex flex-col overflow-hidden">
                <div className="bg-amber-500 text-slate-950 px-3 sm:px-4 pb-2 safe-area-header-pt flex items-center justify-between gap-2 text-xs font-black shrink-0 border-b border-amber-600/20">
                    <span className="truncate min-w-0 flex-1">
                        Campus View: {inspectCampus.name}
                    </span>
                    <button
                        type="button"
                        onClick={() => {
                            setInspectCampus(null);
                            loadBootstrap(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-950 text-white px-2.5 sm:px-3 py-1.5 text-[11px] font-black shrink-0"
                    >
                        <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                        <span className="sm:hidden">Back</span>
                        <span className="hidden sm:inline">Back to Director Overview</span>
                    </button>
                </div>
                <div className="flex-1 min-h-0">
                    <AdminDashboard
                        user={{
                            ...user,
                            schoolId: inspectCampus.id,
                            campusName: inspectCampus.name,
                            schoolLogoUrl: overview?.group?.logoUrl || user.schoolLogoUrl || null,
                            themePrimary: overview?.group?.themePrimary || user.themePrimary || null,
                            themeSecondary:
                                overview?.group?.themeSecondary || user.themeSecondary || null,
                        }}
                        token={token}
                        campusOverrideId={inspectCampus.id}
                        hideTopSafeArea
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
            await refreshCampusesAndOverview();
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
            await refreshCampusesAndOverview();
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
            await refreshStaffAndOverview();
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
            await refreshOverviewOnly();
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

    return (
        <UnifiedShellLayout
            user={user}
            roleLabel="School Director"
            navItems={navItems}
            activeTab={activeTab}
            onSelectTab={(t) => setActiveTab(t as DirectorTab)}
            isOnline={isOnline}
            isSyncing={isSyncing}
            onRefresh={() => loadBootstrap(true)}
            onSignOut={onSignOut}
            banner={banner}
            onDismissBanner={() => setBanner(null)}
        >
            {/* OVERVIEW */}
            {activeTab === "overview" && (
                <div className="space-y-6">
                    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                            {(overview?.group?.logoUrl || user.schoolLogoUrl) && (
                                <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-2xl border border-slate-200 omr-brand-badge bg-white p-1.5 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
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
                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                                        Executive Governance
                                    </span>
                                    <span className="text-xs text-slate-500 font-mono">
                                        {user.subdomain || "school"}.omrtech.app
                                    </span>
                                </div>
                                <h2 className="text-xl sm:text-2xl font-black tracking-tight mt-1 text-slate-900 truncate">
                                    {overview?.group?.name || user.schoolName}
                                </h2>
                                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                                    Cross-campus dashboard overseeing {kpis.totalCampuses} operational{" "}
                                    {kpis.totalCampuses === 1 ? "campus" : "campuses"}.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => setActiveTab("settings")}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 h-10 text-xs font-bold text-slate-700 hover:bg-slate-50"
                            >
                                <Settings className="h-3.5 w-3.5 text-primary" /> Platform Branding
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowCreateCampus(true)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 h-10 text-xs font-black text-white shadow-xs"
                            >
                                <Plus className="h-3.5 w-3.5" /> Add Campus
                            </button>
                        </div>
                    </div>

                    {kpis.pendingApprovals > 0 && (
                        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="h-9 w-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                                    <ShieldCheck className="h-5 w-5" />
                                </div>
                                <div>
                                    <p className="text-xs sm:text-sm font-black text-amber-950">
                                        {kpis.pendingApprovals} Co-Admin Registration
                                        {kpis.pendingApprovals === 1 ? "" : "s"} Awaiting Approval
                                    </p>
                                    <p className="text-xs text-amber-800">
                                        Authorize pending Campus Administrators before they can sign in.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveTab("staff")}
                                className="rounded-xl bg-amber-600 text-white px-3.5 py-2 text-xs font-black shrink-0 self-start sm:self-center"
                            >
                                Review Staff
                            </button>
                        </div>
                    )}

                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Campus Quota
                            </p>
                            <p className="text-2xl font-black text-slate-900 mt-1">
                                {kpis.totalCampuses}{" "}
                                <span className="text-sm font-bold text-slate-400">
                                    / {kpis.maxCampuses}
                                </span>
                            </p>
                            <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2.5 overflow-hidden">
                                <div
                                    className="bg-primary h-1.5 rounded-full transition-all"
                                    style={{ width: `${quotaPercentage}%` }}
                                />
                            </div>
                        </div>

                        {[
                            { label: "Total Candidates", value: kpis.totalStudents, sub: "All Campuses" },
                            { label: "OMR Examiners", value: kpis.totalExaminers, sub: "Authorized Staff" },
                            {
                                label: "OMR Exams",
                                value: kpis.totalExams,
                                sub: `${kpis.totalResults} scripts graded`,
                            },
                            {
                                label: "Pending Approvals",
                                value: kpis.pendingApprovals,
                                sub: "Co-Admin Queue",
                            },
                        ].map((card) => (
                            <div
                                key={card.label}
                                className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs"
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
                        <h3 className="text-base font-black text-slate-900">
                            Campuses &amp; Live Health
                        </h3>
                        <button
                            type="button"
                            onClick={() => setActiveTab("campuses")}
                            className="text-xs font-bold text-primary hover:underline"
                        >
                            Manage All Campuses
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {(overview?.campuses || []).map((c: any) => (
                            <div
                                key={c.id}
                                className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4"
                            >
                                <div className="space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <h4 className="text-sm font-black text-slate-900">
                                                {c.campusName}
                                            </h4>
                                            <p className="text-[11px] text-slate-500">
                                                Admin: {c.adminName} ({c.adminEmail})
                                            </p>
                                        </div>
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${c.status === "ACTIVE"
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
                                            <p className="text-[10px] text-slate-500">OMR Exams</p>
                                        </div>
                                    </div>
                                    <p className="text-[11px] text-slate-500">
                                        Session: <strong>{c.activeSessionName}</strong> •{" "}
                                        {c.activeTermName}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setInspectCampus({ id: c.id, name: c.campusName })
                                        }
                                        className="flex-1 rounded-xl bg-slate-900 text-white py-2 text-xs font-black hover:bg-slate-800 transition"
                                    >
                                        Manage Campus &rarr;
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* CAMPUSES */}
            {activeTab === "campuses" && (
                <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <Building2 className="h-3 w-3" /> Institutional Branches
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                                Campuses ({campusesData?.campuses?.length || 0} /{" "}
                                {campusesData?.maxCampuses || 3})
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-500 font-medium">
                                Provision new campuses, manage administrators, and enter any campus workspace directly.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowCreateCampus(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 h-10 text-xs font-black text-white shrink-0 self-start sm:self-center"
                        >
                            <Plus className="h-4 w-4" /> Provision Campus
                        </button>
                    </div>

                    <div className="space-y-3">
                        {(campusesData?.campuses || []).map((c: any) => (
                            <div
                                key={c.id}
                                className="rounded-3xl bg-white border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
                            >
                                <div className="space-y-1.5">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-base font-black text-slate-900">
                                            {c.campusName}
                                        </h3>
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${c.status === "ACTIVE"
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
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                        {(c.admins || []).map((a: any) => (
                                            <span
                                                key={a.id}
                                                className="text-[11px] bg-slate-100 px-2.5 py-0.5 rounded-lg font-semibold text-slate-700"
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
                                        className="rounded-xl bg-primary px-4 py-2 text-xs font-black text-white"
                                    >
                                        Open Campus
                                    </button>
                                    <button
                                        type="button"
                                        disabled={savingAction}
                                        onClick={() => handleToggleCampus(c.id)}
                                        className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                                    >
                                        {c.status === "ACTIVE" ? "Suspend" : "Activate"}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* STAFF */}
            {activeTab === "staff" && (
                <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                        <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <Users className="h-3 w-3" /> Cross-Campus Personnel
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                                Admins &amp; Examiners ({staffData?.admins?.length || 0} Admins •{" "}
                                {staffData?.examiners?.length || 0} Examiners)
                            </h2>
                            <p className="text-xs sm:text-sm text-slate-500 font-medium">
                                Approve co-admins, issue temporary credentials, and review campus examiners.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setAdminForm({
                                    campusId: staffData?.campuses?.[0]?.id || "",
                                    name: "",
                                    email: "",
                                    roleTitle: "Campus Administrator",
                                    password: "",
                                });
                                setShowCreateAdmin(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 h-10 text-xs font-black text-white shrink-0 self-start sm:self-center"
                        >
                            <Plus className="h-4 w-4" /> Add Campus Admin
                        </button>
                    </div>

                    {(staffData?.pendingApprovals || []).length > 0 && (
                        <div className="rounded-3xl bg-amber-50 border border-amber-200 p-5 space-y-3">
                            <h3 className="text-sm font-black text-amber-900 flex items-center gap-2">
                                <ShieldCheck className="h-4 w-4" /> Pending Campus Co-Admin Approvals
                            </h3>
                            {(staffData.pendingApprovals || []).map((p: any) => (
                                <div
                                    key={p.id}
                                    className="rounded-2xl bg-white border border-amber-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div>
                                        <p className="text-xs font-black text-slate-900">
                                            {p.name} ({p.roleTitle})
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                            {p.email} • {p.campusName}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={savingAction}
                                            onClick={() =>
                                                handleStaffAction(
                                                    { action: "approve_admin", adminProfileId: p.id },
                                                    `Approved ${p.name}!`
                                                )
                                            }
                                            className="rounded-xl bg-emerald-600 text-white px-3.5 py-1.5 text-xs font-black"
                                        >
                                            Approve
                                        </button>
                                        <button
                                            type="button"
                                            disabled={savingAction}
                                            onClick={() =>
                                                handleStaffAction(
                                                    {
                                                        action: "reject_admin",
                                                        adminProfileId: p.id,
                                                        userId: p.userId,
                                                    },
                                                    `Rejected ${p.name}.`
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

                    <div className="space-y-3">
                        <h3 className="text-sm font-black text-slate-900">
                            Campus Administrators ({staffData?.admins?.length || 0})
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {(staffData?.admins || []).map((a: any) => (
                                <div
                                    key={a.id}
                                    className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-3 shadow-xs"
                                >
                                    <div className="min-w-0">
                                        <p className="text-xs font-black text-slate-900 truncate">
                                            {a.name}{" "}
                                            <span className="text-slate-400 font-semibold">
                                                ({a.roleTitle})
                                            </span>
                                        </p>
                                        <p className="text-[11px] text-slate-500 truncate">
                                            {a.email} •{" "}
                                            <span className="font-semibold text-primary">
                                                {a.campusName}
                                            </span>
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={savingAction}
                                        onClick={() =>
                                            handleStaffAction(
                                                { action: "reset_password", userId: a.id },
                                                `Reset password for ${a.name}.`
                                            )
                                        }
                                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 shrink-0"
                                    >
                                        Reset Password
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-3">
                        <h3 className="text-sm font-black text-slate-900">
                            Examiners Across Campuses ({staffData?.examiners?.length || 0})
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                            {(staffData?.examiners || []).map((ex: any) => {
                                const isPwdVisible = Boolean(visibleExaminerPasswords[ex.id]);
                                return (
                                    <div
                                        key={ex.id}
                                        className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2 shadow-xs"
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
                                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                                            {ex.revealedPassword ? (
                                                <div className="inline-flex items-center gap-1.5 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200 font-mono font-bold text-slate-800">
                                                    <span>
                                                        {isPwdVisible ? ex.revealedPassword : "••••••••"}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setVisibleExaminerPasswords((p) => ({
                                                                ...p,
                                                                [ex.id]: !p[ex.id],
                                                            }))
                                                        }
                                                        className="text-slate-500 hover:text-slate-900"
                                                        title={isPwdVisible ? "Hide Password" : "Reveal Password"}
                                                    >
                                                        {isPwdVisible ? (
                                                            <EyeOff className="h-3 w-3" />
                                                        ) : (
                                                            <Eye className="h-3 w-3" />
                                                        )}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            navigator.clipboard
                                                                ?.writeText(ex.revealedPassword)
                                                                .catch(() => { });
                                                            setCopiedStaffKey(ex.id);
                                                            setTimeout(
                                                                () =>
                                                                    setCopiedStaffKey((prev) =>
                                                                        prev === ex.id ? null : prev
                                                                    ),
                                                                2000
                                                            );
                                                        }}
                                                        className="text-slate-500 hover:text-slate-900"
                                                        title="Copy Password"
                                                    >
                                                        {copiedStaffKey === ex.id ? (
                                                            <Check className="h-3 w-3 text-emerald-600" />
                                                        ) : (
                                                            <Copy className="h-3 w-3" />
                                                        )}
                                                    </button>
                                                </div>
                                            ) : (
                                                <span className="text-[10px] text-slate-400 italic">
                                                    Encrypted
                                                </span>
                                            )}
                                            <button
                                                type="button"
                                                disabled={savingAction}
                                                onClick={() =>
                                                    handleStaffAction(
                                                        { action: "reset_password", userId: ex.userId },
                                                        `Reset password for ${ex.name}.`
                                                    ).then(() =>
                                                        setVisibleExaminerPasswords((p) => ({
                                                            ...p,
                                                            [ex.id]: true,
                                                        }))
                                                    )
                                                }
                                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50 shrink-0"
                                            >
                                                <KeyRound className="h-3 w-3" /> Reset Key
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* CROSS-CAMPUS EXAMS & RESULTS */}
            {activeTab === "exams" && (
                <div className="space-y-5">
                    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                            <FileCheck2 className="h-3 w-3" /> Network Exam Oversight
                        </div>
                        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                            OMR Examinations Across All Campuses
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 font-medium">
                            Monitor published examinations, question counts, and graded sheet submissions network-wide.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-7 relative">
                            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Search by exam title, code, campus, or subject..."
                                value={examSearch}
                                onChange={(e) => setExamSearch(e.target.value)}
                                className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                            />
                        </div>
                        <div className="sm:col-span-5">
                            <select
                                value={campusFilter}
                                onChange={(e) => setCampusFilter(e.target.value)}
                                className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold"
                            >
                                <option value="">All Campuses</option>
                                {(examsData?.campuses || []).map((c: any) => (
                                    <option key={c.id} value={c.id}>
                                        {c.campusName || c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {filteredExams.length === 0 ? (
                        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-2.5 shadow-xs">
                            <div className="h-12 w-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                                <ScanLine className="h-6 w-6" />
                            </div>
                            <h3 className="text-sm font-black text-slate-900">
                                No Matching Examinations
                            </h3>
                            <p className="text-xs text-slate-500 max-w-md mx-auto">
                                Exams created by Campus Admins across your branches will appear here automatically.
                            </p>
                        </div>
                    ) : (
                        <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-xs">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                                        <tr>
                                            <th className="px-5 py-3">Exam</th>
                                            <th className="px-4 py-3">Campus</th>
                                            <th className="px-4 py-3">Class / Subject</th>
                                            <th className="px-4 py-3">Status</th>
                                            <th className="px-5 py-3 text-right">Graded</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredExams.map((e: any) => (
                                            <tr key={e.id} className="hover:bg-slate-50/70">
                                                <td className="px-5 py-3">
                                                    <p className="font-extrabold text-slate-900">
                                                        {e.title}
                                                    </p>
                                                    <p className="text-[10px] font-mono text-slate-500">
                                                        {e.examCode} • {e.totalQuestions}Q
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3 font-semibold">
                                                    {e.campusName}
                                                </td>
                                                <td className="px-4 py-3 text-slate-600">
                                                    {e.className} {e.classArmName || ""} •{" "}
                                                    {e.subjectName}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-[10px] font-black">
                                                        {e.status}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3 font-bold text-right">
                                                    {e.resultsCount}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* GROUP BRANDING & SETTINGS */}
            {activeTab === "settings" && (
                <div className="space-y-5">
                    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs space-y-1">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                            <Settings className="h-3 w-3" /> Brand Identity
                        </div>
                        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                            Platform Settings &amp; School Theme
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500 font-medium">
                            Customize institutional logo, primary theme, and accent colors — automatically synced to all campuses and OMR sheets.
                        </p>
                    </div>

                    <form
                        onSubmit={handleSaveSettings}
                        className="max-w-2xl rounded-3xl bg-white border border-slate-200 p-6 shadow-xs space-y-4"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="block text-[11px] font-extrabold uppercase text-slate-500">
                                    Primary Brand Color ({settingsForm.themePrimary})
                                </label>
                                <div className="flex flex-wrap gap-1.5">
                                    {PRIMARY_PALETTE.map((hex) => (
                                        <button
                                            key={hex}
                                            type="button"
                                            onClick={() =>
                                                setSettingsForm((p) => ({
                                                    ...p,
                                                    themePrimary: hex,
                                                }))
                                            }
                                            style={{ backgroundColor: hex }}
                                            className={`h-7 w-7 rounded-lg border-2 transition ${settingsForm.themePrimary.toLowerCase() ===
                                                hex.toLowerCase()
                                                ? "border-slate-900 scale-110"
                                                : "border-white"
                                                }`}
                                            aria-label={`Select primary color ${hex}`}
                                        />
                                    ))}
                                    <input
                                        type="color"
                                        value={settingsForm.themePrimary || "#141f52"}
                                        onChange={(e) =>
                                            setSettingsForm((p) => ({
                                                ...p,
                                                themePrimary: e.target.value,
                                            }))
                                        }
                                        className="h-7 w-9 rounded-lg border border-slate-200 cursor-pointer"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="block text-[11px] font-extrabold uppercase text-slate-500">
                                    Accent Color ({settingsForm.themeSecondary})
                                </label>
                                <div className="flex flex-wrap gap-1.5">
                                    {ACCENT_PALETTE.map((hex) => (
                                        <button
                                            key={hex}
                                            type="button"
                                            onClick={() =>
                                                setSettingsForm((p) => ({
                                                    ...p,
                                                    themeSecondary: hex,
                                                }))
                                            }
                                            style={{ backgroundColor: hex }}
                                            className={`h-7 w-7 rounded-lg border-2 transition ${settingsForm.themeSecondary.toLowerCase() ===
                                                hex.toLowerCase()
                                                ? "border-slate-900 scale-110"
                                                : "border-white"
                                                }`}
                                            aria-label={`Select accent color ${hex}`}
                                        />
                                    ))}
                                    <input
                                        type="color"
                                        value={settingsForm.themeSecondary || "#FFD700"}
                                        onChange={(e) =>
                                            setSettingsForm((p) => ({
                                                ...p,
                                                themeSecondary: e.target.value,
                                            }))
                                        }
                                        className="h-7 w-9 rounded-lg border border-slate-200 cursor-pointer"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-4 pt-1">
                            {settingsForm.logoUrl && (
                                <div className="h-14 w-14 rounded-2xl border border-slate-200 omr-brand-badge bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                                    <img
                                        src={
                                            resolvePortalAssetUrl(settingsForm.logoUrl) ||
                                            settingsForm.logoUrl
                                        }
                                        alt="Institution Logo"
                                        className="h-full w-full object-contain"
                                    />
                                </div>
                            )}
                            <div className="flex-1 min-w-0">
                                <label className="block text-[11px] font-extrabold uppercase text-slate-500 mb-1">
                                    Institution Logo Upload
                                </label>
                                <input
                                    type="file"
                                    accept="image/*"
                                    onChange={handleLogoFileChange}
                                    className="block w-full text-xs text-slate-600"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={savingAction}
                            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-black text-white shadow-xs disabled:opacity-60"
                        >
                            {savingAction ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <CheckCircle2 className="h-4 w-4" />
                            )}
                            Save &amp; Cascade to Campuses
                        </button>
                    </form>

                    <div className="max-w-2xl rounded-3xl bg-white border border-slate-200 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                                Application Version
                            </p>
                            <p className="text-sm font-black text-slate-900">
                                GenAlpha OMR v{appVersion}
                            </p>
                            <p className="text-xs text-slate-500 font-medium">
                                Check for newer desktop or Android releases directly without signing out.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => triggerAppUpdateCheck()}
                            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 text-xs font-black text-slate-800 shrink-0"
                        >
                            <ShieldCheck className="h-4 w-4 text-primary" />
                            Check for Updates
                        </button>
                    </div>
                </div>
            )}

            {/* Create Campus Modal */}
            {showCreateCampus && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
                    <form
                        onSubmit={handleCreateCampus}
                        className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200"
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
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleStaffAction(
                                { action: "create_campus_admin", ...adminForm },
                                "Campus Admin created!"
                            );
                        }}
                        className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3.5 shadow-2xl border border-slate-200"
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
