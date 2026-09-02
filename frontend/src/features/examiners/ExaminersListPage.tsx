import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { apiGet } from "@/lib/api";
import {
  Search,
  Plus,
  Trash2,
  Eye,
  Loader2,
  X,
  ShieldAlert
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface Examiner {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

export function ExaminersListPage() {
  const [examiners, setExaminers] = useState<Examiner[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Delete Dialog states
  const [deleteTarget, setDeleteTarget] = useState<Examiner | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const fetchExaminers = async () => {
    setLoading(true);
    try {
      // Fetch users with role examiner
      const data = await apiGet<Examiner[]>("/users", { role: "examiner" });
      setExaminers(data);
    } catch (err: any) {
      toast.error(err.message || "Failed to load examiners roster.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExaminers();
  }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      const res = await fetch(`/api/v1/users/${deleteTarget.id}`, {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${localStorage.getItem("omr_access_token")}`
        }
      });
      if (res.ok) {
        toast.success(`Examiner account removed successfully.`);
        setDeleteTarget(null);
        fetchExaminers();
      } else {
        const errData = await res.json();
        throw new Error(errData.error?.message || "Failed to delete account.");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to delete examiner.");
    } finally {
      setDeleteLoading(false);
    }
  };

  // Search filter
  const filtered = examiners.filter(ex => 
    ex.full_name.toLowerCase().includes(search.toLowerCase()) ||
    ex.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <DashboardLayout>
      <div className="space-y-8 animate-in fade-in duration-500 pb-10">
        
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Examiner Registry</h2>
            <p className="text-slate-500 mt-1 font-medium italic">Manage credentials and monitor assignments for OMR marking staff.</p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/examiners/new"
              className="h-11 px-6 bg-primary hover:opacity-90 text-white rounded-xl text-sm font-bold shadow-lg flex items-center gap-2 active:scale-95 transition-all"
            >
              <Plus className="h-4 w-4" /> Add Examiner
            </Link>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
          <div className="relative flex-1 group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-primary transition-colors" />
            <input
              type="text"
              placeholder="Search by examiner name or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-11 pr-4 h-12 w-full bg-slate-50 border-none rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-white transition-all text-slate-800"
            />
            {search && (
              <button 
                onClick={() => setSearch("")} 
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="text-xs font-bold text-slate-400 uppercase tracking-widest px-2">
            {filtered.length} Staff Shown
          </div>
        </div>

        {/* Roster Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-2">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Retrieving staff roster...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead className="bg-slate-50/50">
                  <tr className="border-b border-slate-100">
                    <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Staff Name</th>
                    <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Email Address</th>
                    <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">System Role</th>
                    <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                    <th scope="col" className="relative px-6 py-4"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 bg-white">
                  {filtered.map((ex) => {
                    const nameInitials = ex.full_name.substring(0, 2).toUpperCase();

                    return (
                      <tr key={ex.id} className="transition-colors hover:bg-slate-50/50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 bg-primary/10 text-primary rounded-full flex items-center justify-center font-bold text-xs uppercase border border-primary/20 shrink-0">
                              {nameInitials}
                            </div>
                            <span className="text-sm font-black text-slate-900 leading-none">{ex.full_name}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap font-mono text-xs text-slate-600">
                          {ex.email}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <span className="inline-flex items-center rounded-full bg-blue-50 border border-blue-100 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-blue-700 shadow-sm">
                            {ex.role}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest border shadow-sm ${
                            ex.is_active
                              ? "bg-emerald-50 text-emerald-600 border-emerald-100"
                              : "bg-slate-50 text-slate-400 border-slate-100"
                          }`}>
                            {ex.is_active ? "Active" : "Suspended"}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              to={`/examiners/${ex.id}`}
                              className="h-8 w-8 p-0 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-lg flex items-center justify-center transition-all"
                              title="View Examiner Assignments"
                            >
                              <Eye className="h-4 w-4" />
                            </Link>
                            <button
                              onClick={() => setDeleteTarget(ex)}
                              className="h-8 w-8 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg flex items-center justify-center transition-all"
                              title="Delete account"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {filtered.length === 0 && (
                <div className="p-16 text-center">
                  <div className="h-16 w-16 bg-slate-50 border border-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4 text-2xl shadow-inner">
                    🧑‍🏫
                  </div>
                  <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">No examiners found</h3>
                  <p className="mt-1 text-xs text-slate-400 font-semibold italic">Add examiners to assign scan marking responsibilities.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="rounded-2xl border-2 border-slate-100 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-rose-500" /> Remove Account?
            </DialogTitle>
            <DialogDescription className="text-slate-500 font-medium pt-2">
              Are you sure you want to remove <span className="font-black text-slate-900 underline">{deleteTarget?.full_name}</span>? This will permanently delete their account credentials. They will no longer be able to log in to the Marker mobile app.
            </DialogDescription>
          </DialogHeader>
          
          <DialogFooter className="pt-4 flex gap-3">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} className="flex-1 rounded-xl font-bold h-11">
              Cancel
            </Button>
            <Button
              onClick={handleDelete}
              disabled={deleteLoading}
              className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl h-11 shadow-md shadow-rose-200"
            >
              {deleteLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Yes, Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
