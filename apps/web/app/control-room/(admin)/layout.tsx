import { Sidebar } from "@/components/sidebar";
import { MobileSidebar } from "@/components/mobile-sidebar";
import { ChevronDown, Bell, ShieldAlert, ShieldCheck } from "lucide-react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default async function ControlRoomLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const session = await getServerSession(authOptions);

    if (!session || !session.user) {
        redirect("/control-room");
    }

    const user = session.user as any;
    
    // Ensure only SUPERADMIN can access this layout
    if (user.role !== "SUPERADMIN") {
        redirect("/login");
    }

    let mustChangePassword = false;

    if (user.id) {
        const dbUser = await (prisma as any).user.findUnique({
            where: { id: user.id },
            select: { mustChangePassword: true }
        });
        if (dbUser) {
            mustChangePassword = dbUser.mustChangePassword;
        }
    }

    return (
        <div className="flex h-screen overflow-hidden bg-slate-50">
            {/* Control Room has a fixed, unbranded dark theme for its shell to distinguish it from School Portals */}
            <style dangerouslySetInnerHTML={{ __html: `
                :root {
                    --primary: 222 47% 11%;
                    --ring: 222 47% 11%;
                    --secondary: 47 100% 60%;
                    --accent: 47 100% 60%;
                }
            ` }} />
            
            <div className="hidden md:flex">
                <Sidebar role="super" schoolLogoUrl={null} />
            </div>
            <div className="flex flex-col flex-1 overflow-hidden min-w-0">
                <header className="flex h-14 items-center justify-between border-b bg-white px-3 md:px-5 shrink-0 transition-all min-w-0">
                    <div className="flex items-center gap-4">
                        <MobileSidebar role="super" schoolLogoUrl={null} />
                        <div className="flex items-center gap-2 hidden sm:flex">
                            <ShieldCheck className="h-5 w-5 text-emerald-600" />
                            <span className="font-black text-slate-800 text-xl tracking-tight">System Control Room</span>
                        </div>
                    </div>

                    <div className="flex items-center gap-6">
                        <button className="text-slate-400 hover:text-slate-600 relative">
                            <Bell className="h-5 w-5" />
                        </button>
                        <div className="flex items-center gap-3 border-l pl-6">
                            <div className="flex flex-col items-end hidden sm:flex">
                                <span className="text-sm font-semibold text-slate-900">{user.name}</span>
                                <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">Global Admin</span>
                            </div>
                            <Link href="/profile" className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity group">
                                <div className="h-9 w-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 font-bold shadow-sm uppercase group-hover:bg-slate-800 group-hover:text-white transition-colors duration-300">
                                    {user.name?.substring(0, 2) || "AD"}
                                </div>
                                <ChevronDown className="h-4 w-4 text-slate-400 group-hover:text-slate-800 transition-colors duration-300" />
                            </Link>
                        </div>
                    </div>
                </header>
                
                {mustChangePassword && (
                    <div className="bg-amber-600 text-white px-6 py-2.5 flex items-center justify-between animate-in slide-in-from-top duration-500">
                        <div className="flex items-center gap-3">
                            <div className="bg-white/20 p-1.5 rounded-lg">
                                <ShieldAlert className="h-4 w-4" />
                            </div>
                            <span className="text-sm font-black uppercase tracking-tight">Security Action Required:</span>
                            <span className="text-sm font-medium opacity-90">Please change your default system password immediately to secure the Control Room.</span>
                        </div>
                        <Button asChild size="sm" variant="secondary" className="h-8 rounded-lg font-black text-[10px] uppercase tracking-widest bg-white text-amber-700 hover:bg-slate-50 shadow-sm transition-all active:scale-95">
                            <Link href="/profile">Change Now</Link>
                        </Button>
                    </div>
                )}

                <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 md:p-6 bg-slate-50">
                    <div className="w-full max-w-7xl mx-auto space-y-6">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}
