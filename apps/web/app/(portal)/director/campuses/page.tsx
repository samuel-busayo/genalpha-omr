import { getDirectorCampuses } from "@/app/actions/director";
import { CampusesClient } from "./campuses-client";
import { AlertCircle } from "lucide-react";

export const metadata = {
    title: "Campuses | Director Portal",
    description: "Manage autonomous school campuses, branches, and administrators."
};

export const dynamic = "force-dynamic";

export default async function DirectorCampusesPage() {
    const res = await getDirectorCampuses();

    if (!res.success || !res.campuses) {
        return (
            <div className="p-8 max-w-4xl mx-auto mt-10">
                <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800">
                    <h2 className="text-lg font-bold flex items-center gap-2">
                        <AlertCircle className="w-5 h-5 text-rose-600" />
                        Campuses Error
                    </h2>
                    <p className="mt-2 text-sm text-rose-700">
                        {res.error || "Unable to load campuses."}
                    </p>
                </div>
            </div>
        );
    }

    return (
        <CampusesClient
            maxCampuses={res.maxCampuses || 3}
            campuses={res.campuses}
        />
    );
}

