import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { hexToHsl } from "@/lib/utils";
import {
  LayoutDashboard,
  BookOpen,
  FileText,
  GraduationCap,
  Package,
  BarChart3,
  Settings,
  UserCheck,
  LogOut,
  Bell,
  ChevronLeft,
  Menu,
  ClipboardCheck
} from "lucide-react";

// Admin navigation links
const adminNavigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Academics", href: "/academic", icon: BookOpen },
  { name: "Students", href: "/students", icon: GraduationCap },
  { name: "Exams", href: "/exams", icon: FileText },
  { name: "Examiners", href: "/examiners", icon: UserCheck },
  { name: "Results", href: "/results", icon: BarChart3 },
  { name: "Settings", href: "/settings", icon: Settings },
];

// Examiner navigation links
const examinerNavigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "OMR Marking", href: "/marking", icon: ClipboardCheck },
  { name: "Results", href: "/results", icon: BarChart3 },
];

interface TenantInfo {
  is_school: boolean;
  name?: string | null;
  slug?: string | null;
  logo_url?: string | null;
  theme_primary?: string | null;
  theme_secondary?: string | null;
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [tenantInfo, setTenantInfo] = useState<TenantInfo | null>(() => {
    try {
      const cached = localStorage.getItem("omr_tenant_info");
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });

  // Persistent collapsed state for desktop sidebar
  const [isCollapsed, setIsCollapsed] = useState(() => {
    return localStorage.getItem("sidebar_collapsed") === "true";
  });

  // Current logged in user from local storage
  const [user] = useState<{ full_name: string; role: string; email: string } | null>(() => {
    try {
      const u = localStorage.getItem("omr_user");
      return u ? JSON.parse(u) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const fetchTenantInfo = async () => {
      try {
        const res = await fetch("/api/v1/auth/tenant-info");
        if (res.ok) {
          const data = await res.json();
          setTenantInfo(data);
          localStorage.setItem("omr_tenant_info", JSON.stringify(data));
        }
      } catch (err) {
        console.error("Failed to fetch tenant configuration", err);
      }
    };
    fetchTenantInfo();
  }, []);

  const handleToggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      localStorage.setItem("sidebar_collapsed", String(next));
      return next;
    });
  };

  const handleLogout = () => {
    localStorage.removeItem("omr_token");
    localStorage.removeItem("omr_access_token");
    localStorage.removeItem("omr_refresh_token");
    localStorage.removeItem("omr_user");
    navigate("/login");
  };

  const getThemeStyles = () => {
    if (!tenantInfo?.theme_primary) return null;
    try {
      const primaryHsl = hexToHsl(tenantInfo.theme_primary);
      let styles = `--primary: ${primaryHsl};\n--ring: ${primaryHsl};\n`;
      if (tenantInfo.theme_secondary) {
        const secondaryHsl = hexToHsl(tenantInfo.theme_secondary);
        styles += `--secondary: ${secondaryHsl};\n--accent: ${secondaryHsl};\n`;
      }
      return (
        <style dangerouslySetInnerHTML={{ __html: `
          :root {
            ${styles}
          }
        `}} />
      );
    } catch (e) {
      console.error("Failed to parse theme colors", e);
      return null;
    }
  };

  const schoolName = tenantInfo?.name || "GenAlpha OMR";
  const userName = user?.full_name || "Admin User";
  const userRole = user?.role || "ADMIN";
  const userInitials = userName.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {getThemeStyles()}

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Container */}
      <div 
        className={`
          fixed inset-y-0 left-0 z-50 text-white shadow-xl transform transition-all duration-300 ease-in-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 flex flex-col
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
          ${isCollapsed ? "w-[76px]" : "w-64"}
        `}
        style={{ backgroundColor: tenantInfo?.theme_primary || '#002147' }}
      >
        {/* Sidebar Collapse Toggle Button (Desktop Only) */}
        <button 
          onClick={handleToggleCollapse}
          className="hidden lg:flex absolute -right-3 top-5 h-6 w-6 items-center justify-center rounded-full bg-amber-500 hover:bg-amber-600 text-slate-900 shadow-md z-30 transition-transform duration-200"
          style={{ boxShadow: `0 0 0 2px ${tenantInfo?.theme_primary || '#002147'}` }}
          title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
        >
          <ChevronLeft className={`h-4 w-4 transition-transform duration-300 ${isCollapsed ? "rotate-180" : ""}`} />
        </button>

        {/* Sidebar Header / Brand */}
        <div className="flex items-center px-5 h-16 border-b border-white/10 overflow-hidden">
          <Link to="/" className="flex items-center gap-2.5 font-bold tracking-tight text-white hover:text-amber-500 transition-colors w-full truncate">
            {tenantInfo?.logo_url ? (
              <img src={tenantInfo.logo_url} alt="Logo" className="w-8 h-8 object-contain rounded-md shrink-0 bg-white/10 p-0.5" />
            ) : (
              <div className="w-8 h-8 rounded-md bg-white/10 flex items-center justify-center shrink-0">
                <GraduationCap className="h-5 w-5 text-amber-500" />
              </div>
            )}
            {!isCollapsed && <span className="truncate text-base tracking-wider uppercase font-black">OMR System</span>}
          </Link>
        </div>
        
        {/* Navigation items */}
        <nav className="flex-1 px-3 py-6 space-y-1.5 overflow-y-auto">
          {(userRole.toUpperCase() === "EXAMINER" ? examinerNavigation : adminNavigation).map((item) => {
            const isActive = location.pathname === item.href || (item.href !== "/dashboard" && location.pathname.startsWith(item.href));
            const Icon = item.icon;
            return (
              <Link
                key={item.name}
                to={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`
                  group flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-xl transition-all
                  ${isActive 
                    ? "bg-amber-500 text-slate-900 shadow-lg shadow-amber-500/10 font-bold" 
                    : "text-blue-100 hover:bg-white/5 hover:text-white"
                  }
                  ${isCollapsed ? "justify-center px-0" : ""}
                `}
                title={isCollapsed ? item.name : undefined}
              >
                <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-slate-900" : "text-blue-200 group-hover:text-white"}`} />
                {!isCollapsed && <span className="truncate">{item.name}</span>}
              </Link>
            );
          })}
        </nav>
        
        {/* Sidebar Footer Section */}
        <div className="p-3 border-t border-white/10 flex flex-col gap-1.5 mt-auto">
          {/* Logout Button */}
          <button 
            onClick={handleLogout}
            className={`
              w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all text-blue-300 hover:bg-rose-950/40 hover:text-rose-400
              ${isCollapsed ? "justify-center px-0" : ""}
            `}
            title={isCollapsed ? "Log out" : undefined}
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" />
            {!isCollapsed && <span className="truncate">Log out</span>}
          </button>
        </div>
      </div>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="bg-white/80 backdrop-blur-md shadow-sm border-b border-slate-200 sticky top-0 z-30">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                type="button"
                className="lg:hidden p-2 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                onClick={() => setSidebarOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </button>
              
              <h1 className="text-lg font-bold text-slate-900 truncate">
                {schoolName}
              </h1>
            </div>

            <div className="flex items-center gap-3">
              {/* Notification Bell */}
              <button className="text-slate-500 hover:text-slate-700 transition-colors relative p-2 hover:bg-slate-100 rounded-xl">
                <Bell className="h-5 w-5" />
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-rose-500" />
              </button>

              {/* User Avatar Circle */}
              <div className="flex items-center gap-2.5 border-l pl-3 ml-1 text-left">
                <div 
                  onClick={() => navigate("/profile")}
                  className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-black text-xs uppercase border border-primary/20 cursor-pointer hover:scale-105 active:scale-95 transition-all shadow-sm" 
                  title={userName}
                >
                  {userInitials}
                </div>
                <div className="hidden md:flex flex-col">
                  <span className="text-xs font-black text-slate-800 leading-none">{userName}</span>
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider mt-1">{userRole}</span>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main scrollable area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}


