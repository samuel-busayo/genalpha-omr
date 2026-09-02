import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { apiGet, apiPost } from "@/lib/api";
import {
  Loader2,
  FileSpreadsheet,
  Download,
  CheckCheck
} from "lucide-react";
import { Button } from "@/components/ui/button";

const STATUS_PIPELINE = [
  'uploaded',
  'verified',
  'validated',
  'awaiting_approval',
  'approved',
  'published',
  'archived',
  'rejected'
] as const;
type ResultStatus = typeof STATUS_PIPELINE[number];

interface ResultPackage {
  id: string;
  exam_title: string;
  student_count: number;
  marker_name: string;
  status: ResultStatus;
  revision: number;
  created_at: string;
}

const STATUS_CONFIG: Record<ResultStatus, { label: string; color: string; bg: string }> = {
  uploaded:          { label: "Uploaded",          color: "#94A3B8", bg: "#1E293B" },
  verified:          { label: "Verified",           color: "#60A5FA", bg: "#172554" },
  validated:         { label: "Validated",          color: "#818CF8", bg: "#1E1B4B" },
  awaiting_approval: { label: "Awaiting Approval",  color: "#FBBF24", bg: "#292524" },
  approved:          { label: "Approved",           color: "#34D399", bg: "#022C22" },
  published:         { label: "Published",          color: "#A78BFA", bg: "#1E1B4B" },
  archived:          { label: "Archived",           color: "#64748B", bg: "#1E293B" },
  rejected:          { label: "Rejected",           color: "#F87171", bg: "#2D0000" },
};

export function ResultsListPage() {
  const [results, setResults] = useState<ResultPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [filterStatus, setFilterStatus] = useState<ResultStatus | 'all'>('all');
  const [bulkLoading, setBulkLoading] = useState(false);

  const fetchResults = async () => {
    setLoading(true);
    try {
      const data = await apiGet<ResultPackage[]>("/results");
      setResults(data);
    } catch (err: any) {
      toast.error(err.message || "Failed to load results registry.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResults();
  }, []);

  const filtered = filterStatus === 'all' ? results : results.filter(r => r.status === filterStatus);

  const toggleSelect = (id: string) => setSelected(prev =>
    prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
  );

  const handleBulkApprove = async () => {
    setBulkLoading(true);
    let successCount = 0;
    try {
      for (const id of selected) {
        const item = results.find(r => r.id === id);
        if (item && ['uploaded', 'verified', 'validated', 'awaiting_approval'].includes(item.status)) {
          await apiPost(`/results/${id}/approve`);
          successCount++;
        }
      }
      toast.success(`Successfully approved ${successCount} result package(s).`);
      setSelected([]);
      fetchResults();
    } catch (err: any) {
      toast.error(err.message || "Failed to complete bulk approval.");
    } finally {
      setBulkLoading(false);
    }
  };

  const handleExportCSV = () => {
    if (results.length === 0) return;
    const headers = "Exam,Marker,Scripts,Revision,Status,ReceivedDate\n";
    const rows = results.map(r => 
      `"${r.exam_title}","${r.marker_name}",${r.student_count},v${r.revision},"${r.status}","${r.created_at}"`
    ).join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "results_export.csv";
    link.click();
    toast.success("CSV export complete.");
  };

  const handleExportJSON = () => {
    if (results.length === 0) return;
    const blob = new Blob([JSON.stringify(results, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "results_export.json";
    link.click();
    toast.success("JSON export complete.");
  };

  const stats = {
    total: results.length,
    pending: results.filter(r => ['uploaded', 'verified', 'validated', 'awaiting_approval'].includes(r.status)).length,
    published: results.filter(r => r.status === 'published').length,
    rejected: results.filter(r => r.status === 'rejected').length,
  };

  return (
    <DashboardLayout>
      <div className="space-y-8 animate-in fade-in duration-500 pb-10">
        
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Results Hub</h2>
            <p className="text-slate-500 mt-1 font-medium italic">Monitor scan packages upload logs, review student responses, and publish graded reports.</p>
          </div>
          <div className="flex gap-2.5">
            <Button
              variant="outline"
              onClick={handleExportCSV}
              className="h-11 rounded-xl font-bold border-slate-200 bg-white flex items-center gap-1.5 shadow-sm"
            >
              <Download className="h-4 w-4 text-slate-500" /> Export CSV
            </Button>
            <Button
              variant="outline"
              onClick={handleExportJSON}
              className="h-11 rounded-xl font-bold border-slate-200 bg-white flex items-center gap-1.5 shadow-sm"
            >
              <Download className="h-4 w-4 text-slate-500" /> Export JSON
            </Button>
          </div>
        </div>

        {/* Analytics stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            { label: "Total Received", value: stats.total, desc: "Scan packages received" },
            { label: "Pending Review", value: stats.pending, desc: "Awaiting approval/publish" },
            { label: "Published", value: stats.published, desc: "Synced to student portal" },
            { label: "Rejected", value: stats.rejected, desc: "Invalid/re-scanned packages" },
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

        {/* Filter Toolbar */}
        <div className="flex flex-wrap gap-2.5 bg-white p-3 rounded-2xl border border-slate-100 shadow-sm">
          {(['all', ...STATUS_PIPELINE] as const).map(s => {
            const label = s === 'all' ? 'All' : STATUS_CONFIG[s].label;
            return (
              <button
                key={s}
                onClick={() => setFilterStatus(s)}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                  filterStatus === s
                    ? 'bg-primary text-white border-primary shadow-md shadow-primary/10'
                    : 'bg-white text-slate-400 border-transparent hover:text-slate-600 hover:border-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Bulk Action Panel */}
        {selected.length > 0 && (
          <div className="flex items-center justify-between bg-blue-50/80 border border-blue-100 rounded-2xl px-6 py-4 animate-in slide-in-from-top-4 duration-300">
            <span className="text-xs text-blue-700 font-black uppercase tracking-widest">{selected.length} Selected Packages</span>
            <div className="flex gap-2">
              <Button 
                onClick={handleBulkApprove} 
                disabled={bulkLoading}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold h-10 px-5 rounded-xl shadow-md flex items-center gap-1"
              >
                {bulkLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />} Bulk Approve
              </Button>
              <Button 
                variant="ghost"
                onClick={() => setSelected([])} 
                className="text-xs text-slate-400 font-bold hover:text-slate-600 h-10"
              >
                Clear Selection
              </Button>
            </div>
          </div>
        )}

        {/* Results roster Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-2">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Loading results registry...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead className="bg-slate-50/50">
                  <tr className="border-b border-slate-100">
                    <th scope="col" className="px-6 py-4 text-left">
                      <input 
                        type="checkbox" 
                        className="rounded border-slate-200 text-primary focus:ring-primary/20 h-4 w-4" 
                        onChange={e => setSelected(e.target.checked ? filtered.map(r => r.id) : [])} 
                      />
                    </th>
                    <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Exam Subject</th>
                    <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Marking Staff</th>
                    <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Processed Scripts</th>
                    <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Revision</th>
                    <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                    <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Received</th>
                    <th scope="col" className="relative px-6 py-4"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 bg-white">
                  {filtered.map(r => {
                    const sc = STATUS_CONFIG[r.status] || STATUS_CONFIG.uploaded;
                    return (
                      <tr key={r.id} className={`transition-colors hover:bg-slate-50/50 ${selected.includes(r.id) ? 'bg-blue-50/20' : ''}`}>
                        <td className="px-6 py-4">
                          <input 
                            type="checkbox" 
                            checked={selected.includes(r.id)} 
                            onChange={() => toggleSelect(r.id)} 
                            className="rounded border-slate-200 text-primary focus:ring-primary/20 h-4 w-4" 
                          />
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 bg-primary/10 text-primary rounded-xl flex items-center justify-center border border-primary/20 shrink-0">
                              <FileSpreadsheet className="h-4 w-4" />
                            </div>
                            <span className="text-sm font-black text-slate-900">{r.exam_title}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-600">{r.marker_name}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-center text-sm font-black text-slate-800">{r.student_count} scripts</td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <span className="text-xs font-mono bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-lg">v{r.revision}</span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <span 
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest border shadow-sm"
                            style={{ color: sc.color, borderColor: sc.color + '44', backgroundColor: sc.bg }}
                          >
                            {sc.label}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-xs font-semibold text-slate-400">{new Date(r.created_at).toLocaleDateString()}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-bold">
                          <Link 
                            to={`/results/${r.id}`} 
                            className="h-10 px-4 bg-slate-100 hover:bg-primary hover:text-white rounded-xl text-xs flex items-center justify-center transition-all inline-flex w-fit"
                          >
                            Verify &rarr;
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filtered.length === 0 && (
                <div className="p-16 text-center">
                  <div className="h-16 w-16 bg-slate-50 border border-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4 text-2xl shadow-inner">
                    📋
                  </div>
                  <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">No scan result packages</h3>
                  <p className="mt-1 text-xs text-slate-400 font-semibold italic">Result packages uploaded by the Marker mobile app will appear here.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
