import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { resolveDashboardPathForRole } from "@/lib/portal-paths";

export const dynamic = "force-dynamic";

/**
 * Login Callback Bridge (kept for bookmarks/direct links; client login routes directly when possible).
 */
export default async function LoginCallbackPage() {
    const session = await getServerSession(authOptions);

    if (!session || !session.user) {
        redirect("/login");
    }

    const user = session.user as any;
    const targetPath = resolveDashboardPathForRole(user.role);

    redirect(targetPath);
}
