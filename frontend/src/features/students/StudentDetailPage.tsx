import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPut } from "@/lib/api";
import { 
  Loader2, 
  ArrowLeft,
  GraduationCap,
  Save,
  Users,
  Info,
  Calendar,
  Clock,
  ShieldCheck
} from "lucide-react";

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
}

export function StudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("profile");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [student, setStudent] = useState<Student | null>(null);
  const [classes, setClasses] = useState<AcademicClass[]>([]);

  // Form State
  const [fullName, setFullName] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedArm, setSelectedArm] = useState("NONE");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [gender, setGender] = useState("");
  const [status, setStatus] = useState("active");
  const [notes, setNotes] = useState("");

  const tabs = [
    { id: "profile", name: "Student Profile" },
    { id: "history", name: "Exam History" },
    { id: "results", name: "OMR Results" },
  ];

  useEffect(() => {
    const loadData = async () => {
      try {
        const [studentData, classesData] = await Promise.all([
          apiGet<Student>(`/students/${id}`),
          apiGet<AcademicClass[]>("/academic/classes")
        ]);

        setStudent(studentData);
        setClasses(classesData);

        // Populate form
        setFullName(studentData.full_name);
        setSelectedClassId(studentData.class_id);
        setSelectedArm(studentData.arm || "NONE");
        setAdmissionNumber(studentData.admission_number || "");
        setGender(studentData.gender || "");
        setStatus(studentData.status);
        setNotes(studentData.notes || "");
      } catch (err: any) {
        toast.error(err.message || "Failed to load student details.");
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [id]);

  const selectedClass = classes.find(c => c.id === selectedClassId);
  const filteredArms = selectedClass?.arms || [];

  const handleClassChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedClassId(e.target.value);
    setSelectedArm("NONE");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error("Full name is required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        full_name: fullName.trim(),
        class_id: selectedClassId,
        arm: selectedArm !== "NONE" ? selectedArm : null,
        admission_number: admissionNumber.trim() || null,
        gender: gender || null,
        status: status,
        notes: notes.trim() || null
      };

      const data = await apiPut<Student>(`/students/${id}`, payload);
      setStudent(data);
      toast.success("Student profile successfully updated!");
    } catch (err: any) {
      toast.error(err.message || "Failed to update profile.");
    } finally {
      setSaving(false);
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

  if (!student) {
    return (
      <DashboardLayout>
        <div className="p-12 text-center">
          <h2 className="text-xl font-bold text-slate-800">Student Profile Not Found</h2>
          <Button onClick={() => navigate("/students")} className="mt-4">Back to Registry</Button>
        </div>
      </DashboardLayout>
    );
  }

  const userInitials = student.full_name.substring(0, 2).toUpperCase();

  const SectionHeader = ({ icon: Icon, title, desc }: { icon: any, title: string, desc?: string }) => (
    <div className="mb-6 flex items-center gap-3">
      <div className="p-2 bg-primary/10 text-primary rounded-lg">
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">{title}</h3>
        {desc && <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tight italic">{desc}</p>}
      </div>
    </div>
  );

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-5xl mx-auto pb-12">
        {/* Breadcrumb back */}
        <div className="flex items-center justify-between">
          <button 
            onClick={() => navigate("/students")} 
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-slate-700 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Registry
          </button>
        </div>

        {/* 2-Column Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Quick Info Left Sidebar Card */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-slate-900 text-white p-6 rounded-[2rem] relative overflow-hidden shadow-xl text-center flex flex-col items-center">
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary/20 rounded-full blur-3xl -mr-16 -mt-16" />
              
              <div className="h-20 w-20 bg-primary/20 text-amber-500 rounded-3xl flex items-center justify-center text-2xl font-black mb-4 border-2 border-white/20 shadow-md">
                {userInitials}
              </div>

              <h2 className="text-xl font-black tracking-tight">{student.full_name}</h2>
              
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/10 rounded-full text-[10px] font-bold uppercase tracking-widest mt-2.5 border border-white/5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                {student.status.toUpperCase()}
              </div>

              <div className="w-full mt-6 pt-5 border-t border-white/10 text-left space-y-3.5">
                <div className="flex justify-between items-center">
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">OMR ID</span>
                  <span className="text-xs font-mono font-black text-amber-500 bg-white/5 px-2 py-0.5 rounded border border-white/5 tracking-wider">{student.omr_id}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Adm #</span>
                  <span className="text-xs font-semibold text-slate-200">{student.admission_number || "None"}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Placement</span>
                  <span className="text-xs font-semibold text-slate-200">
                    {student.class_name || "—"} {student.arm ? `(${student.arm})` : ""}
                  </span>
                </div>
              </div>
            </div>

            {/* Sub-card Contact/Metadata */}
            <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4 text-slate-700">
              <div className="flex items-center gap-3 text-slate-600">
                <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
                <span className="text-xs font-medium">Joined: {new Date(student.created_at).toLocaleDateString()}</span>
              </div>
              <div className="flex items-center gap-3 text-slate-600">
                <Clock className="h-4 w-4 text-slate-400 shrink-0" />
                <span className="text-xs font-medium">Last Updated: {new Date(student.created_at).toLocaleTimeString()}</span>
              </div>
            </div>
          </div>

          {/* Main Content Area */}
          <div className="lg:col-span-8 space-y-6">
            
            {/* Tabs Header */}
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

              {/* Tabs Content Panel */}
              <div className="p-8">
                {activeTab === "profile" && (
                  <form onSubmit={handleSave} className="space-y-6">
                    {/* Identity Swatches */}
                    <div className="bg-slate-50/50 p-6 rounded-[2rem] border border-slate-200/60 shadow-inner">
                      <SectionHeader icon={Users} title="Identity Details" desc="Student Name & Gender information" />
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-2">
                          <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Full Name *</Label>
                          <Input 
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required 
                            className="h-12 bg-white rounded-xl" 
                          />
                        </div>

                        <div className="space-y-2">
                          <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Gender</Label>
                          <select 
                            value={gender}
                            onChange={(e) => setGender(e.target.value)}
                            className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 text-sm font-medium"
                          >
                            <option value="">Select gender...</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Academic Swatches */}
                    <div className="bg-slate-50/50 p-6 rounded-[2rem] border border-slate-200/60 shadow-inner">
                      <SectionHeader icon={GraduationCap} title="Academic Placement" desc="Course configuration details" />
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div className="space-y-2">
                          <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Class Placement *</Label>
                          <select 
                            value={selectedClassId}
                            onChange={handleClassChange}
                            required
                            className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 text-sm font-bold shadow-sm"
                          >
                            {classes.map((cls) => (
                              <option key={cls.id} value={cls.id}>{cls.name}</option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-2">
                          <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Stream / Arm</Label>
                          <select 
                            value={selectedArm}
                            onChange={(e) => setSelectedArm(e.target.value)}
                            className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 text-sm font-bold shadow-sm"
                          >
                            <option value="NONE">General / None</option>
                            {filteredArms.map((a) => (
                              <option key={a} value={a}>{a}</option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-2">
                          <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Admission Number</Label>
                          <Input 
                            value={admissionNumber}
                            onChange={(e) => setAdmissionNumber(e.target.value)}
                            className="h-12 bg-white rounded-xl" 
                            placeholder="Admission code..."
                          />
                        </div>

                        <div className="space-y-2">
                          <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Roster Status *</Label>
                          <select 
                            value={status}
                            onChange={(e) => setStatus(e.target.value)}
                            required
                            className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 text-sm font-medium"
                          >
                            <option value="active">Active</option>
                            <option value="archived">Archived</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Notes Swatches */}
                    <div className="bg-slate-50/50 p-6 rounded-[2rem] border border-slate-200/60 shadow-inner">
                      <SectionHeader icon={Info} title="Administrative Notes" desc="Student specific logs" />
                      <textarea 
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Configure details..."
                        className="w-full min-h-[100px] p-4 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm bg-white resize-none text-slate-800"
                      />
                    </div>

                    {/* Actions footer */}
                    <div className="flex justify-end gap-3 pt-4">
                      <Button
                        type="submit"
                        disabled={saving || !fullName.trim()}
                        className="bg-primary hover:opacity-90 text-white font-bold h-12 px-8 rounded-xl flex items-center gap-2 shadow-md active:scale-95 transition-all"
                      >
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save Profile
                      </Button>
                    </div>
                  </form>
                )}

                {activeTab !== "profile" && (
                  <div className="h-64 flex flex-col items-center justify-center text-center">
                    <div className="h-16 w-16 bg-slate-50 border border-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4 text-2xl shadow-inner">
                      {activeTab === "history" ? "📝" : "📊"}
                    </div>
                    <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">No records yet</h3>
                    <p className="mt-1 text-xs text-slate-400 font-semibold italic">This section will be populated as OMR exams are uploaded and graded.</p>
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
