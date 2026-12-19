import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ProfileForm } from "./profile-form";
import { prisma } from "@/lib/db";
import { resolveEffectiveSchoolBranding } from "@/lib/tenant";

export const dynamic = "force-dynamic";

const ROLE_LABELS: Record<string, string> = {
    SUPERADMIN: "Platform SuperAdmin",
    DIRECTOR: "School Director",
    ADMIN: "School Administrator",
    EXAMINER: "Authorized OMR Examiner",
};

export default async function ProfilePage() {
    const session = await getServerSession(authOptions);

    if (!session || !session.user) {
        redirect("/login");
    }

    const sessionUser = session.user as any;

    let isDemo = false;
    let roleTitle: string | undefined = undefined;
    let institutionName = "GenAlpha OMR";
    let themePrimary = "#1d4ed8";
    let createdAtStr = "—";
    let mustChangePassword = false;
    let contextItems: { label: string; value: string; badgeTone?: "emerald" | "amber" | "slate" }[] = [];

    if (sessionUser.id) {
        const dbUser = await prisma.user.findUnique({
            where: { id: sessionUser.id as string },
            select: {
                createdAt: true,
                mustChangePassword: true,
                role: true,
                school: {
                    select: {
                        name: true,
                        campusName: true,
                        subdomain: true,
                        themePrimary: true,
                        themeSecondary: true,
                        group: {
                            select: {
                                name: true,
                                themePrimary: true,
                                themeSecondary: true,
                            },
                        },
                    },
                },
                directorProfile: {
                    select: {
                        group: {
                            select: {
                                name: true,
                                subdomain: true,
                                themePrimary: true,
                                _count: { select: { campuses: true } },
                            },
                        },
                    },
                },
                adminProfile: {
                    select: { roleTitle: true, isApproved: true },
                },
                examinerProfile: {
                    select: {
                        examinerCode: true,
                        phone: true,
                        _count: { select: { assignedExams: true } },
                    },
                },
            },
        });

        if (dbUser) {
            isDemo =
                dbUser.school?.subdomain === "demo" ||
                dbUser.directorProfile?.group?.subdomain === "demo";

            mustChangePassword = Boolean(dbUser.mustChangePassword);

            if (dbUser.createdAt) {
                createdAtStr = new Date(dbUser.createdAt).toLocaleDateString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                });
            }

            if (dbUser.school) {
                institutionName = dbUser.school.campusName
                    ? `${dbUser.school.group?.name || dbUser.school.name} (${dbUser.school.campusName})`
                    : dbUser.school.name;
                const branding = resolveEffectiveSchoolBranding(dbUser.school, dbUser.school.group);
                if (branding.themePrimary) themePrimary = branding.themePrimary;
            } else if (dbUser.directorProfile?.group) {
                institutionName = dbUser.directorProfile.group.name;
                if (dbUser.directorProfile.group.themePrimary) {
                    themePrimary = dbUser.directorProfile.group.themePrimary;
                }
            }

            if (dbUser.adminProfile) {
                roleTitle = dbUser.adminProfile.roleTitle || undefined;
                contextItems = [
                    {
                        label: "Designation",
                        value: dbUser.adminProfile.roleTitle || "Administrator",
                    },
                    {
                        label: "Access Status",
                        value: dbUser.adminProfile.isApproved === false ? "Pending Approval" : "Approved",
                        badgeTone: dbUser.adminProfile.isApproved === false ? "amber" : "emerald",
                    },
                ];
            } else if ((dbUser as any).examinerProfile) {
                const ep = (dbUser as any).examinerProfile;
                contextItems = [
                    {
                        label: "Examiner App ID",
                        value: ep.examinerCode || "EXAMINER",
                        badgeTone: "emerald",
                    },
                    {
                        label: "Assigned Exams",
                        value: `${ep._count?.assignedExams ?? 0} assigned`,
                    },
                    ...(ep.phone ? [{ label: "Phone Number", value: ep.phone }] : []),
                ];
            } else if (dbUser.directorProfile?.group) {
                contextItems = [
                    {
                        label: "Institution Group",
                        value: dbUser.directorProfile.group.name,
                    },
                    {
                        label: "Active Campuses",
                        value: String(dbUser.directorProfile.group._count?.campuses ?? 0),
                    },
                ];
            }
        }
    }

    const roleKey = String(sessionUser.role || "ADMIN").toUpperCase();
    const roleDisplay = ROLE_LABELS[roleKey] || roleKey;
    const displayName = sessionUser.name || "Portal User";
    const initials = displayName
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((part: string) => part[0]?.toUpperCase() || "")
        .join("") || "U";

    return (
        <div className="space-y-6 pb-12 max-w-6xl mx-auto">
            {/* Hero Banner */}
            <div className="rounded-3xl bg-white shadow-sm p-5 sm:p-7 border-2 border-primary ring-2 ring-primary/15 ring-offset-2 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="space-y-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase bg-primary/10 text-primary border border-primary/20">
                        Account Settings
                    </span>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-slate-900">
                        My Profile &amp; Security
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
                        Manage your personal details, login email, and password credentials for{" "}
                        <span className="font-bold text-primary">{institutionName}</span>.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
                    <span className="inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200">
                        {roleDisplay}
                    </span>
                    {mustChangePassword && (
                        <span className="inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                            Password Update Required
                        </span>
                    )}
                </div>
            </div>

            {mustChangePassword && !isDemo && (
                <div className="bg-amber-50 border border-amber-200 border-l-4 border-l-amber-500 rounded-2xl p-5">
                    <p className="text-sm md:text-base font-bold text-amber-900">
                        First-time security action required
                    </p>
                    <p className="text-sm text-amber-800 font-medium mt-1">
                        Your account is currently using a temporary system-issued password. Please set a new personal password below to clear this notice.
                    </p>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Column: Identity Overview Card */}
                <div className="lg:col-span-4 space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-primary shadow-sm p-6 space-y-5">
                        <div className="flex items-center gap-3.5">
                            <div className="h-14 w-14 rounded-2xl flex items-center justify-center bg-primary/10 border border-primary/20 text-primary font-black text-lg shrink-0">
                                {initials}
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-lg md:text-xl font-black tracking-tight text-slate-900 truncate">
                                    {displayName}
                                </h2>
                                <p className="text-xs sm:text-sm font-semibold text-slate-700 truncate mt-0.5">
                                    {sessionUser.email}
                                </p>
                            </div>
                        </div>

                        <div className="border-t border-primary/15 pt-4 space-y-3.5 text-sm">
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-600">Portal Role</span>
                                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-primary/10 text-primary border border-primary/20">
                                    {roleDisplay}
                                </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-600">Institution</span>
                                <span className="font-bold text-slate-900 text-right truncate max-w-[190px]">
                                    {institutionName}
                                </span>
                            </div>
                            {contextItems.map((item) => (
                                <div
                                    key={item.label}
                                    className="flex items-center justify-between gap-2"
                                >
                                    <span className="font-semibold text-slate-600">{item.label}</span>
                                    {item.badgeTone ? (
                                        <span
                                            className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${item.badgeTone === "emerald"
                                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                : item.badgeTone === "amber"
                                                    ? "bg-amber-50 text-amber-800 border-amber-200"
                                                    : "bg-sky-50 text-sky-800 border-sky-200"
                                                }`}
                                        >
                                            {item.value}
                                        </span>
                                    ) : (
                                        <span className="font-bold text-slate-900 text-right">
                                            {item.value}
                                        </span>
                                    )}
                                </div>
                            ))}
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-600">Security State</span>
                                <span
                                    className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${mustChangePassword
                                        ? "bg-amber-50 text-amber-800 border-amber-200"
                                        : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                        }`}
                                >
                                    {mustChangePassword ? "Reset Required" : "Verified"}
                                </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-600">Member Since</span>
                                <span className="text-xs sm:text-sm font-semibold text-slate-700">{createdAtStr}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Column: Editable Form */}
                <div className="lg:col-span-8">
                    <ProfileForm
                        initialData={{
                            name: sessionUser.name || "",
                            email: sessionUser.email || "",
                            role: roleKey,
                            roleTitle,
                        }}
                        isDemo={isDemo}
                        themePrimary={themePrimary}
                    />
                </div>
            </div>
        </div>
    );
}
