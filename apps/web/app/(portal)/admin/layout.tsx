import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getPortalRole } from "@/app/actions/user-role";

export default async function AdminLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const session = await getServerSession(authOptions);

    if (!session || !session.user) {
        redirect("/login");
    }

    const user = session.user as any;
    const portalRole = await getPortalRole(user.id, user.role);

    // Access Control Guard: Only admins and superadmins belong in the /admin domain
    if (portalRole !== "admin" && portalRole !== "super") {
        console.log("[GUARD-ADMIN] Unauthorized access by " + portalRole);
        redirect("/login");
    }

    return <>{children}</>;
}
