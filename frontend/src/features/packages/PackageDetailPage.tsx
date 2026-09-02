import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { apiGet, apiPost } from "@/lib/api";
import {
  Loader2,
  ArrowLeft,
  Download,
  AlertOctagon,
  Calendar,
  Lock,
  Users
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface ExamPackageDetail {
  id: string;
  exam_title: string;
  version: number;
  status: string;
  hash: string;
  signature: string;
  created_at: string;
  student_count: number;
  file_url: string;
}

export function PackageDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [pkg, setPkg] = useState<ExamPackageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");

  const fetchPackageDetail = async () => {
    try {
      const data = await apiGet<ExamPackageDetail>(`/packages/${id}`);
      setPkg(data);
    } catch (err: any) {
      toast.error(err.message || "Failed to load package details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPackageDetail();
  }, [id]);

  const handleDownload = async () => {
    if (!pkg) return;
    setActionLoading(true);
    try {
      await apiGet(`/packages/${id}/download`);
      
      // Simulate file download by creating a dummy zip file download on the client
      const blob = new Blob(["mock-omr-encrypted-package-payload"], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${pkg.exam_title.toLowerCase().replace(/\s+/g, "_")}_v${pkg.version}.zip`;
      a.click();
      
      toast.success("Package bundle downloaded successfully!");
      fetchPackageDetail();
    } catch (err: any) {
      toast.error(err.message || "Failed to download package bundle.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRevoke = async () => {
    if (!pkg) return;
    setActionLoading(true);
    try {
      await apiPost(`/packages/${id}/revoke`);
      toast.success("Exam package successfully revoked!");
      fetchPackageDetail();
    } catch (err: any) {
      toast.error(err.message || "Failed to revoke package.");
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const config: Record<string, string> = {
      generated: "bg-blue-100 text-blue-800 border-blue-200",
      downloaded: "bg-purple-100 text-purple-800 border-purple-200",
      opened: "bg-yellow-100 text-yellow-800 border-yellow-200",
      uploaded: "bg-teal-100 text-teal-800 border-teal-200",
      approved: "bg-green-100 text-green-800 border-green-200",
      archived: "bg-slate-100 text-slate-800 border-slate-200",
      revoked: "bg-red-100 text-red-800 border-red-200",
    };
    return `inline-flex items-center px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border shadow-sm ${config[status] || 'bg-slate-100'}`;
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

  if (!pkg) {
    return (
      <DashboardLayout>
        <div className="p-12 text-center text-slate-800">
          <h2 className="text-xl font-bold">Package Bundle Not Found</h2>
          <Button onClick={() => navigate("/packages")} className="mt-4">Back to Packages</Button>
        </div>
      </DashboardLayout>
    );
  }

  const tabs = [
    { id: "overview", name: "Package Details" },
    { id: "cryptography", name: "Security & Encryption" },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-6xl mx-auto pb-12 text-slate-800">
        
        {/* Breadcrumb & Header Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <button 
            onClick={() => navigate("/packages")} 
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-slate-700 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Packages
          </button>
          
          <div className="flex gap-2.5">
            {pkg.status !== 'revoked' && (
              <>
                <Button
                  onClick={handleRevoke}
                  disabled={actionLoading}
                  variant="outline"
                  className="h-11 rounded-xl font-bold border-rose-250 text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                >
                  <AlertOctagon className="h-4 w-4" /> Revoke Bundle
                </Button>
                <Button
                  onClick={handleDownload}
                  disabled={actionLoading}
                  className="h-11 px-6 bg-primary hover:opacity-90 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-md shadow-primary/10"
                >
                  {actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download ZIP
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Info Banner */}
        <div className="bg-slate-900 text-white rounded-[2rem] p-8 relative overflow-hidden shadow-xl">
          <div className="absolute top-0 right-0 w-44 h-44 bg-primary/20 rounded-full blur-3xl -mr-16 -mt-16" />
          
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div>
              <div className="flex items-center gap-3.5 mb-3 flex-wrap">
                <h1 className="text-3xl font-black tracking-tight">{pkg.exam_title}</h1>
                <span className={getStatusBadge(pkg.status)}>{pkg.status}</span>
              </div>
              
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-bold text-slate-300 uppercase tracking-wider">
                <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4 text-slate-400" /> Generated: {new Date(pkg.created_at).toLocaleDateString()}</span>
                <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-slate-400" /> Enrolled Students: {pkg.student_count}</span>
              </div>
            </div>
            
            <div className="bg-white/10 border border-white/5 rounded-2xl p-4 text-right shrink-0">
              <span className="text-[9px] text-slate-400 block font-black uppercase tracking-widest">Layout Bundle</span>
              <span className="text-2xl font-black text-amber-500">Version {pkg.version}</span>
              <span className="text-[10px] text-slate-300 block font-medium mt-0.5">Zip payload format</span>
            </div>
          </div>
        </div>

        {/* Tabs & Content */}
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
            {activeTab === "overview" && (
              <div className="animate-in fade-in space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-150 shadow-inner">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Target Package UUID</span>
                    <span className="text-sm font-mono font-bold text-slate-800 break-all">{pkg.id}</span>
                  </div>
                  <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-150 shadow-inner">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Package Storage URL</span>
                    <span className="text-sm font-mono font-bold text-slate-600 break-all">{pkg.file_url || "Built local manifest"}</span>
                  </div>
                </div>

                <div className="bg-blue-50/40 border border-blue-100 p-5 rounded-2xl text-slate-700 space-y-3">
                  <h4 className="text-xs font-black uppercase text-blue-800 tracking-wider flex items-center gap-1.5"><Lock className="h-4 w-4" /> Offline Marker Synchronizer</h4>
                  <p className="text-xs font-semibold leading-relaxed">
                    This file bundle can be imported directly into the mobile OMR scanner app. It embeds the students registration list, exam layouts, arm identifiers, and registration geometries. 
                  </p>
                  <p className="text-xs font-semibold leading-relaxed">
                    Once downloaded, scanning operations can run completely offline, syncing results back once internet is restored.
                  </p>
                </div>
              </div>
            )}

            {activeTab === "cryptography" && (
              <div className="animate-in fade-in space-y-6">
                <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-150 shadow-inner">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">SHA-256 Bundle Signature Hash</span>
                  <pre className="text-xs font-mono font-bold text-emerald-600 break-all leading-normal mt-1">{pkg.hash || "0x000000000000000000000000"}</pre>
                </div>

                <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-150 shadow-inner">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Ed25519 Cryptographic Certificate</span>
                  <pre className="text-xs font-mono font-bold text-blue-600 break-all leading-normal mt-1">{pkg.signature || "No signature assigned"}</pre>
                </div>
              </div>
            )}
          </div>
        </div>

      </div>
    </DashboardLayout>
  );
}
