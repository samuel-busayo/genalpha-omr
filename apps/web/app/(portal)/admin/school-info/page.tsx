import { prisma as db } from "@/lib/db";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SchoolInfoForm } from "./school-info-form";

export const dynamic = "force-dynamic";

export default async function SchoolInfoPage() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        redirect("/login");
    }

    const user = session.user as any;
    if (user.role !== "ADMIN" && user.role !== "SUPERADMIN") {
        redirect("/login");
    }

    if (!user.schoolId) {
        return (
            <div className="p-8 rounded-xl border border-rose-200 bg-rose-50 text-sm font-semibold text-rose-700">
                Admin account is not bound to an active school database.
            </div>
        );
    }

    const school = await db.school.findUnique({
        where: { id: user.schoolId },
        select: {
            id: true,
            name: true,
            campusName: true,
            groupId: true,
            subdomain: true,
            logoUrl: true,
            address: true,
            email: true,
            phone: true,
            slogan: true,
            themePrimary: true,
            group: { select: { name: true, logoUrl: true } },
        },
    });

    if (!school) {
        return (
            <div className="p-8 rounded-xl border border-rose-200 bg-rose-50 text-sm font-semibold text-rose-700">
                School record not found.
            </div>
        );
    }

    const displayTitle = school.campusName
        ? `${school.group?.name || school.name} — ${school.campusName}`
        : school.name;

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="space-y-1">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold uppercase tracking-wider">
                    Management &bull; Institution Profile
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                    School Info
                </h1>
                <p className="text-sm text-slate-500 max-w-2xl">
                    Add and update your institution&apos;s location address, official email address, phone contacts, and school slogan or motto.
                </p>
            </div>

            <SchoolInfoForm
                school={{
                    id: school.id,
                    name: school.name,
                    displayTitle,
                    subdomain: school.subdomain,
                    logoUrl: school.logoUrl || school.group?.logoUrl || null,
                    isMultiCampus: Boolean(school.groupId),
                    address: school.address || "",
                    email: school.email || "",
                    phone: school.phone || "",
                    slogan: school.slogan || "",
                    themePrimary: school.themePrimary || "#0f172a",
                }}
            />
        </div>
    );
}

