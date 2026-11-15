"use server";

/**
 * Resolves the specific portal role for a user.
 */
export async function getPortalRole(_userId: string, baseRole: string) {
    const role = (baseRole || "").toUpperCase();

    if (role === "SUPERADMIN") return "super";
    if (role === "DIRECTOR") return "director";
    if (role === "ADMIN") return "admin";
    if (role === "EXAMINER") return "examiner";

    return "guest";
}

/**
 * Determines the target dashboard path for a user.
 */
export async function getUserDashboardRedirect(userId: string, baseRole: string) {
    const role = await getPortalRole(userId, baseRole);

    const paths: Record<string, string> = {
        super: "/control-room/dashboard",
        director: "/director",
        admin: "/admin",
        examiner: "/examiner",
    };

    return paths[role] || "/login";
}
