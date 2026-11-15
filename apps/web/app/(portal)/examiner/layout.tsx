import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getPortalRole } from "@/app/actions/user-role";

export default async function ExaminerLayout({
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

    if (portalRole !== "examiner" && portalRole !== "admin" && portalRole !== "super") {
        console.log("[GUARD-EXAMINER] Unauthorized access by " + portalRole);
        redirect("/login");
    }

    return <>{children}</>;
}

