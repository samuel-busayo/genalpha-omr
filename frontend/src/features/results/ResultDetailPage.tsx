import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { apiGet, apiPost } from "@/lib/api";
import {
  Loader2,
  ArrowLeft,
  CheckCircle,
  XCircle,
  Send,
  Tablet,
  UserCheck,
  Calendar
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface ResultItem {
  id: string;
  student_id: string;
  student_name: string;
  omr_id: string;
  question_number: number;
  original_value: string | null;
  corrected_value: string | null;
  confidence: number;
  bubble_state: string | null;
}

interface ResultPackageDetail {
  id: string;
  exam_title: string;
  marker_name: string;
  device_id: string;
  status: string;
  revision: number;
  created_at: string;
  items: ResultItem[];
}

export function ResultDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<ResultPackageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchDetail = async () => {
    try {
      const data = await apiGet<ResultPackageDetail>(`/results/${id}`);
      setDetail(data);
    } catch (err: any) {
      toast.error(err.message || "Failed to load result package detail.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [id]);

  const handleAction = async (action: 'approve' | 'reject' | 'publish') => {
    setActionLoading(true);
    try {
      await apiPost(`/results/${id}/${action}`);
      toast.success(`Package successfully ${action}d.`);
      fetchDetail();
    } catch (err: any) {
      toast.error(err.message || `Failed to perform ${action} action.`);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="h-96 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </DashboardLayout>
    );
  }

  if (!detail) {
    return (
      <DashboardLayout>
        <div className="p-12 text-center text-slate-800">
          <h2 className="text-xl font-bold">Result Package Not Found</h2>
          <Button onClick={() => navigate("/results")} className="mt-4">Back to Results</Button>
        </div>
      </DashboardLayout>
    );
  }

  // Group items by student for overview stats
  const studentsMap: Record<string, { name: string; omr: string; correctCount: number; totalCount: number }> = {};
  detail.items.forEach(item => {
    if (!studentsMap[item.student_id]) {
      studentsMap[item.student_id] = {
        name: item.student_name,
        omr: item.omr_id,
        correctCount: 0,
        totalCount: 0
      };
    }
    studentsMap[item.student_id].totalCount++;
    // Simple mock logic: if original matches corrected or confidence is high, consider it complete
    if (item.confidence > 0.8) {
      studentsMap[item.student_id].correctCount++;
    }
  });

  const studentsList = Object.values(studentsMap);

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-6xl mx-auto pb-12 text-slate-800">
        
        {/* Breadcrumb & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <button 
            onClick={() => navigate("/results")} 
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-slate-700 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Results
          </button>
          
          <div className="flex gap-2.5">
            {['uploaded', 'verified', 'validated', 'awaiting_approval'].includes(detail.status) && (
              <>
                <Button
                  onClick={() => handleAction('reject')}
                  disabled={actionLoading}
                  variant="outline"
                  className="h-11 rounded-xl font-bold border-rose-200 text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                >
                  <XCircle className="h-4 w-4" /> Reject Package
                </Button>
                <Button
                  onClick={() => handleAction('approve')}
                  disabled={actionLoading}
                  className="h-11 px-6 bg-primary hover:opacity-90 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-md shadow-primary/10"
                >
                  {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />} Approve Results
                </Button>
              </>
            )}

            {detail.status === 'approved' && (
              <Button
                onClick={() => handleAction('publish')}
                disabled={actionLoading}
                className="h-11 px-8 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-md shadow-emerald-50"
              >
                {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Publish to Registry
              </Button>
            )}
          </div>
        </div>

        {/* Info Banner */}
        <div className="bg-slate-900 text-white rounded-[2rem] p-8 relative overflow-hidden shadow-xl">
          <div className="absolute top-0 right-0 w-44 h-44 bg-primary/20 rounded-full blur-3xl -mr-16 -mt-16" />
          
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div>
              <div className="flex items-center gap-3.5 mb-3 flex-wrap">
                <h1 className="text-3xl font-black tracking-tight">{detail.exam_title}</h1>
                <span className="inline-flex items-center px-3 py-1 bg-white/10 text-white border border-white/15 rounded-full text-xs font-black uppercase tracking-wider shadow-sm">
                  {detail.status}
                </span>
              </div>
              
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-bold text-slate-300 uppercase tracking-wider">
                <span className="flex items-center gap-1.5"><UserCheck className="h-4 w-4 text-slate-400" /> Marker: {detail.marker_name}</span>
                <span className="flex items-center gap-1.5"><Tablet className="h-4 w-4 text-slate-400" /> Device: {detail.device_id}</span>
                <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4 text-slate-400" /> Date: {new Date(detail.created_at).toLocaleDateString()}</span>
              </div>
            </div>
            
            <div className="bg-white/10 border border-white/5 rounded-2xl p-4 text-right shrink-0">
              <span className="text-[9px] text-slate-400 block font-black uppercase tracking-widest">Total Students</span>
              <span className="text-2xl font-black text-amber-500">{studentsList.length} Graded</span>
              <span className="text-[10px] text-slate-300 block font-medium mt-0.5">Revision {detail.revision}</span>
            </div>
          </div>
        </div>

        {/* Scanned Roster items */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden p-8 space-y-6">
          <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">Scanned Student Sheets</h3>
          
          <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50/50">
                <tr>
                  <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Student Name</th>
                  <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">OMR ID</th>
                  <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Scanned Answers Count</th>
                  <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Confidence Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 bg-white">
                {studentsList.map((st, idx) => {
                  const confPercent = Math.round((st.correctCount / st.totalCount) * 100);
                  return (
                    <tr key={idx} className="transition-colors hover:bg-slate-50/50">
                      <td className="px-6 py-4 font-black text-slate-900">{st.name}</td>
                      <td className="px-6 py-4 font-mono text-xs text-slate-600 font-bold">{st.omr}</td>
                      <td className="px-6 py-4 text-center text-sm font-semibold text-slate-700">{st.totalCount} items</td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-center gap-3">
                          <div className="w-24 bg-slate-100 h-2 rounded-full overflow-hidden shrink-0">
                            <div 
                              className={`h-full transition-all ${
                                confPercent > 80 ? 'bg-emerald-500' : confPercent > 50 ? 'bg-amber-500' : 'bg-rose-500'
                              }`} 
                              style={{ width: `${confPercent}%` }} 
                            />
                          </div>
                          <span className="text-xs font-mono font-bold text-slate-600">{confPercent}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </DashboardLayout>
  );
}
