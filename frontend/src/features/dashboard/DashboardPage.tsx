import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { SetupWizard } from "@/features/onboarding/SetupWizard";
import { apiGet } from "@/lib/api";
import { 
  Users, 
  GraduationCap, 
  FileText, 
  Plus, 
  BookOpen, 
  Clock, 
  ChevronRight, 
  FolderKanban,
  BookMarked,
  QrCode
} from "lucide-react";

interface ActivityItem {
  action: string;
  user: string;
  date: string;
}

interface RecentStudent {
  name: string;
  class_name: string;
  status: string;
}

interface DashboardStats {
  active_session: string;
  active_term: string;
  student_count: number;
  class_count: number;
  subject_count: number;
  exam_count: number;
  recent_activity: ActivityItem[];
  recent_students: RecentStudent[];
}

interface Exam {
  id: string;
  title: string;
  class_name: string;
  subject_name: string;
  question_count: number;
  status: string;
  class_id: string;
}

interface ResultPackage {
  id: string;
  exam_title: string;
  student_count: number;
  marker_name: string;
  status: string;
  created_at: string;
}

export function DashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<ResultPackage[]>([]);
  const [tenantInfo, setTenantInfo] = useState<any>(() => {
    try {
      const cached = localStorage.getItem("omr_tenant_info");
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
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

  const userRole = user?.role || "ADMIN";
  const isAdmin = userRole.toUpperCase() !== "EXAMINER";

  useEffect(() => {
    const fetchStats = async () => {
      const token = localStorage.getItem("omr_token");
      if (!token) {
        navigate("/login");
        return;
      }

      try {
        const statsRes = await fetch("/api/v1/dashboard/stats", {
          headers: {
            "Authorization": `Bearer ${token}`
          }
        });
        if (statsRes.ok) {
          const statsData = await statsRes.json();
          setStats(statsData);
        } else if (statsRes.status === 401) {
          localStorage.removeItem("omr_token");
          navigate("/login");
          return;
        }

        // Fetch tenant configuration, exams, and results
        const [tenantRes, examsData, resultsData] = await Promise.all([
          fetch("/api/v1/auth/tenant-info").then(r => r.ok ? r.json() : null).catch(() => null),
          apiGet<Exam[]>("/exams").catch(() => []),
          apiGet<ResultPackage[]>("/results").catch(() => [])
        ]);
        setTenantInfo(tenantRes);
        if (tenantRes) {
          localStorage.setItem("omr_tenant_info", JSON.stringify(tenantRes));
        }
        setExams(examsData);
        setResults(resultsData);
      } catch (err) {
        console.error("Failed to fetch dashboard stats", err);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, [navigate]);

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-3">
          <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-500 font-medium text-sm">Loading workspace dashboard...</p>
        </div>
      </DashboardLayout>
    );
  }

  const s = stats || {
    active_session: "Not Set",
    active_term: "Not Set",
    student_count: 0,
    class_count: 0,
    subject_count: 0,
    exam_count: 0,
    recent_activity: [{ action: "Workspace initialized", user: "System", date: "Recently" }],
    recent_students: [],
  };

  // Stats calculations for Teacher/Examiner view
  const totalAssignedExams = exams.length;
  const teacherResults = results.filter(r => r.marker_name === user?.full_name);
  const totalSyncedScripts = teacherResults.reduce((acc, r) => acc + r.student_count, 0);
  const pendingApprovals = teacherResults.filter(r => ["uploaded", "verified", "validated", "awaiting_approval"].includes(r.status)).length;
  const completedExams = teacherResults.filter(r => r.status === "published" || r.status === "approved").length;

  return (
    <DashboardLayout>
      {isAdmin && <SetupWizard />}

      <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-10">
        
        {isAdmin ? (
          // ── ADMIN VIEW ─────────────────────────────────────────────────────────────
          <>
            {/* Hero Section */}
            <div className="relative overflow-hidden rounded-2xl bg-white border-2 border-primary shadow-sm text-slate-900 p-6 md:p-8">
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="text-left">
                  <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                    Welcome Back, {user?.full_name || "Admin"}!
                  </h1>
                  <p className="text-slate-600 mt-2 text-base font-medium max-w-xl">
                    Here is what's happening in your OMR environment today.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-4">
                    <div className="px-2.5 py-1 md:px-3 rounded-full bg-primary/10 text-primary text-[10px] md:text-xs font-bold uppercase tracking-widest border border-primary/20 flex items-center shadow-sm truncate max-w-[200px]">
                      Session: {s.active_session}
                    </div>
                    <div className="px-2.5 py-1 md:px-3 rounded-full bg-emerald-50 text-emerald-700 text-[10px] md:text-xs font-bold uppercase tracking-widest border border-emerald-200 flex items-center shadow-sm shrink-0">
                      Term: {s.active_term}
                    </div>
                    <div className="px-2.5 py-1 md:px-3 rounded-full bg-blue-50 text-blue-700 text-[10px] md:text-xs font-bold uppercase tracking-widest border border-blue-200 flex items-center shadow-sm shrink-0">
                      Students: {s.student_count}
                    </div>
                    <div className="px-2.5 py-1 md:px-3 rounded-full bg-purple-50 text-purple-700 text-[10px] md:text-xs font-bold uppercase tracking-widest border border-purple-200 flex items-center shadow-sm shrink-0">
                      Classes: {s.class_count}
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-3 self-start sm:self-center">
                  <Link
                    to="/exams"
                    className="inline-flex items-center gap-2 bg-primary hover:bg-primary/90 text-white font-semibold text-sm px-5 py-2.5 rounded-xl shadow-md transition-all hover:-translate-y-0.5"
                  >
                    <Plus className="h-4 w-4" /> Create Exam
                  </Link>
                  <Link
                    to="/students"
                    className="inline-flex items-center gap-2 border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 font-semibold text-sm px-5 py-2.5 rounded-xl shadow-sm transition-all"
                  >
                    <Plus className="h-4 w-4" /> Add Student
                  </Link>
                </div>
              </div>
            </div>

            {/* Stats Overview */}
            <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
              <Link to="/students" className="bg-white rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition-all duration-300 hover:-translate-y-1 p-5 group flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 gap-2">
                    <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Total Students</span>
                    <div className="p-2.5 bg-blue-50 group-hover:bg-blue-100 transition-colors text-blue-600 rounded-xl shrink-0">
                      <GraduationCap className="h-5 w-5" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold text-slate-900 tracking-tight">{s.student_count.toLocaleString()}</div>
                </div>
                <div className="text-xs font-medium text-slate-500 mt-4">Active enrollments</div>
              </Link>
              
              <Link to="/academic/classes" className="bg-white rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition-all duration-300 hover:-translate-y-1 p-5 group flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 gap-2">
                    <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Total Classes</span>
                    <div className="p-2.5 bg-purple-50 group-hover:bg-purple-100 transition-colors text-purple-600 rounded-xl shrink-0">
                      <BookOpen className="h-5 w-5" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold text-slate-900 tracking-tight">{s.class_count.toLocaleString()}</div>
                </div>
                <div className="text-xs font-medium text-slate-500 mt-4">Configured streams</div>
              </Link>

              <Link to="/academic/subjects" className="bg-white rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition-all duration-300 hover:-translate-y-1 p-5 group flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 gap-2">
                    <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Total Subjects</span>
                    <div className="p-2.5 bg-emerald-50 group-hover:bg-emerald-100 transition-colors text-emerald-600 rounded-xl shrink-0">
                      <BookMarked className="h-5 w-5" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold text-slate-900 tracking-tight">{s.subject_count.toLocaleString()}</div>
                </div>
                <div className="text-xs font-medium text-slate-500 mt-4">Academic courses</div>
              </Link>

              <Link to="/exams" className="bg-white rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition-all duration-300 hover:-translate-y-1 p-5 group flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 gap-2">
                    <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Total Exams</span>
                    <div className="p-2.5 bg-amber-50 group-hover:bg-amber-100 transition-colors text-amber-600 rounded-xl shrink-0">
                      <FileText className="h-5 w-5" />
                    </div>
                  </div>
                  <div className="text-3xl font-bold text-slate-900 tracking-tight">{s.exam_count.toLocaleString()}</div>
                </div>
                <div className="text-xs font-medium text-slate-500 mt-4">Draft & ready formats</div>
              </Link>
            </div>

            {/* Details Grid */}
            <div className="grid gap-6 grid-cols-1 lg:grid-cols-7 text-left">
              <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                <div className="px-5 py-4 border-b border-slate-200 bg-white">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-slate-100 rounded-lg text-slate-600">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Recent Activity</h3>
                      <p className="text-xs text-slate-500">Latest actions taken across your workspace.</p>
                    </div>
                  </div>
                </div>
                
                <div className="overflow-x-auto flex-1">
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 text-[10px] font-bold uppercase tracking-wider text-left">
                        <th className="px-5 py-3">Action</th>
                        <th className="px-5 py-3">User</th>
                        <th className="px-5 py-3 text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {s.recent_activity.map((act, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 transition-colors text-slate-700">
                          <td className="px-5 py-3.5 font-medium text-slate-900">{act.action}</td>
                          <td className="px-5 py-3.5 text-slate-500">{act.user}</td>
                          <td className="px-5 py-3.5 text-slate-400 text-right text-xs">{act.date}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                <div className="px-5 py-4 border-b border-slate-200 bg-white">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-slate-100 rounded-lg text-slate-600">
                      <Users className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Student Directory</h3>
                      <p className="text-xs text-slate-500">Newly enrolled school identities.</p>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto flex-1">
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 text-[10px] font-bold uppercase tracking-wider text-left">
                        <th className="px-5 py-3">Name</th>
                        <th className="px-5 py-3">Class</th>
                        <th className="px-5 py-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {s.recent_students.length > 0 ? (
                        s.recent_students.map((student, idx) => (
                          <tr key={idx} className="hover:bg-slate-50 transition-colors text-slate-700">
                            <td className="px-5 py-3.5 font-semibold text-slate-950">{student.name}</td>
                            <td className="px-5 py-3.5 text-slate-500">{student.class_name}</td>
                            <td className="px-5 py-3.5 text-right">
                              <span className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border-emerald-200">
                                {student.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={3} className="text-center py-8 text-slate-400 font-medium text-xs">
                            No students enrolled yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="p-4 bg-slate-50 border-t border-slate-100 text-center">
                  <Link 
                    to="/students" 
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:text-primary/80 transition-colors"
                  >
                    View all students <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </>
        ) : (
          // ── TEACHER / EXAMINER VIEW ────────────────────────────────────────────────
          <>
            {/* Hero Welcome Section */}
            <div className="relative overflow-hidden rounded-2xl bg-white border-2 border-primary shadow-sm text-slate-900 p-6 md:p-8">
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="text-left">
                  <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                    Welcome Back, {user?.full_name || "Teacher"}!
                  </h1>
                  <p className="text-slate-600 mt-2 text-base font-medium max-w-xl">
                    Here is your personal OMR grading overview and scan sync activity.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-4">
                    <div className="px-2.5 py-1 md:px-3 rounded-full bg-primary/10 text-primary text-[10px] md:text-xs font-bold uppercase tracking-widest border border-primary/20 flex items-center shadow-sm">
                      Role: Examiner / Teacher
                    </div>
                    <div className="px-2.5 py-1 md:px-3 rounded-full bg-emerald-50 text-emerald-700 text-[10px] md:text-xs font-bold uppercase tracking-widest border border-emerald-200 flex items-center shadow-sm">
                      Active Term: {s.active_term}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    to="/marking"
                    className="inline-flex items-center gap-2 bg-primary hover:opacity-90 text-white font-semibold text-sm px-5 py-2.5 rounded-xl shadow-md transition-all hover:-translate-y-0.5"
                  >
                    Go to OMR Marking &rarr;
                  </Link>
                </div>
              </div>
            </div>

            {/* Stats Overview */}
            <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Assigned Exams", value: totalAssignedExams, desc: "Available for grading" },
                { label: "Synced Scripts", value: totalSyncedScripts, desc: "Marked via Mobile App" },
                { label: "Awaiting Approval", value: pendingApprovals, desc: "Awaiting Admin review" },
                { label: "Approved / Published", value: completedExams, desc: "Results fully released" }
              ].map(w => (
                <div key={w.label} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 flex flex-col justify-between hover:shadow-md transition-all duration-300">
                  <div>
                    <div className="pb-3">
                      <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest">{w.label}</span>
                    </div>
                    <div className="text-3xl font-bold text-slate-900 tracking-tight">{w.value}</div>
                  </div>
                  <div className="text-xs font-medium text-slate-500 mt-4">{w.desc}</div>
                </div>
              ))}
            </div>

            {/* Details Grid */}
            <div className="grid gap-6 grid-cols-1 lg:grid-cols-7 text-left">
              {/* Teacher's Sync Activity */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                <div className="px-5 py-4 border-b border-slate-200 bg-white">
                  <h3 className="text-base font-bold text-slate-900">Your Sync Logs</h3>
                  <p className="text-xs text-slate-500">Grading batches synced from your device.</p>
                </div>
                <div className="overflow-x-auto flex-1">
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 text-[10px] font-bold uppercase tracking-wider text-left">
                        <th className="px-5 py-3">Exam</th>
                        <th className="px-5 py-3 text-center">Scripts</th>
                        <th className="px-5 py-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {teacherResults.length > 0 ? (
                        teacherResults.map((r, idx) => (
                          <tr key={idx} className="hover:bg-slate-50 transition-colors text-slate-700">
                            <td className="px-5 py-3.5 font-bold text-slate-900">{r.exam_title}</td>
                            <td className="px-5 py-3.5 text-center text-slate-600 font-bold">{r.student_count} scripts</td>
                            <td className="px-5 py-3.5 text-right">
                              <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border-blue-200">
                                {r.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={3} className="text-center py-12 text-slate-400 font-medium text-xs">
                            No synced marking logs found. Use OMR Marking to get started.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Companion App card */}
              <div 
                className="lg:col-span-3 text-white rounded-[2rem] p-6 shadow-xl relative overflow-hidden flex flex-col justify-between"
                style={{ backgroundColor: tenantInfo?.theme_primary || '#0f172a' }}
              >
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 rounded-full blur-2xl -mr-12 -mt-12" />
                <div className="space-y-4 relative z-10">
                  <h3 className="text-base font-black uppercase tracking-tight">OMR Companion App</h3>
                  <p className="text-xs text-slate-300 leading-relaxed font-semibold">
                    Download the mobile application to scan printed sheet bubbles. Point your device camera at sheet timing marks to instantly grade and synchronize results.
                  </p>
                </div>
                
                <div className="grid grid-cols-2 gap-4 items-center mt-6 relative z-10">
                  <div className="space-y-2">
                    <button className="w-full bg-white/10 hover:bg-white/15 border border-white/10 rounded-xl p-2.5 text-[9px] font-black uppercase text-center tracking-wider transition-all">
                      🤖 Android
                    </button>
                    <button className="w-full bg-white/10 hover:bg-white/15 border border-white/10 rounded-xl p-2.5 text-[9px] font-black uppercase text-center tracking-wider transition-all">
                      🍎 iOS App
                    </button>
                  </div>
                  <div className="bg-white p-2 rounded-2xl w-20 h-20 mx-auto flex items-center justify-center shrink-0 border border-white/10">
                    <QrCode className="h-full w-full text-slate-900" />
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
