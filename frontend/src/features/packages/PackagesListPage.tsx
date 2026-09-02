import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { apiGet } from "@/lib/api";
import { Loader2, Package, Search } from "lucide-react";

interface ExamPackage {
  id: string;
  exam_title: string;
  version: number;
  status: string;
  created_at: string;
}

export function PackagesListPage() {
  const [packages, setPackages] = useState<ExamPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchPackages = async () => {
    setLoading(true);
    try {
      const data = await apiGet<ExamPackage[]>("/packages");
      setPackages(data);
    } catch (err: any) {
      toast.error(err.message || "Failed to load exam packages.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPackages();
  }, []);

  const filtered = packages.filter(p => 
    p.exam_title.toLowerCase().includes(search.toLowerCase())
  );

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
    return `inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border shadow-sm ${config[status] || 'bg-slate-100 border-slate-200'}`;
  };

  return (
    <DashboardLayout>
      <div className="space-y-8 animate-in fade-in duration-500 pb-10">
        
        {/* Header Title */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Exam Packages</h2>
            <p className="text-slate-500 mt-1 font-medium italic">Manage secure offline distribution packages for the Marker scanner app.</p>
          </div>
        </div>

        {/* Toolbar Filter */}
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col sm:flex-row gap-4 items-center justify-between">
          <div className="relative flex-1 w-full group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-primary transition-colors" />
            <input
              type="text"
              placeholder="Search packages by exam blueprint title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-11 pr-4 h-12 w-full bg-slate-50 border-none rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-white transition-all text-slate-800"
            />
          </div>
        </div>

        {/* Roster Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-2">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Retrieving packages...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead className="bg-slate-50/50">
                  <tr className="border-b border-slate-100">
                    <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Exam Blueprint</th>
                    <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Version</th>
                    <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Generated On</th>
                    <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                    <th scope="col" className="relative px-6 py-4"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 bg-white">
                  {filtered.map((pkg) => (
                    <tr key={pkg.id} className="transition-colors hover:bg-slate-50/50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 bg-primary/10 text-primary rounded-xl flex items-center justify-center border border-primary/20 shrink-0">
                            <Package className="h-4 w-4" />
                          </div>
                          <span className="text-sm font-black text-slate-900">{pkg.exam_title}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-center">
                        <span className="text-xs font-mono bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-lg text-slate-700">v{pkg.version}</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-xs font-semibold text-slate-400">
                        {new Date(pkg.created_at).toLocaleDateString()} at {new Date(pkg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-center">
                        <span className={getStatusBadge(pkg.status)}>
                          {pkg.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-bold">
                        <Link 
                          to={`/packages/${pkg.id}`} 
                          className="h-10 px-4 bg-slate-100 hover:bg-primary hover:text-white rounded-xl text-xs flex items-center justify-center transition-all inline-flex w-fit"
                        >
                          View Details &rarr;
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filtered.length === 0 && (
                <div className="p-16 text-center">
                  <div className="h-16 w-16 bg-slate-50 border border-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4 text-2xl shadow-inner">
                    📦
                  </div>
                  <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">No packages found</h3>
                  <p className="mt-1 text-xs text-slate-400 font-semibold italic">Go to the Exams menu and click "Render Preview" to generate a package template.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
