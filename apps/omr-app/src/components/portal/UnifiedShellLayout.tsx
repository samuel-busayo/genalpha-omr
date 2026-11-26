import React, { useState } from "react";
import {
    Globe,
    LogOut,
    Menu,
    Monitor,
    Moon,
    RefreshCw,
    Sun,
    Wifi,
    WifiOff,
    X,
} from "lucide-react";
import type { AppUserSession } from "../../lib/auth";
import { resolvePortalAssetUrl } from "../../lib/config";
import { getThemeMode, setThemeMode, type ThemeMode } from "../../lib/theme";
import { triggerAppUpdateCheck } from "../UpdateChecker";

export interface ShellNavItem {
    id: string;
    label: string;
    shortLabel?: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number | string;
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
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getThemeMode());

    const cycleTheme = () => {
        const order: ThemeMode[] = ["system", "light", "dark"];
        const next = order[(order.indexOf(themeMode) + 1) % order.length]!;
        setThemeMode(next);
        setThemeModeState(next);
    };

    const logoSrc = resolvePortalAssetUrl(user.schoolLogoUrl) || "/icon.png";
    const mobilePrimaryTabs = navItems.slice(0, 4);
    const hasDrawerExtras = navItems.length > 4;

    return (
        <div className="h-screen w-screen overflow-hidden flex flex-col lg:flex-row bg-slate-50 text-slate-900 font-sans">
            {/* Desktop Sidebar */}
            <aside className="hidden lg:flex lg:flex-col lg:w-64 xl:w-72 shrink-0 bg-slate-950 text-white border-r border-slate-800">
                <div className="p-5 border-b border-white/10 space-y-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <img
                            src={logoSrc}
                            alt={user.schoolName}
                            className="h-10 w-10 rounded-xl bg-white p-1 object-contain shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-black truncate text-white">{user.schoolName}</p>
                            <p className="text-[10px] font-mono text-slate-400 truncate">
                                {user.subdomain ? `${user.subdomain}.omrtech.app` : user.campusName || roleLabel}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2 border border-white/10">
                        <div className="min-w-0">
                            <p className="text-xs font-extrabold text-white truncate">{user.name}</p>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                                {roleLabel}
                            </p>
                        </div>
                        <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isOnline
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : "bg-amber-500/20 text-amber-300"
                            }`}
                        >
                            {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                            {isOnline ? "Online" : "Offline"}
                        </span>
                    </div>
                </div>

                <nav className="flex-1 overflow-y-auto p-3 space-y-1">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active = item.id === activeTab;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => onSelectTab(item.id)}
                                className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                                    active
                                        ? "bg-amber-500 text-slate-950 shadow-sm"
                                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                                }`}
                            >
                                <span className="flex items-center gap-2.5 min-w-0">
                                    <Icon className="h-4 w-4 shrink-0" />
                                    <span className="truncate">{item.label}</span>
                                </span>
                                {item.badge !== undefined && Number(item.badge) > 0 && (
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                            active
                                                ? "bg-slate-950 text-amber-400"
                                                : "bg-rose-500 text-white"
                                        }`}
                                    >
                                        {item.badge}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </nav>

                <div className="p-3 border-t border-white/10 space-y-2">
                    {onOpenInAppBrowser && (
                        <button
                            type="button"
                            onClick={onOpenInAppBrowser}
                            className="w-full flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-bold text-white transition"
                        >
                            <Globe className="h-3.5 w-3.5 text-amber-400" />
                            Built-In Web Portal
                        </button>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={cycleTheme}
                            className="flex items-center justify-center gap-1.5 rounded-xl bg-white/5 hover:bg-white/10 px-2.5 py-2 text-[11px] font-bold text-slate-300 transition"
                        >
                            {themeMode === "light" ? (
                                <Sun className="h-3.5 w-3.5 text-amber-400" />
                            ) : themeMode === "dark" ? (
                                <Moon className="h-3.5 w-3.5 text-indigo-300" />
                            ) : (
                                <Monitor className="h-3.5 w-3.5 text-slate-400" />
                            )}
                            <span className="capitalize">{themeMode}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => triggerAppUpdateCheck()}
                            className="flex items-center justify-center gap-1.5 rounded-xl bg-white/5 hover:bg-white/10 px-2.5 py-2 text-[11px] font-bold text-slate-300 transition"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                            v0.1.0
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={onSignOut}
                        className="w-full flex items-center justify-center gap-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 px-3 py-2 text-xs font-extrabold text-rose-200 transition"
                    >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out / Switch
                    </button>
                </div>
            </aside>

            {/* Main Content Column */}
            <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
                {/* Top Header */}
                <header className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3 safe-area-pt flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <img
                            src={logoSrc}
                            alt={user.schoolName}
                            className="h-8 w-8 rounded-lg object-contain border border-slate-200 bg-white p-0.5 lg:hidden shrink-0"
                        />
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm sm:text-base font-black text-slate-900 truncate">
                                    {navItems.find((i) => i.id === activeTab)?.label || roleLabel}
                                </h1>
                                <span className="lg:hidden px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[9px] font-black uppercase">
                                    {roleLabel}
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-500 truncate">
                                {user.schoolName}
                                {user.campusName ? ` • ${user.campusName}` : ""}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {headerExtra}
                        {onRefresh && (
                            <button
                                type="button"
                                onClick={onRefresh}
                                disabled={isSyncing}
                                title="Sync & Refresh"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-slate-700 transition disabled:opacity-50"
                            >
                                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                                <span className="hidden sm:inline">{isSyncing ? "Syncing..." : "Refresh"}</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={cycleTheme}
                            title={`Appearance: ${themeMode}`}
                            className="lg:hidden inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-bold text-slate-700"
                        >
                            {themeMode === "light" ? (
                                <Sun className="h-3.5 w-3.5 text-amber-500" />
                            ) : themeMode === "dark" ? (
                                <Moon className="h-3.5 w-3.5 text-indigo-600" />
                            ) : (
                                <Monitor className="h-3.5 w-3.5 text-slate-500" />
                            )}
                        </button>
                        {onOpenInAppBrowser && (
                            <button
                                type="button"
                                onClick={onOpenInAppBrowser}
                                className="lg:hidden inline-flex items-center gap-1 rounded-xl bg-slate-900 text-white px-2.5 py-1.5 text-xs font-bold"
                                title="Built-In Web Portal"
                            >
                                <Globe className="h-3.5 w-3.5 text-amber-400" />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setMobileDrawerOpen(true)}
                            className="lg:hidden rounded-xl border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                            aria-label="Open menu"
                        >
                            <Menu className="h-4 w-4" />
                        </button>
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

                {/* Main Scrollable Workspace */}
                <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-6 space-y-5">
                    {children}
                </main>

                {/* Mobile Bottom Navigation */}
                <nav className="lg:hidden bg-white border-t border-slate-200 px-2 py-1.5 safe-area-pb flex items-center justify-around shrink-0">
                    {mobilePrimaryTabs.map((item) => {
                        const Icon = item.icon;
                        const active = item.id === activeTab;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => onSelectTab(item.id)}
                                className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-bold transition relative ${
                                    active ? "text-primary bg-indigo-50" : "text-slate-500"
                                }`}
                            >
                                <Icon className="h-4 w-4" />
                                <span className="truncate max-w-[68px]">
                                    {item.shortLabel || item.label}
                                </span>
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
                            <span>More</span>
                        </button>
                    )}
                </nav>
            </div>

            {/* Mobile Full Navigation Drawer */}
            {mobileDrawerOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div
                        className="fixed inset-0 bg-slate-950/60"
                        onClick={() => setMobileDrawerOpen(false)}
                    />
                    <div className="relative z-10 w-72 max-w-[85vw] bg-slate-950 text-white h-full flex flex-col shadow-2xl safe-area-pt safe-area-pb">
                        <div className="p-4 border-b border-white/10 flex items-center justify-between">
                            <div>
                                <p className="text-sm font-black truncate">{user.schoolName}</p>
                                <p className="text-[11px] text-amber-400 font-bold">{user.name}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setMobileDrawerOpen(false)}
                                className="p-1.5 rounded-lg bg-white/10"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-3 space-y-1">
                            {navItems.map((item) => {
                                const Icon = item.icon;
                                const active = item.id === activeTab;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => {
                                            onSelectTab(item.id);
                                            setMobileDrawerOpen(false);
                                        }}
                                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold ${
                                            active
                                                ? "bg-amber-500 text-slate-950"
                                                : "text-slate-300 hover:bg-white/10"
                                        }`}
                                    >
                                        <span className="flex items-center gap-2.5">
                                            <Icon className="h-4 w-4" />
                                            {item.label}
                                        </span>
                                        {item.badge !== undefined && Number(item.badge) > 0 && (
                                            <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px]">
                                                {item.badge}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="p-3 border-t border-white/10 space-y-2">
                            <button
                                type="button"
                                onClick={cycleTheme}
                                className="w-full flex items-center justify-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs font-bold text-slate-200"
                            >
                                {themeMode === "light" ? (
                                    <Sun className="h-4 w-4 text-amber-400" />
                                ) : themeMode === "dark" ? (
                                    <Moon className="h-4 w-4 text-indigo-300" />
                                ) : (
                                    <Monitor className="h-4 w-4 text-slate-400" />
                                )}
                                <span className="capitalize">Theme: {themeMode}</span>
                            </button>
                            {onOpenInAppBrowser && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMobileDrawerOpen(false);
                                        onOpenInAppBrowser();
                                    }}
                                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold"
                                >
                                    <Globe className="h-4 w-4 text-amber-400" />
                                    Built-In Web Portal
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onSignOut}
                                className="w-full flex items-center justify-center gap-2 rounded-xl bg-rose-500/20 border border-rose-500/40 px-3 py-2 text-xs font-extrabold text-rose-200"
                            >
                                <LogOut className="h-4 w-4" />
                                Sign Out
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

