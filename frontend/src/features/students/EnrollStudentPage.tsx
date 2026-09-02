import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPost } from "@/lib/api";
import { 
  CheckCircle2, 
  Loader2, 
  UserPlus, 
  GraduationCap, 
  Users, 
  ListFilter
} from "lucide-react";

interface AcademicClass {
  id: string;
  name: string;
  arms: string[];
}

import { apiClient } from "@/lib/api";

export function EnrollStudentPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [successData, setSuccessData] = useState<{ 
    id: string; 
    omr_id: string; 
    full_name: string; 
    active_exams?: { exam_id: string; title: string }[] 
  } | null>(null);

  const downloadStudentOmr = async (examId: string, studentId: string, studentName: string) => {
    try {
      const response = await apiClient.post(
        `/omr/exams/${examId}/students/${studentId}/render`,
        {},
        { responseType: "blob" }
      );
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `OMR_${studentName.replace(/\s+/g, "_")}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success("OMR sheet downloaded!");
    } catch (err: any) {
      toast.error("Failed to download OMR sheet.");
    }
  };

  // Form states
  const [fullName, setFullName] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedArm, setSelectedArm] = useState("NONE");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [gender, setGender] = useState("");
  const [notes, setNotes] = useState("");

  // Fetch classes on mount
  useEffect(() => {
    const fetchClasses = async () => {
      try {
        const data = await apiGet<AcademicClass[]>("/academic/classes");
        setClasses(data);
        if (data.length > 0) {
          setSelectedClassId(data[0].id);
        }
      } catch (err: any) {
        toast.error(err.message || "Failed to load academic classes.");
      }
    };
    fetchClasses();
  }, []);

  // Filter arms based on selected class
  const selectedClass = classes.find(c => c.id === selectedClassId);
  const filteredArms = selectedClass?.arms || [];

  const handleClassChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedClassId(e.target.value);
    setSelectedArm("NONE");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error("Full name is required.");
      return;
    }
    if (!selectedClassId) {
      toast.error("Class placement is required.");
      return;
    }

    setLoading(true);
    try {
      const payload = {
        full_name: fullName.trim(),
        class_id: selectedClassId,
        arm: selectedArm !== "NONE" ? selectedArm : null,
        admission_number: admissionNumber.trim() || null,
        gender: gender || null,
        notes: notes.trim() || null
      };

      const res = await apiPost<any>("/students", payload);
      setSuccessData(res);
      toast.success("Student successfully enrolled!");
    } catch (err: any) {
      toast.error(err.message || "Failed to enroll student.");
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setSuccessData(null);
    setFullName("");
    setSelectedArm("NONE");
    setAdmissionNumber("");
    setGender("");
    setNotes("");
  };

  // Inline Section Header Helper
  const SectionHeader = ({ icon: Icon, title, desc }: { icon: any, title: string, desc?: string }) => (
    <div className="mb-6 border-b border-slate-100 pb-3 flex items-center gap-3">
      <div className="p-2 bg-primary/10 text-primary rounded-xl">
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">{title}</h3>
        {desc && <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight">{desc}</p>}
      </div>
    </div>
  );

  if (successData) {
    return (
      <DashboardLayout>
        <div className="max-w-2xl mx-auto mt-10">
          <div className="flex flex-col items-center justify-center p-12 text-center animate-in fade-in zoom-in duration-500 bg-emerald-50/20 rounded-[2.5rem] border-2 border-dashed border-emerald-100">
            <div className="h-20 w-20 bg-emerald-500 text-white rounded-full flex items-center justify-center mb-6 shadow-xl shadow-emerald-200 ring-8 ring-emerald-50">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            
            <h2 className="text-3xl font-black text-slate-900 mb-2">Enrollment Completed</h2>
            
            <p className="text-slate-500 max-w-md mb-8 font-medium">
              Student <span className="text-primary font-extrabold">{successData.full_name}</span> has been registered successfully.
              <br />
              Generated OMR Identity ID is: <span className="font-mono font-black text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200/50 mt-2 inline-block">{successData.omr_id}</span>
            </p>
            
            {successData.active_exams && successData.active_exams.length > 0 && (
              <div className="w-full max-w-md p-6 mb-8 rounded-2xl bg-white border border-slate-200/60 shadow-sm text-left">
                <h3 className="text-xs font-black text-primary uppercase tracking-widest mb-1">Active Exams Detected</h3>
                <p className="text-xs text-slate-500 mb-4 font-bold uppercase tracking-tight">Personalized OMR sheets are ready for download:</p>
                <div className="space-y-2">
                  {successData.active_exams.map((exam: { exam_id: string; title: string }) => (
                    <div key={exam.exam_id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="text-sm font-semibold text-slate-700 truncate mr-2">{exam.title}</span>
                      <Button
                        size="sm"
                        onClick={() => downloadStudentOmr(exam.exam_id, successData.id, successData.full_name)}
                        className="bg-primary hover:opacity-90 text-white font-bold rounded-lg h-9 px-4 active:scale-95 transition-all text-xs"
                      >
                        Download Sheet
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-3 gap-3 w-full max-w-xl">
              <Button onClick={resetForm} className="bg-primary hover:opacity-90 text-white font-bold h-12 rounded-xl transition-all">
                <UserPlus className="mr-2 h-4 w-4"/> Enroll Another
              </Button>
              <Button variant="outline" onClick={() => navigate(`/students/${successData.id}`)} className="font-bold h-12 rounded-xl border-slate-200 bg-white">
                View Profile
              </Button>
              <Button variant="outline" onClick={() => navigate("/students")} className="font-bold h-12 rounded-xl border-slate-200 bg-white">
                <ListFilter className="mr-2 h-4 w-4"/> Registry List
              </Button>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-4xl mx-auto pb-12">
        {/* Page title */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Enroll New Student</h2>
            <p className="text-slate-500 mt-1 font-medium italic">Create a new student identity card to assign sheets for OMR testing.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            
            {/* Section A: Personal Details */}
            <div className="space-y-6 bg-slate-50/40 p-8 rounded-3xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow text-slate-800">
              <SectionHeader icon={Users} title="Basic Information" desc="Student Identity & Name details" />
              
              <div className="grid gap-5">
                {/* Full name */}
                <div className="space-y-2">
                  <Label htmlFor="fullName" className="text-xs font-black text-slate-500 uppercase tracking-widest">Full Name *</Label>
                  <Input 
                    id="fullName" 
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Johnathan Doe" 
                    required 
                    className="h-12 bg-white rounded-xl border-slate-200 focus:ring-primary" 
                  />
                </div>

                {/* Gender */}
                <div className="space-y-2">
                  <Label htmlFor="gender" className="text-xs font-black text-slate-500 uppercase tracking-widest">Gender</Label>
                  <select 
                    id="gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm font-medium shadow-sm cursor-pointer"
                  >
                    <option value="">Select gender...</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                {/* Notes */}
                <div className="space-y-2">
                  <Label htmlFor="notes" className="text-xs font-black text-slate-500 uppercase tracking-widest">Administrative Notes</Label>
                  <textarea 
                    id="notes" 
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Any special remarks or tags..." 
                    className="w-full min-h-[100px] p-4 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm bg-white resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Section B: Academic Placement */}
            <div className="space-y-6 bg-slate-50/40 p-8 rounded-3xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow text-slate-800">
              <SectionHeader icon={GraduationCap} title="Academic Placement" desc="Classroom Assignment & Stream" />
              
              <div className="grid gap-5">
                {/* Class */}
                <div className="space-y-2">
                  <Label htmlFor="classId" className="text-xs font-black text-slate-500 uppercase tracking-widest">Class Placement *</Label>
                  <select 
                    id="classId"
                    value={selectedClassId}
                    onChange={handleClassChange}
                    required
                    className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm font-bold shadow-sm cursor-pointer"
                  >
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>{cls.name}</option>
                    ))}
                  </select>
                </div>

                {/* Class Arm */}
                <div className="space-y-2">
                  <Label htmlFor="arm" className="text-xs font-black text-slate-500 uppercase tracking-widest">Stream / Arm</Label>
                  <select 
                    id="arm"
                    value={selectedArm}
                    onChange={(e) => setSelectedArm(e.target.value)}
                    disabled={!selectedClassId || filteredArms.length === 0}
                    className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm font-bold shadow-sm cursor-pointer disabled:opacity-50 disabled:bg-slate-50"
                  >
                    <option value="NONE">General / None</option>
                    {filteredArms.map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                  {filteredArms.length === 0 && selectedClassId && (
                    <p className="text-[9px] text-slate-400 font-bold mt-1 uppercase tracking-tight">This class has no streams defined</p>
                  )}
                </div>

                {/* Admission Number */}
                <div className="space-y-2">
                  <Label htmlFor="admissionNumber" className="text-xs font-black text-slate-500 uppercase tracking-widest">Admission Number</Label>
                  <Input 
                    id="admissionNumber" 
                    value={admissionNumber}
                    onChange={(e) => setAdmissionNumber(e.target.value)}
                    placeholder="Leave blank for automatic"
                    className="h-12 bg-white rounded-xl border-slate-200 focus:ring-primary font-mono text-xs font-bold" 
                  />
                </div>
              </div>
            </div>

          </div>

          {/* Sticky Bottom Save Actions bar */}
          <div className="flex bg-white/80 backdrop-blur-md items-center sticky bottom-6 p-4 border border-slate-200 mt-10 justify-between rounded-2xl shadow-2xl z-20">
            <div className="flex items-center gap-2 px-2">
              <div className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse" />
              <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Enrolling active student</p>
            </div>
            <div className="flex gap-4">
              <Button type="button" variant="ghost" onClick={() => navigate("/students")} className="font-bold text-slate-500 hover:bg-slate-100 h-12 rounded-xl px-6">
                Cancel
              </Button>
              <Button type="submit" disabled={loading} className="bg-primary hover:opacity-90 text-white shadow-xl font-black px-10 h-12 rounded-xl active:scale-95 transition-all flex items-center">
                {loading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <><UserPlus className="mr-2 h-5 w-5" /> Enroll Student</>}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
