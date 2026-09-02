import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { apiGet } from "@/lib/api";
import {
  Loader2,
  ArrowLeft,
  UserCheck,
  BookOpen,
  FileSpreadsheet
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface Examiner {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

export function ExaminerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [examiner, setExaminer] = useState<Examiner | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("assignments");

  useEffect(() => {
    const fetchDetail = async () => {
      try {
        // Fetch all examiners and find this one (since there is no get single user endpoint in backend)
        const data = await apiGet<Examiner[]>("/users", { role: "examiner" });
        const found = data.find(x => x.id === id);
        if (found) {
          setExaminer(found);
        } else {
          toast.error("Examiner not found in the registry.");
        }
      } catch (err: any) {
        toast.error(err.message || "Failed to load details.");
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [id]);

  if (loading) {
    return (
      <DashboardLayout>
        <div className="h-96 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  if (!examiner) {
    return (
      <DashboardLayout>
        <div className="p-12 text-center">
          <h2 className="text-xl font-bold text-slate-800">Examiner Not Found</h2>
          <Button onClick={() => navigate("/examiners")} className="mt-4">Back to Registry</Button>
        </div>
      </DashboardLayout>
    );
  }

  const nameInitials = examiner.full_name.substring(0, 2).toUpperCase();

  const tabs = [
    { id: "assignments", name: "Exam Assignments" },
    { id: "history", name: "Scan Upload History" }
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-5xl mx-auto pb-12">
        {/* Back Link */}
        <div className="flex items-center justify-between">
          <button 
            onClick={() => navigate("/examiners")} 
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-slate-700 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Registry
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Quick Info Sidebar */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-slate-900 text-white p-6 rounded-[2rem] relative overflow-hidden shadow-xl text-center flex flex-col items-center">
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 rounded-full blur-3xl -mr-16 -mt-16" />
              
              <div className="h-20 w-20 bg-primary/20 text-amber-500 rounded-3xl flex items-center justify-center text-2xl font-black mb-4 border-2 border-white/20 shadow-md">
                {nameInitials}
              </div>

              <h2 className="text-xl font-black tracking-tight">{examiner.full_name}</h2>
              
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/10 rounded-full text-[10px] font-bold uppercase tracking-widest mt-2.5 border border-white/5">
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                {examiner.role.toUpperCase()}
              </div>

              <div className="w-full mt-6 pt-5 border-t border-white/10 text-left space-y-3.5 text-slate-300">
                <div className="flex justify-between items-center">
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Email</span>
                  <span className="text-xs font-mono text-slate-200">{examiner.email}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Status</span>
                  <span className="text-xs font-semibold text-slate-200">{examiner.is_active ? "Active" : "Suspended"}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Details Content Tabs */}
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              <div className="border-b border-slate-100 bg-slate-50/50">
                <nav className="flex px-4 overflow-x-auto">
                  {tabs.map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`whitespace-nowrap py-4 px-5 text-xs font-black uppercase tracking-wider border-b-2 transition-all ${
                        activeTab === tab.id
                          ? "border-primary text-primary font-black"
                          : "border-transparent text-slate-400 hover:text-slate-600"
                      }`}
                    >
                      {tab.name}
                    </button>
                  ))}
                </nav>
              </div>

              <div className="p-8">
                {activeTab === "assignments" && (
                  <div className="h-64 flex flex-col items-center justify-center text-center">
                    <div className="h-16 w-16 bg-slate-50 border border-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4 text-2xl shadow-inner">
                      <BookOpen className="h-6 w-6 text-slate-400" />
                    </div>
                    <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">No exams assigned</h3>
                    <p className="mt-1 text-xs text-slate-400 font-semibold italic">Exams assigned to this examiner for marking will appear here.</p>
                  </div>
                )}

                {activeTab === "history" && (
                  <div className="h-64 flex flex-col items-center justify-center text-center">
                    <div className="h-16 w-16 bg-slate-50 border border-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4 text-2xl shadow-inner">
                      <FileSpreadsheet className="h-6 w-6 text-slate-400" />
                    </div>
                    <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">No scan history</h3>
                    <p className="mt-1 text-xs text-slate-400 font-semibold italic">OMR sheet batch scan packets uploaded by this staff will appear here.</p>
                  </div>
                )}
              </div>
            </div>
          </div>

        </div>

      </div>
    </DashboardLayout>
  );
}
