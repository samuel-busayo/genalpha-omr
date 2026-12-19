import { Sidebar } from "@/components/sidebar";
import { MobileSidebar } from "@/components/mobile-sidebar";
import { ChevronDown, ShieldAlert } from "lucide-react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getPortalRole } from "@/app/actions/user-role";
import { CbtDownloadButton } from "@/components/cbt-download-button";
import { NotificationBell } from "@/components/notification-bell";
import { resolveEffectiveSchoolBranding } from "@/lib/tenant";
import { hexToHsl } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PortalLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const session = await getServerSession(authOptions);

    if (!session || !session.user) {
        redirect("/login");
    }

    const user = session.user as any;
    const headerList = await headers();
    const activeSubdomain = (headerList.get("x-subdomain") || "").trim().toLowerCase();

    // Never allow school portal dashboards (/admin, /director, /examiner) to render on the root domain without a tenant subdomain
    if (!activeSubdomain && user.role !== "SUPERADMIN") {
        redirect("/");
    }

    // Concurrently fetch portal role and school branding in a single parallel round-trip
    const [userRole, dbUser] = await Promise.all([
        getPortalRole(user.id, user.role),
        user.id
            ? (prisma as any).user.findUnique({
                where: { id: user.id },
                select: {
                    mustChangePassword: true,
                    school: {
                        select: {
                            name: true,
                            subdomain: true,
                            campusName: true,
                            logoUrl: true,
                            themePrimary: true,
                            themeSecondary: true,
                            status: true,
                            suspensionReason: true,
                            group: {
                                select: {
                                    name: true,
                                    subdomain: true,
                                    logoUrl: true,
                                    themePrimary: true,
                                    themeSecondary: true,
                                    status: true,
                                    suspensionReason: true,
                                }
                            }
                        }
                    },
                    directorProfile: {
                        select: {
                            group: {
                                select: {
                                    name: true,
                                    subdomain: true,
                                    logoUrl: true,
                                    themePrimary: true,
                                    themeSecondary: true,
                                    status: true,
                                    suspensionReason: true,
                                }
                            }
                        }
                    }
                }
            })
            : Promise.resolve(null)
    ]);

    if (activeSubdomain && user.role !== "SUPERADMIN" && dbUser) {
        const allowedSubdomains = [
            dbUser.school?.subdomain,
            dbUser.school?.group?.subdomain,
            dbUser.directorProfile?.group?.subdomain,
        ]
            .filter(Boolean)
            .map((s: string) => s.trim().toLowerCase());

        if (allowedSubdomains.length > 0 && !allowedSubdomains.includes(activeSubdomain)) {
            redirect("/login");
        }
    }

    let schoolName = "GenAlpha OMR System";
    let schoolLogoUrl: string | null = null;
    let mustChangePassword = false;

    let isSuspended = false;
    let suspensionReason: string | null = null;
    let themePrimary: string | null = null;
    let themeSecondary: string | null = null;

    if (dbUser) {
        mustChangePassword = dbUser.mustChangePassword;

        if (userRole === "director" && dbUser.directorProfile?.group) {
            const grp = dbUser.directorProfile.group;
            schoolName = grp.name;
            schoolLogoUrl = grp.logoUrl;
            themePrimary = grp.themePrimary;
            themeSecondary = grp.themeSecondary;
            isSuspended = grp.status === "SUSPENDED";
            suspensionReason = grp.suspensionReason;
        } else if (dbUser.school) {
            const sch = dbUser.school;
            const grp = sch.group;

            // Format name with campus indicator if multi-campus
            if (sch.campusName) {
                schoolName = `${grp?.name || sch.name} — ${sch.campusName}`;
            } else {
                schoolName = sch.name;
            }

            const effectiveBranding = resolveEffectiveSchoolBranding(sch, grp);
            schoolLogoUrl = effectiveBranding.logoUrl;
            themePrimary = effectiveBranding.themePrimary;
            themeSecondary = effectiveBranding.themeSecondary;

            // Suspended if either the specific campus OR the overarching school group is suspended
            isSuspended = sch.status === "SUSPENDED" || grp?.status === "SUSPENDED";
            suspensionReason = sch.suspensionReason || grp?.suspensionReason || null;
        }
    }

    // Helper to inject native hex -> HSL override string natively.
    const getThemeStyles = () => {
        if (!themePrimary && !themeSecondary) return null;

        let styles = "";
        // Overwrite tailwind space-separated `H S L` properties implicitly.
        if (themePrimary) styles += `--primary: ${hexToHsl(themePrimary)};\n--ring: ${hexToHsl(themePrimary)};\n`;
        if (themeSecondary) styles += `--secondary: ${hexToHsl(themeSecondary)};\n--accent: ${hexToHsl(themeSecondary)};\n`;

        return (
            <style dangerouslySetInnerHTML={{
                __html: `
                :root {
                    ${styles}
                }
                .dark {
                    ${styles}
                }
            ` }} />
        );
    };

    if (isSuspended) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-slate-50 p-4">
                <div className="max-w-md w-full bg-white rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-200 p-8 text-center space-y-4 animate-in fade-in zoom-in-95 duration-500">
                    <div className="h-20 w-20 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner ring-1 ring-rose-100">
                        <ShieldAlert className="h-10 w-10 relative z-10" />
                    </div>
                    <h1 className="text-2xl font-black text-slate-900 tracking-tight">Access Suspended</h1>
                    <p className="text-sm text-slate-500 font-medium">
                        Your portal instance has been temporarily disabled by the global system administrators.
                    </p>

                    {userRole === "admin" && suspensionReason && (
                        <div className="mt-8 p-4 bg-rose-50 border border-rose-100 rounded-xl text-left">
                            <span className="text-[10px] font-bold uppercase tracking-widest text-rose-600 block mb-1">Administrator Notice</span>
                            <p className="text-sm font-semibold text-rose-900">{suspensionReason}</p>
                        </div>
                    )}

                    {(userRole !== "admin" || !suspensionReason) && (
                        <div className="mt-8 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                            <p className="text-[13px] font-bold text-slate-600">Please contact your School Administrator for further instructions.</p>
                        </div>
                    )}

                    <div className="pt-6">
                        <Button asChild variant="outline" className="w-full font-bold h-11 rounded-xl">
                            <Link href="/login">Return to Login</Link>
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-screen overflow-hidden bg-slate-50 print:block print:h-auto print:overflow-visible print:bg-white">
            {getThemeStyles()}
            <div className="hidden md:flex print:hidden">
                <Sidebar role={userRole} schoolLogoUrl={schoolLogoUrl} />
            </div>
            <div className="flex flex-col flex-1 overflow-hidden min-w-0 print:block print:overflow-visible">
                <header className="flex h-14 items-center justify-between border-b bg-white px-3 md:px-5 shrink-0 transition-all min-w-0 gap-2 print:hidden">
                    <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
                        <MobileSidebar role={userRole} schoolLogoUrl={schoolLogoUrl} />
                        <div className="flex items-center gap-2.5 min-w-0">
                            {schoolLogoUrl && (
                                <div className="h-8 w-8 rounded-lg border border-slate-200 bg-white p-0.5 flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={schoolLogoUrl}
                                        alt={`${schoolName} Logo`}
                                        className="w-full h-full object-contain"
                                    />
                                </div>
                            )}
                            <span className="font-black text-primary text-sm sm:text-lg lg:text-xl tracking-tight truncate max-w-[160px] sm:max-w-[360px] lg:max-w-none">
                                {schoolName}
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-5 shrink-0">
                        <NotificationBell role={userRole} />
                        <div className="flex items-center gap-2 sm:gap-3 border-l pl-2.5 sm:pl-5">
                            <div className="hidden sm:flex flex-col items-end">
                                <span className="text-sm font-semibold text-slate-900 leading-tight">{user.name}</span>
                                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">{userRole}</span>
                            </div>
                            <Link href="/profile" className="flex items-center gap-1.5 cursor-pointer hover:opacity-80 transition-opacity group">
                                <div className="h-9 w-9 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold shadow-sm uppercase group-hover:bg-primary group-hover:text-white transition-colors duration-300 text-xs">
                                    {user.name?.substring(0, 2) || "U"}
                                </div>
                                <ChevronDown className="hidden sm:block h-4 w-4 text-slate-400 group-hover:text-slate-800 transition-colors duration-300" />
                            </Link>
                        </div>
                    </div>
                </header>

                {mustChangePassword && (
                    <div className="bg-amber-600 text-white px-3 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 animate-in slide-in-from-top duration-500 print:hidden">
                        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                            <div className="bg-white/20 p-1.5 rounded-lg shrink-0 mt-0.5 sm:mt-0">
                                <ShieldAlert className="h-4 w-4" />
                            </div>
                            <div className="text-xs sm:text-sm min-w-0">
                                <span className="font-black uppercase tracking-tight mr-1.5">Security Action Required:</span>
                                <span className="font-medium opacity-95">Please change your temporary password to secure your account.</span>
                            </div>
                        </div>
                        <Button asChild size="sm" variant="secondary" className="h-8 rounded-lg font-black text-[10px] uppercase tracking-widest bg-white text-amber-700 hover:bg-slate-50 shadow-sm transition-all active:scale-95 self-start sm:self-auto shrink-0">
                            <Link href="/profile">Change Now</Link>
                        </Button>
                    </div>
                )}

                <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 md:p-6 print:overflow-visible print:p-0">
                    <div className="w-full max-w-7xl mx-auto print:max-w-none">
                        {children}
                    </div>
                </main>
            </div>

            {userRole === "admin" && (
                <div className="print:hidden">
                    <CbtDownloadButton role={userRole} />
                </div>
            )}
        </div>
    );
}
