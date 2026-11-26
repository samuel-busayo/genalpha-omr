"use server";

import { normalizePortalRoleKey, resolveDashboardPathForRole } from "@/lib/portal-paths";

/**
 * Resolves the specific portal role for a user.
 */
export async function getPortalRole(_userId: string, baseRole: string) {
    return normalizePortalRoleKey(baseRole);
}

/**
 * Determines the target dashboard path for a user.
 */
export async function getUserDashboardRedirect(_userId: string, baseRole: string) {
    return resolveDashboardPathForRole(baseRole);
}
