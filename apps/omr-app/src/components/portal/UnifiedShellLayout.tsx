import React, { useEffect, useState } from "react";
import {
    ChevronDown,
    ChevronLeft,
    Globe,
    LogOut,
    Menu,
    Monitor,
    Moon,
    RefreshCw,
    ScanLine,
    Sun,
    Wifi,
    WifiOff,
    X,
} from "lucide-react";
import type { AppUserSession } from "../../lib/auth";
import { resolvePortalAssetUrl } from "../../lib/config";
import { getThemeMode, setThemeMode, THEME_CHANGED_EVENT, type ThemeMode } from "../../lib/theme";
import {
    getContrastInk,
    isLightHexColor,
    normalizeHexColor,
} from "../../lib/themeColors";
import { triggerAppUpdateCheck } from "../UpdateChecker";

export interface ShellNavChild {
    id: string;
    label: string;
    badge?: number | string;
}

export interface ShellNavItem {
    id: string;
    label: string;
    shortLabel?: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number | string;
    children?: ShellNavChild[];
}

interface UnifiedShellLayoutProps {
    user: AppUserSession;
    roleLabel: string;
    navItems: ShellNavItem[];
    activeTab: string;
    onSelectTab: (tabId: string) => void;
    isOnline: boolean;
    isSyncing?: boolean;
    onRefresh?: () => void;
    onOpenInAppBrowser?: () => void;
    onSignOut: () => void;
    banner?: { text: string; tone: "info" | "success" | "warn" | "error" } | null;
    onDismissBanner?: () => void;
    headerExtra?: React.ReactNode;
    children: React.ReactNode;
}

export function UnifiedShellLayout({
    user,
    roleLabel,
    navItems,
    activeTab,
    onSelectTab,
    isOnline,
    isSyncing = false,
    onRefresh,
    onOpenInAppBrowser,
    onSignOut,
    banner,
    onDismissBanner,
    headerExtra,
    children,
}: UnifiedShellLayoutProps) {
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getThemeMode());

    // Keep accordion groups containing the active tab open initially (matching web Sidebar)
    const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
        const init: Record<string, boolean> = {};
        for (const item of navItems) {
            if (item.children?.some((c) => c.id === activeTab)) {
                init[item.id] = true;
            }
        }
        return init;
    });

    useEffect(() => {
        for (const item of navItems) {
            if (item.children?.some((c) => c.id === activeTab)) {
                setOpenGroups((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: true }));
            }
        }
    }, [activeTab, navItems]);

    useEffect(() => {
        const onThemeChange = () => setThemeModeState(getThemeMode());
        window.addEventListener(THEME_CHANGED_EVENT, onThemeChange);
        return () => window.removeEventListener(THEME_CHANGED_EVENT, onThemeChange);
    }, []);

    const cycleTheme = () => {
        const order: ThemeMode[] = ["system", "light", "dark"];
        const next = order[(order.indexOf(themeMode) + 1) % order.length]!;
        setThemeMode(next);
        setThemeModeState(next);
    };

    const primaryHex = normalizeHexColor(user.themePrimary, "#141f52");
    const secondaryHex = normalizeHexColor(user.themeSecondary, "#ffd700");
    const lightPrimary = isLightHexColor(primaryHex);
    const sidebarInk = getContrastInk(primaryHex);
    const sidebarMutedInk = lightPrimary ? "rgba(15, 23, 42, 0.72)" : "rgba(226, 232, 240, 0.85)";
    const sidebarBorder = lightPrimary ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.12)";
    const sidebarSurfaceHover = lightPrimary ? "rgba(15, 23, 42, 0.08)" : "rgba(255, 255, 255, 0.12)";
    const secondaryInk = getContrastInk(secondaryHex);

    const logoSrc = resolvePortalAssetUrl(user.schoolLogoUrl);
    const flatMobileTabs = navItems.flatMap((item) =>
        item.children && item.children.length > 0
            ? [{ id: item.children[0]!.id, label: item.shortLabel || item.label, icon: item.icon, badge: item.badge }]
            : [{ id: item.id, label: item.shortLabel || item.label, icon: item.icon, badge: item.badge }]
    );
    const mobilePrimaryTabs = flatMobileTabs.slice(0, 4);
    const hasDrawerExtras = navItems.length > 4 || navItems.some((n) => (n.children?.length || 0) > 0);
    const userInitials = (user.name || "U")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || "")
        .join("");

    const renderSidebarNavContent = (isCompact: boolean, closeMobileDrawer?: () => void) => (
        <nav className="grid gap-1 px-3" aria-label="Portal Navigation">
            {navItems.map((item) => {
                const Icon = item.icon;
                const hasChildren = Boolean(item.children && item.children.length > 0);

                if (hasChildren && item.children) {
                    const isChildActive = item.children.some((c) => c.id === activeTab);
                    const isOpen = Boolean(openGroups[item.id]);
                    return (
                        <div key={item.id} className="space-y-0.5">
                            <button
                                type="button"
                                onClick={() => {
                                    if (isCompact) {
                                        setSidebarCollapsed(false);
                                        setOpenGroups((prev) => ({ ...prev, [item.id]: true }));
                                    } else {
                                        setOpenGroups((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
                                    }
                                }}
                                title={isCompact ? item.label : undefined}
                                style={{
                                    backgroundColor: isChildActive ? sidebarSurfaceHover : "transparent",
                                    color: isChildActive ? sidebarInk : sidebarMutedInk,
                                }}
                                className={`w-full flex items-center ${
                                    isCompact ? "justify-center px-2" : "justify-between px-3"
                                } py-2 rounded-xl text-[13px] font-semibold transition-colors`}
                            >
                                <span className={`flex items-center ${isCompact ? "" : "gap-3"} min-w-0`}>
                                    <span
                                        style={{ color: isChildActive ? secondaryHex : sidebarMutedInk }}
                                        className="shrink-0 flex items-center"
                                    >
                                        <Icon className="h-[18px] w-[18px]" />
                                    </span>
                                    {!isCompact && <span className="truncate">{item.label}</span>}
                                </span>
                                {!isCompact && (
                                    <span className="flex items-center gap-1.5 shrink-0">
                                        {item.badge !== undefined && Number(item.badge) > 0 && (
                                            <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none">
                                                {item.badge}
                                            </span>
                                        )}
                                        <ChevronDown
                                            className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                                isOpen ? "rotate-180" : ""
                                            }`}
                                        />
                                    </span>
                                )}
                            </button>

                            {!isCompact && isOpen && (
                                <div
                                    style={{ borderColor: sidebarBorder }}
                                    className="ml-5 pl-3 border-l-2 space-y-0.5 py-1"
                                >
                                    {item.children.map((child) => {
                                        const isActive = child.id === activeTab;
                                        return (
                                            <button
                                                key={child.id}
                                                type="button"
                                                onClick={() => {
                                                    onSelectTab(child.id);
                                                    closeMobileDrawer?.();
                                                }}
                                                style={
                                                    isActive
                                                        ? {
                                                              backgroundColor: secondaryHex,
                                                              color: secondaryInk,
                                                          }
                                                        : { color: sidebarMutedInk }
                                                }
                                                className={`w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                                                    isActive ? "font-bold shadow-xs" : "font-medium hover:bg-white/10"
                                                }`}
                                            >
                                                <span className="truncate">{child.label}</span>
                                                {child.badge !== undefined && Number(child.badge) > 0 && (
                                                    <span
                                                        className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${
                                                            isActive
                                                                ? "bg-slate-950/15"
                                                                : "bg-rose-500 text-white"
                                                        }`}
                                                    >
                                                        {child.badge}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    );
                }

                const active = item.id === activeTab;
                return (
                    <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                            onSelectTab(item.id);
                            closeMobileDrawer?.();
                        }}
                        title={isCompact ? item.label : undefined}
                        style={
                            active
                                ? { backgroundColor: secondaryHex, color: secondaryInk }
                                : { color: sidebarMutedInk }
                        }
                        className={`w-full flex items-center ${
                            isCompact ? "justify-center px-2" : "justify-between px-3"
                        } py-2 rounded-xl text-[13px] transition-colors ${
                            active ? "font-bold shadow-xs" : "font-semibold hover:bg-white/10"
                        }`}
                    >
                        <span className={`flex items-center ${isCompact ? "" : "gap-3"} min-w-0`}>
                            <Icon className="h-[18px] w-[18px] shrink-0" />
                            {!isCompact && <span className="truncate">{item.label}</span>}
                        </span>
                        {!isCompact && item.badge !== undefined && Number(item.badge) > 0 && (
                            <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                    active ? "bg-slate-950/15" : "bg-rose-500 text-white"
                                }`}
                            >
                                {item.badge}
                            </span>
                        )}
                    </button>
                );
            })}
        </nav>
    );

    return (
        <div className="flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900 font-sans">
            {/* Desktop Push-In / Push-Out Collapsible Sidebar (matches Web Sidebar UX/UI) */}
            <aside
                style={{ backgroundColor: primaryHex, color: sidebarInk }}
                className={`hidden md:flex h-full flex-col transition-all duration-300 ease-in-out relative shadow-lg z-20 select-none shrink-0 ${
                    sidebarCollapsed ? "w-[70px]" : "w-[260px]"
                }`}
            >
                {/* Floating Push-In / Push-Out Toggle Button */}
                <button
                    type="button"
                    onClick={() => setSidebarCollapsed((c) => !c)}
                    style={{
                        backgroundColor: secondaryHex,
                        color: secondaryInk,
                        boxShadow: `0 2px 8px rgba(0,0,0,0.18), 0 0 0 2px ${primaryHex}`,
                    }}
                    className="absolute -right-3 top-5 flex h-6 w-6 items-center justify-center rounded-full z-30 hover:opacity-95 transition-transform active:scale-95"
                    title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                    aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                >
                    <ChevronLeft
                        className={`h-3.5 w-3.5 transition-transform duration-300 ${
                            sidebarCollapsed ? "rotate-180" : ""
                        }`}
                    />
                </button>

                {/* Sidebar Brand Header (identical h-14 structure to web Sidebar) */}
                <div
                    style={{ borderColor: sidebarBorder }}
                    className={`flex h-14 items-center border-b px-4 shrink-0 ${
                        sidebarCollapsed ? "justify-center px-2" : ""
                    }`}
                >
                    <div className="flex items-center gap-2.5 overflow-hidden">
                        {logoSrc ? (
                            <div className="min-w-[28px] h-7 w-7 bg-white rounded-lg overflow-hidden flex items-center justify-center p-0.5 shrink-0 shadow-xs">
                                <img
                                    src={logoSrc}
                                    alt={user.schoolName}
                                    className="w-full h-full object-contain"
                                />
                            </div>
                        ) : (
                            <div
                                style={{ backgroundColor: sidebarSurfaceHover }}
                                className="min-w-[28px] h-7 w-7 flex items-center justify-center rounded-lg shrink-0"
                            >
                                <span style={{ color: secondaryHex }} className="flex items-center">
                                    <ScanLine className="h-4 w-4" />
                                </span>
                            </div>
                        )}
                        {!sidebarCollapsed && (
                            <span className="truncate text-sm font-black tracking-wide">
                                GenAlpha OMR
                            </span>
                        )}
                    </div>
                </div>

                {/* Sidebar Menu Tree */}
                <div className="flex-1 overflow-x-hidden overflow-y-auto py-3">
                    {renderSidebarNavContent(sidebarCollapsed)}
                </div>

                {/* Sidebar Bottom Footer */}
                <div style={{ borderColor: sidebarBorder }} className="p-3 border-t space-y-1">
                    {onOpenInAppBrowser && (
                        <button
                            type="button"
                            onClick={onOpenInAppBrowser}
                            title={sidebarCollapsed ? "Open Web Portal" : undefined}
                            style={{ color: sidebarMutedInk }}
                            className={`w-full flex items-center ${
                                sidebarCollapsed ? "justify-center px-2" : "gap-3 px-3"
                            } rounded-xl py-2 text-[13px] font-semibold hover:bg-white/10 transition-colors`}
                        >
                            <span style={{ color: secondaryHex }} className="shrink-0 flex items-center">
                                <Globe className="h-[18px] w-[18px]" />
                            </span>
                            {!sidebarCollapsed && <span className="truncate">Open Web Portal</span>}
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={cycleTheme}
                        title={sidebarCollapsed ? `Theme: ${themeMode}` : undefined}
                        style={{ color: sidebarMutedInk }}
                        className={`w-full flex items-center ${
                            sidebarCollapsed ? "justify-center px-2" : "gap-3 px-3"
                        } rounded-xl py-2 text-[13px] font-semibold hover:bg-white/10 transition-colors`}
                    >
                        {themeMode === "light" ? (
                            <Sun className="h-[18px] w-[18px] shrink-0" />
                        ) : themeMode === "dark" ? (
                            <Moon className="h-[18px] w-[18px] shrink-0" />
                        ) : (
                            <Monitor className="h-[18px] w-[18px] shrink-0" />
                        )}
                        {!sidebarCollapsed && (
                            <span className="truncate capitalize">Theme: {themeMode}</span>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={onSignOut}
                        title={sidebarCollapsed ? "Log out" : undefined}
                        style={{ color: sidebarMutedInk }}
                        className={`w-full flex items-center ${
                            sidebarCollapsed ? "justify-center px-2" : "gap-3 px-3"
                        } rounded-xl py-2 text-[13px] font-semibold hover:bg-white/10 transition-colors`}
                    >
                        <LogOut className="h-[18px] w-[18px] shrink-0" />
                        {!sidebarCollapsed && <span className="truncate">Log out</span>}
                    </button>
                </div>
            </aside>

            {/* Main Content Column (matches apps/web/app/(portal)/layout.tsx h-14 Top Bar!) */}
            <div className="flex flex-col flex-1 overflow-hidden min-w-0">
                <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-3 md:px-5 shrink-0 transition-all min-w-0 gap-2 safe-area-pt">
                    <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
                        <button
                            type="button"
                            onClick={() => setMobileDrawerOpen(true)}
                            className="md:hidden shrink-0 h-9 w-9 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-700"
                            aria-label="Toggle navigation menu"
                        >
                            <Menu className="h-5 w-5" />
                        </button>
                        <div className="flex items-center gap-2.5 min-w-0">
                            {logoSrc && (
                                <div className="h-8 w-8 rounded-lg border border-slate-200 bg-white p-0.5 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                                    <img
                                        src={logoSrc}
                                        alt={`${user.schoolName} Logo`}
                                        className="w-full h-full object-contain"
                                    />
                                </div>
                            )}
                            <span className="font-black text-primary text-sm sm:text-lg lg:text-xl tracking-tight truncate max-w-[165px] sm:max-w-[360px] lg:max-w-none">
                                {user.schoolName}
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
                        {headerExtra}

                        <span
                            className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold border ${
                                isOnline
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                        >
                            {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                            {isOnline ? "Online" : "Offline"}
                        </span>

                        {onRefresh && (
                            <button
                                type="button"
                                onClick={onRefresh}
                                disabled={isSyncing}
                                title="Sync & Refresh"
                                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-slate-700 shadow-xs transition disabled:opacity-50"
                            >
                                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                                <span className="hidden sm:inline">
                                    {isSyncing ? "Syncing..." : "Refresh"}
                                </span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => triggerAppUpdateCheck()}
                            title="App Version & Updates"
                            className="hidden sm:inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 transition"
                        >
                            v0.1.1
                        </button>

                        <div className="flex items-center gap-2 sm:gap-3 border-l border-slate-200 pl-2 sm:pl-4">
                            <div className="hidden sm:flex flex-col items-end">
                                <span className="text-xs sm:text-sm font-semibold text-slate-900 leading-tight truncate max-w-[140px]">
                                    {user.name}
                                </span>
                                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                    {roleLabel}
                                </span>
                            </div>
                            <div
                                title={`${user.name} (${roleLabel})`}
                                className="h-9 w-9 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold shadow-xs uppercase text-xs shrink-0"
                            >
                                {userInitials || "U"}
                            </div>
                        </div>
                    </div>
                </header>

                {/* Status / Sync Notification Banner */}
                {banner && (
                    <div
                        className={`px-4 py-2 text-xs font-semibold flex items-center justify-between gap-2 border-b shrink-0 ${
                            banner.tone === "success"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : banner.tone === "warn"
                                  ? "bg-amber-50 text-amber-900 border-amber-200"
                                  : banner.tone === "error"
                                    ? "bg-rose-50 text-rose-800 border-rose-200"
                                    : "bg-indigo-50 text-indigo-800 border-indigo-200"
                        }`}
                    >
                        <span className="truncate">{banner.text}</span>
                        {onDismissBanner && (
                            <button
                                type="button"
                                onClick={onDismissBanner}
                                className="p-0.5 rounded hover:bg-black/5 shrink-0"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>
                )}

                {/* Main Scrollable Workspace (same max-w-7xl centered rhythm as Web) */}
                <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-6">
                    <div className="w-full max-w-7xl mx-auto space-y-5">{children}</div>
                </main>

                {/* Responsive Mobile Quick Bottom Navigation */}
                <nav className="md:hidden bg-white border-t border-slate-200 px-2 py-1.5 safe-area-pb flex items-center justify-around shrink-0">
                    {mobilePrimaryTabs.map((item) => {
                        const Icon = item.icon;
                        const active =
                            item.id === activeTab ||
                            navItems.some(
                                (g) =>
                                    g.children?.some((c) => c.id === activeTab) &&
                                    g.children?.some((c) => c.id === item.id)
                            );
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => onSelectTab(item.id)}
                                className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-bold transition relative ${
                                    active ? "text-primary bg-primary/10" : "text-slate-500"
                                }`}
                            >
                                <Icon className="h-4 w-4" />
                                <span className="truncate max-w-[68px]">{item.label}</span>
                                {item.badge !== undefined && Number(item.badge) > 0 && (
                                    <span className="absolute -top-0.5 right-1 h-4 min-w-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                                        {item.badge}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                    {hasDrawerExtras && (
                        <button
                            type="button"
                            onClick={() => setMobileDrawerOpen(true)}
                            className="flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-bold text-slate-500"
                        >
                            <Menu className="h-4 w-4" />
                            <span>Menu</span>
                        </button>
                    )}
                </nav>
            </div>

            {/* Mobile Animated Push-In / Push-Out Drawer (school themed 1:1 with Web MobileSidebar) */}
            <div
                className={`fixed inset-0 z-50 md:hidden flex transition-opacity duration-300 ${
                    mobileDrawerOpen
                        ? "opacity-100 pointer-events-auto"
                        : "opacity-0 pointer-events-none"
                }`}
            >
                <div
                    className="fixed inset-0 bg-slate-950/60"
                    onClick={() => setMobileDrawerOpen(false)}
                />
                <div
                    style={{ backgroundColor: primaryHex, color: sidebarInk }}
                    className={`relative z-10 w-64 max-w-[82vw] h-full flex flex-col shadow-2xl transition-transform duration-300 ease-out safe-area-pt safe-area-pb ${
                        mobileDrawerOpen ? "translate-x-0" : "-translate-x-full"
                    }`}
                >
                    <div
                        style={{ borderColor: sidebarBorder }}
                        className="flex h-14 items-center justify-between border-b px-4 shrink-0"
                    >
                        <div className="flex items-center gap-2 min-w-0">
                            {logoSrc ? (
                                <div className="h-7 w-7 bg-white rounded-lg p-0.5 flex items-center justify-center shrink-0">
                                    <img
                                        src={logoSrc}
                                        alt={user.schoolName}
                                        className="w-full h-full object-contain"
                                    />
                                </div>
                            ) : (
                                <span style={{ color: secondaryHex }}>
                                    <ScanLine className="h-4 w-4" />
                                </span>
                            )}
                            <span className="text-sm font-black truncate">GenAlpha OMR</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setMobileDrawerOpen(false)}
                            style={{ backgroundColor: sidebarSurfaceHover }}
                            className="p-1.5 rounded-lg"
                            aria-label="Close menu"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto py-3">
                        {renderSidebarNavContent(false, () => setMobileDrawerOpen(false))}
                    </div>

                    <div style={{ borderColor: sidebarBorder }} className="p-3 border-t space-y-1">
                        {onOpenInAppBrowser && (
                            <button
                                type="button"
                                onClick={() => {
                                    setMobileDrawerOpen(false);
                                    onOpenInAppBrowser();
                                }}
                                style={{ color: sidebarMutedInk }}
                                className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold hover:bg-white/10"
                            >
                                <span style={{ color: secondaryHex }}>
                                    <Globe className="h-[18px] w-[18px]" />
                                </span>
                                Open Web Portal
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={cycleTheme}
                            style={{ color: sidebarMutedInk }}
                            className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold hover:bg-white/10"
                        >
                            {themeMode === "light" ? (
                                <Sun className="h-[18px] w-[18px]" />
                            ) : themeMode === "dark" ? (
                                <Moon className="h-[18px] w-[18px]" />
                            ) : (
                                <Monitor className="h-[18px] w-[18px]" />
                            )}
                            <span className="capitalize">Theme: {themeMode}</span>
                        </button>
                        <button
                            type="button"
                            onClick={onSignOut}
                            style={{ color: sidebarMutedInk }}
                            className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold hover:bg-white/10"
                        >
                            <LogOut className="h-[18px] w-[18px]" />
                            Log out
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
