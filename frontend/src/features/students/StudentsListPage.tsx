import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { ImportWizardModal } from "@/features/students/components/ImportWizardModal";
import { apiGet, apiPost } from "@/lib/api";
import {
  Search,
  Filter,
  Plus,
  Upload,
  Trash2,
  Archive,
  Move,
  Eye,
  Loader2,
  X
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface Student {
  id: string;
  omr_id: string;
  full_name: string;
  admission_number: string | null;
  gender: string | null;
  class_id: string;
  class_name: string | null;
  arm: string | null;
  status: string;
  notes: string | null;
  created_at: string;
}

interface AcademicClass {
  id: string;
  name: string;
  arms: string[];
  status: string;
}

export function StudentsListPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter States
  const [search, setSearch] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("ALL");
  const [selectedArm, setSelectedArm] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState("active");

  // Selection & Modal States
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showImportModal, setShowImportModal] = useState(false);
  
  // Bulk Move States
  const [showBulkMoveModal, setShowBulkMoveModal] = useState(false);
  const [destinationClassId, setDestinationClassId] = useState("");
  const [bulkActionLoading, setBulkActionLoading] = useState(false);

  // Single Delete States
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Fetch classes on mount
  useEffect(() => {
    const fetchClasses = async () => {
      try {
        const data = await apiGet<AcademicClass[]>("/academic/classes");
        setClasses(data);
      } catch (err: any) {
        toast.error(err.message || "Failed to load classes.");
      }
    };
    fetchClasses();
  }, []);

  // Fetch students when filters change
  const fetchStudents = async () => {
    setLoading(true);
    try {
      const params: any = {
        status: selectedStatus
      };
      if (search.trim()) params.q = search;
      if (selectedClassId !== "ALL") params.class_id = selectedClassId;
      // Note: Backend filters by class_id and query q, but arm/stream filtering can be done client-side if needed, 
      // or we can add it or just support it. Let's do it client-side as well for robustness if needed, 
      // but let's fetch first.
      const data = await apiGet<Student[]>("/students", params);
      
      // Client-side arm filter if specified
      let filteredData = data;
      if (selectedArm !== "ALL") {
        filteredData = data.filter(s => s.arm === selectedArm);
      }

      setStudents(filteredData);
      setSelectedIds(new Set()); // Reset selections
    } catch (err: any) {
      toast.error(err.message || "Failed to fetch student registry.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchStudents();
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [search, selectedClassId, selectedArm, selectedStatus]);

  // Derived arms list for selected class
  const availableArms = selectedClassId !== "ALL" 
    ? classes.find(c => c.id === selectedClassId)?.arms || []
    : [];

  // Reset arm selection if class changes
  const handleClassChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedClassId(e.target.value);
    setSelectedArm("ALL");
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === students.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(students.map(s => s.id)));
    }
  };

  const toggleSelect = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  };

  // Archive Selected Students
  const handleBulkArchive = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Are you sure you want to archive ${selectedIds.size} selected students?`)) return;

    setBulkActionLoading(true);
    try {
      await apiPost("/students/bulk/archive", {
        student_ids: Array.from(selectedIds)
      });
      toast.success(`Successfully archived ${selectedIds.size} students.`);
      fetchStudents();
    } catch (err: any) {
      toast.error(err.message || "Failed to bulk archive.");
    } finally {
      setBulkActionLoading(false);
    }
  };

  // Move Selected Students
  const handleBulkMove = async () => {
    if (selectedIds.size === 0 || !destinationClassId) return;

    setBulkActionLoading(true);
    try {
      await apiPost("/students/bulk/move", {
        student_ids: Array.from(selectedIds),
        to_class_id: destinationClassId
      });
      toast.success(`Successfully transferred students.`);
      setShowBulkMoveModal(false);
      setDestinationClassId("");
      fetchStudents();
    } catch (err: any) {
      toast.error(err.message || "Failed to bulk transfer.");
    } finally {
      setBulkActionLoading(false);
    }
  };

  // Delete Single Student
  const handleDeleteStudent = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      // We perform a hard delete via DELETE route
      const res = await fetch(`/api/v1/students/${deleteTarget.id}`, {
        method: "DELETE",
        headers: {
          "Authorization": `Bearer ${localStorage.getItem("omr_access_token")}`
        }
      });
      if (res.ok) {
        toast.success(`Successfully removed student profile.`);
        setDeleteTarget(null);
        fetchStudents();
      } else {
        const errData = await res.json();
        throw new Error(errData.error?.message || "Failed to delete student.");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to delete student.");
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-8 animate-in fade-in duration-500 pb-10">
        
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Student Registry</h2>
            <p className="text-slate-500 mt-1 font-medium italic">Manage global enrollments, configure arm classes, and overview rosters.</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowImportModal(true)}
              className="h-11 px-5 border border-dashed border-slate-300 hover:border-primary hover:bg-primary/5 text-slate-700 bg-white rounded-xl text-sm font-bold transition-all flex items-center gap-2"
            >
              <Upload className="h-4 w-4 text-slate-400" /> Bulk Enroll (CSV)
            </button>
            <Link
              to="/students/new"
              className="h-11 px-6 bg-primary hover:opacity-90 text-white rounded-xl text-sm font-bold shadow-lg flex items-center gap-2 active:scale-95 transition-all"
            >
              <Plus className="h-4 w-4" /> Enroll Student
            </Link>
          </div>
        </div>

        {/* Filters Toolbar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row items-center gap-4">
          {/* Search Input */}
          <div className="relative flex-1 group w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-primary transition-colors" />
            <input
              type="text"
              placeholder="Search by name, OMR ID, or admission no..."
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

          {/* Selector Filters */}
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            {/* Class Dropdown */}
            <div className="relative flex items-center">
              <Filter className="absolute left-3.5 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
              <select
                value={selectedClassId}
                onChange={handleClassChange}
                className="pl-9 pr-8 h-12 bg-slate-50 border-none rounded-xl text-xs sm:text-sm font-bold text-slate-600 focus:outline-none focus:ring-2 focus:ring-primary/20 appearance-none cursor-pointer"
              >
                <option value="ALL">All Classes</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            {/* Arm Dropdown */}
            <div className="relative">
              <select
                value={selectedArm}
                onChange={(e) => setSelectedArm(e.target.value)}
                disabled={selectedClassId === "ALL" || availableArms.length === 0}
                className="px-5 pr-8 h-12 bg-slate-50 border-none rounded-xl text-xs sm:text-sm font-bold text-slate-600 focus:outline-none focus:ring-2 focus:ring-primary/20 appearance-none cursor-pointer disabled:opacity-40"
              >
                <option value="ALL">All Arms</option>
                {availableArms.map(a => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>

            {/* Status Dropdown */}
            <div className="relative">
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-5 pr-8 h-12 bg-slate-50 border-none rounded-xl text-xs sm:text-sm font-bold text-slate-600 focus:outline-none focus:ring-2 focus:ring-primary/20 appearance-none cursor-pointer"
              >
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>
        </div>

        {/* Bulk Action Controls */}
        {selectedIds.size > 0 && (
          <div className="flex items-center gap-3 bg-primary/5 border border-primary/10 rounded-2xl p-4 animate-in fade-in slide-in-from-top-2">
            <span className="text-xs sm:text-sm font-medium text-slate-600">{selectedIds.size} students selected</span>
            
            <button
              onClick={() => setShowBulkMoveModal(true)}
              className="h-9 px-4 bg-white border border-slate-200 text-slate-700 hover:border-primary hover:text-primary rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
            >
              <Move className="h-3.5 w-3.5" /> Transfer Class
            </button>

            {selectedStatus === "active" && (
              <button
                onClick={handleBulkArchive}
                disabled={bulkActionLoading}
                className="h-9 px-4 bg-white border border-slate-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                {bulkActionLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />} Bulk Archive
              </button>
            )}
          </div>
        )}

        {/* Students Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-2">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Retrieving roster data...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead className="bg-slate-50/50">
                  <tr className="border-b border-slate-100">
                    <th scope="col" className="w-12 px-6 py-4 text-left">
                      <input
                        type="checkbox"
                        checked={students.length > 0 && selectedIds.size === students.length}
                        onChange={toggleSelectAll}
                        className="rounded border-slate-300 text-primary focus:ring-primary/20 h-4 w-4 cursor-pointer"
                      />
                    </th>
                    <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">OMR ID</th>
                    <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Student Details</th>
                    <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Academic Placement</th>
                    <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                    <th scope="col" className="relative px-6 py-4"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 bg-white">
                  {students.map((student) => {
                    const isSelected = selectedIds.has(student.id);
                    const nameInitials = student.full_name.substring(0, 2).toUpperCase();

                    return (
                      <tr key={student.id} className={`transition-colors hover:bg-slate-50/50 ${isSelected ? "bg-primary/5" : ""}`}>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(student.id)}
                            className="rounded border-slate-300 text-primary focus:ring-primary/20 h-4 w-4 cursor-pointer"
                          />
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="text-xs font-mono font-black text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200/45 tracking-wider">
                            {student.omr_id}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 bg-primary/10 text-primary rounded-full flex items-center justify-center font-bold text-xs uppercase border border-primary/20 shrink-0">
                              {nameInitials}
                            </div>
                            <div className="flex flex-col">
                              <span className="text-sm font-black text-slate-900 leading-none mb-1">{student.full_name}</span>
                              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Adm No: {student.admission_number || "—"}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <div className="inline-flex flex-col items-center">
                            <span className="text-xs font-black text-slate-800">{student.class_name || "—"}</span>
                            {student.arm && (
                              <span className="text-[9px] text-primary font-bold uppercase tracking-widest mt-0.5">Arm: {student.arm}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest border shadow-sm ${
                            student.status === "active"
                              ? "bg-emerald-50 text-emerald-600 border-emerald-100"
                              : "bg-slate-50 text-slate-400 border-slate-100"
                          }`}>
                            {student.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              to={`/students/${student.id}`}
                              className="h-8 w-8 p-0 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-lg flex items-center justify-center transition-all"
                              title="View Student Profile"
                            >
                              <Eye className="h-4 w-4" />
                            </Link>
                            <button
                              onClick={() => setDeleteTarget(student)}
                              className="h-8 w-8 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg flex items-center justify-center transition-all"
                              title="Delete profile"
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

              {students.length === 0 && (
                <div className="p-16 text-center">
                  <div className="h-16 w-16 bg-slate-50 border border-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4 text-2xl shadow-inner">
                    👨‍🎓
                  </div>
                  <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">No students found</h3>
                  <p className="mt-1 text-xs text-slate-400 font-semibold italic">There are no students loaded for this filter.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bulk Move Modal Dialog */}
      <Dialog open={showBulkMoveModal} onOpenChange={setShowBulkMoveModal}>
        <DialogContent className="rounded-2xl border-2 border-slate-100 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-slate-900">Transfer Students</DialogTitle>
            <DialogDescription className="text-slate-500 font-medium pt-2">
              Select the destination class to transfer the {selectedIds.size} selected students. All individual stream arm details will be cleared and reset.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-2">
            <Label className="text-xs font-black uppercase tracking-widest text-slate-400">Destination Class</Label>
            <select
              value={destinationClassId}
              onChange={(e) => setDestinationClassId(e.target.value)}
              className="w-full h-12 px-4 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm font-bold"
            >
              <option value="">Select Destination...</option>
              {classes.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <DialogFooter className="pt-4 flex gap-3">
            <DialogClose asChild>
              <Button variant="outline" className="flex-1 rounded-xl font-bold h-11">
                Cancel
              </Button>
            </DialogClose>
            <Button
              onClick={handleBulkMove}
              disabled={bulkActionLoading || !destinationClassId}
              className="flex-1 bg-primary hover:opacity-90 text-white font-bold rounded-xl h-11"
            >
              {bulkActionLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Confirm Transfer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Single Delete Confirm Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="rounded-2xl border-2 border-slate-100 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-slate-900">Confirm Expulsion</DialogTitle>
            <DialogDescription className="text-slate-500 font-medium pt-2">
              This will permanently delete student <span className="font-black text-slate-900 underline">{deleteTarget?.full_name}</span>. <span className="text-rose-600 font-bold">This action cannot be undone.</span>
            </DialogDescription>
          </DialogHeader>
          
          <DialogFooter className="pt-4 flex gap-3">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} className="flex-1 rounded-xl font-bold h-11">
              Cancel
            </Button>
            <Button
              onClick={handleDeleteStudent}
              disabled={deleteLoading}
              className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl h-11 shadow-md shadow-rose-200"
            >
              {deleteLoading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Confirm Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CSV Import Modal */}
      <ImportWizardModal
        isOpen={showImportModal}
        onClose={() => {
          setShowImportModal(false);
          fetchStudents();
        }}
      />
    </DashboardLayout>
  );
}
