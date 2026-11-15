import { getDirectorAdminsDirectory } from "@/app/actions/director-oversight";
import { AdminsDirectoryClient } from "./admins-directory-client";
import { AlertCircle } from "lucide-react";

export const metadata = {
    title: "Campus Administrators | Director Portal",
    description: "All campus administrator profiles, roles, login emails, and passwords across campuses.",
};

export const dynamic = "force-dynamic";

export default async function DirectorAdministratorsPage() {
    const res = await getDirectorAdminsDirectory();

    if (!res.success) {
        return (
            <div className="p-8 max-w-4xl mx-auto mt-10">
                <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                        <h2 className="text-base font-bold">Unable to Load Campus Administrators</h2>
                        <p className="text-sm mt-1">{res.error}</p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <AdminsDirectoryClient
            institutionName={res.institutionName || "Institution"}
            campuses={res.campuses || []}
            admins={res.admins || []}
            kpis={
                res.kpis || {
                    totalAdmins: 0,
                    approvedAdmins: 0,
                    pendingAdmins: 0,
                    totalCampuses: 0,
                }
            }
        />
    );
}

