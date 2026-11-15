import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getUserDashboardRedirect } from "@/app/actions/user-role";

export const dynamic = "force-dynamic";

/**
 * Login Callback Bridge
 * 
 * This server-side component handles the final redirection for all authenticated users.
 * It is designated to prevent "shell game" redirects in layouts and provide a unified,
 * role-aware entry point into the portal.
 */
export default async function LoginCallbackPage() {
    const session = await getServerSession(authOptions);

    if (!session || !session.user) {
        console.log("[AUTH-BRIDGE] No session found, returning to login");
        redirect("/login");
    }

    const user = session.user as any;
    
    // Resolve the exact dashboard path for this specific user role/assignment
    const targetPath = await getUserDashboardRedirect(user.id, user.role);
    
    console.log(`[AUTH-BRIDGE] User ${user.email} (Role: ${user.role}) -> Redirecting to ${targetPath}`);
    
    redirect(targetPath);
}
