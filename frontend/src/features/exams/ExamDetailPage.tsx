import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { apiGet, apiPut } from "@/lib/api";
import { OMRPreviewTab } from "@/features/exams/components/OMRPreviewTab";
import {
  Loader2,
  ArrowLeft,
  Save,
  CheckCircle,
  AlertCircle,
  Edit2
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Exam {
  id: string;
  title: string;
  session_id: string;
  class_id: string;
  subject_id: string;
  question_count: number;
  option_mode: string;
  score_per_question: number;
  status: string;
  answer_key: Record<string, string>;
  instructions: string | null;
  package_version: number;
  created_at: string;
  updated_at: string;
  exam_date: string | null;
  duration_mins: number | null;
  term: string | null;
}

interface AcademicSession {
  id: string;
  name: string;
}

interface AcademicClass {
  id: string;
  name: string;
}

interface Subject {
  id: string;
  name: string;
}

const DEFAULT_INSTRUCTIONS = "Use HB pencil only. Fill bubbles completely.";

export function ExamDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("overview");
  const [exam, setExam] = useState<Exam | null>(null);
  const [loading, setLoading] = useState(true);

  // Answer Key Save states
  const [localKey, setLocalKey] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState(false);

  // Edit Configuration Modal states
  const [editOpen, setEditOpen] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  // Edit form states
  const [title, setTitle] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [questionCount, setQuestionCount] = useState(40);
  const [optionMode, setOptionMode] = useState("A-D");
  const [scorePerQuestion, setScorePerQuestion] = useState("1.0");
  const [useDefaultInstructions, setUseDefaultInstructions] = useState(true);
  const [instructions, setInstructions] = useState("");

  // Scheduling fields
  const [examDate, setExamDate] = useState("");
  const [durationMins, setDurationMins] = useState("120");
  const [term, setTerm] = useState("First Term");

  // Registry Options for form
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);

  const fetchExamDetail = async () => {
    try {
      const data = await apiGet<Exam>(`/exams/${id}`);
      setExam(data);
      setLocalKey(data.answer_key || {});
      
      // Populate edit fields
      setTitle(data.title);
      setSelectedSessionId(data.session_id);
      setSelectedClassId(data.class_id);
      setSelectedSubjectId(data.subject_id);
      setQuestionCount(data.question_count);
      setOptionMode(data.option_mode);
      setScorePerQuestion(data.score_per_question.toString());
      setExamDate(data.exam_date || "");
      setDurationMins((data.duration_mins || 120).toString());
      setTerm(data.term || "First Term");
      
      const currentInstr = data.instructions || "";
      if (currentInstr.startsWith(DEFAULT_INSTRUCTIONS)) {
        setUseDefaultInstructions(true);
        let rest = currentInstr.substring(DEFAULT_INSTRUCTIONS.length);
        if (rest.startsWith("\n")) {
          rest = rest.substring(1);
        }
        setInstructions(rest.trim());
      } else {
        setUseDefaultInstructions(false);
        setInstructions(currentInstr.trim());
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to load exam details.");
    } finally {
      setLoading(false);
    }
  };

  const loadRegistryOptions = async () => {
    try {
      const [sessionsData, classesData, subjectsData] = await Promise.all([
        apiGet<AcademicSession[]>("/academic/sessions"),
        apiGet<AcademicClass[]>("/academic/classes"),
        apiGet<Subject[]>("/academic/subjects")
      ]);
      setSessions(sessionsData);
      setClasses(classesData);
      setSubjects(subjectsData);
    } catch (err: any) {
      console.error("Failed to load options", err);
    }
  };

  useEffect(() => {
    fetchExamDetail();
    loadRegistryOptions();
  }, [id]);

  const handleScoreChange = (val: string) => {
    let trimmed = val.trim();
    if (trimmed === "") {
      setScorePerQuestion("");
      return;
    }
    if (/^[0-9]*\.?[0-9]*$/.test(trimmed)) {
      let cleaned = trimmed;
      if (cleaned.length > 1 && cleaned.startsWith("0") && !cleaned.startsWith("0.")) {
        cleaned = cleaned.replace(/^0+/, "");
        if (cleaned === "" || cleaned.startsWith(".")) {
          cleaned = "0" + cleaned;
        }
      }
      setScorePerQuestion(cleaned);
    }
  };

  const handleKeyChange = (questionNum: string, answer: string) => {
    setLocalKey(prev => ({
      ...prev,
      [questionNum]: answer
    }));
  };

  const handleSaveKey = async () => {
    setSavingKey(true);
    try {
      await apiPut(`/exams/${id}/answer_key`, { answer_key: localKey });
      toast.success("Answer key successfully updated!");
      fetchExamDetail();
    } catch (err: any) {
      toast.error(err.message || "Failed to save answer key.");
    } finally {
      setSavingKey(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    if (!exam) return;
    const header = "Question,Answer\n";
    const rows = Array.from({ length: exam.question_count })
      .map((_, idx) => `${idx + 1},`)
      .join("\n");
    const content = header + rows;
    
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${exam.title.toLowerCase().replace(/\s+/g, "_")}_answer_key_template.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("CSV template downloaded successfully!");
  };

  const handleDownloadTxtTemplate = () => {
    if (!exam) return;
    const rows = Array.from({ length: exam.question_count })
      .map((_, idx) => `${idx + 1}. `)
      .join("\n");
    
    const blob = new Blob([rows], { type: "text/plain;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${exam.title.toLowerCase().replace(/\s+/g, "_")}_answer_key_template.txt`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("TXT template downloaded successfully!");
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        if (!text) throw new Error("File is empty.");

        const lines = text.split(/\r?\n/);
        const parsedKey: Record<string, string> = { ...localKey };
        let count = 0;

        lines.forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed) return;

          let qStr = "";
          let ansStr = "";

          // Match "[number].[space][option]" (e.g. 1. A or 1. a)
          const dotMatch = trimmed.match(/^(\d+)\.\s+([a-eA-E])$/i);
          if (dotMatch) {
            qStr = dotMatch[1];
            ansStr = dotMatch[2].toUpperCase();
          } else {
            // Split by comma, colon, semicolon, or tab
            const parts = trimmed.split(/[,:;\t]+/);
            if (parts.length >= 2) {
              qStr = parts[0].trim();
              ansStr = parts[1].trim().toUpperCase();
            } else {
              return; // Skip invalid formats
            }
          }

          // Skip header row if it is non-numeric
          if (isNaN(Number(qStr))) return;

          const qNum = parseInt(qStr, 10);
          if (qNum >= 1 && qNum <= exam!.question_count) {
            const allowed = exam!.option_mode === "A-D" ? ["A", "B", "C", "D"] : ["A", "B", "C", "D", "E"];
            if (allowed.includes(ansStr)) {
              parsedKey[qNum.toString()] = ansStr;
              count++;
            }
          }
        });

        if (count === 0) {
          toast.error("No valid question-answer rows found. Check template format.");
        } else {
          setLocalKey(parsedKey);
          toast.success(`Imported answer key: filled ${count} question bubbles!`);
        }
      } catch (err: any) {
        toast.error("Failed to parse file: " + err.message);
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Title is required.");
      return;
    }

    setEditLoading(true);
    try {
      let finalInstructions = "";
      if (useDefaultInstructions) {
        finalInstructions += DEFAULT_INSTRUCTIONS;
      }
      if (instructions.trim()) {
        if (finalInstructions) {
          finalInstructions += "\n" + instructions.trim();
        } else {
          finalInstructions += instructions.trim();
        }
      }

      const payload = {
        title: title.trim(),
        session_id: selectedSessionId,
        class_id: selectedClassId,
        subject_id: selectedSubjectId,
        question_count: questionCount,
        option_mode: optionMode,
        score_per_question: parseFloat(scorePerQuestion) || 1.0,
        instructions: finalInstructions.trim() || null,
        exam_date: examDate || null,
        duration_mins: parseInt(durationMins) || null,
        term: term || null
      };

      await apiPut(`/exams/${id}`, payload);
      toast.success("Exam configuration updated!");
      setEditOpen(false);
      fetchExamDetail();
    } catch (err: any) {
      toast.error(err.message || "Failed to update configuration.");
    } finally {
      setEditLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const config: Record<string, string> = {
      draft: "bg-slate-100 text-slate-800 border-slate-200",
      ready: "bg-blue-100 text-blue-800 border-blue-200",
      generated: "bg-purple-100 text-purple-800 border-purple-200",
      marking: "bg-yellow-100 text-yellow-800 border-yellow-200",
      completed: "bg-green-100 text-green-800 border-green-200",
    };
    return `inline-flex items-center px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border shadow-sm ${config[status] || config.draft}`;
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

  if (!exam) {
    return (
      <DashboardLayout>
        <div className="p-12 text-center text-slate-800">
          <h2 className="text-xl font-bold">Exam Blueprint Not Found</h2>
          <Button onClick={() => navigate("/exams")} className="mt-4">Back to Registry</Button>
        </div>
      </DashboardLayout>
    );
  }

  const options = exam.option_mode === "A-D" ? ["A", "B", "C", "D"] : ["A", "B", "C", "D", "E"];
  const totalScore = exam.question_count * exam.score_per_question;
  const mappedCount = Object.keys(localKey).length;
  const keyReady = mappedCount === exam.question_count;

  const tabs = [
    { id: "overview", name: "Overview & Readiness" },
    { id: "answer_key", name: "Answer Key Engine" },
    { id: "preview", name: "OMR Sheet Preview" },
  ];

  const currentSession = sessions.find(s => s.id === exam.session_id)?.name || "Active Session";
  const currentClass = classes.find(c => c.id === exam.class_id)?.name || "Central Placement";
  const currentSubject = subjects.find(sub => sub.id === exam.subject_id)?.name || "Course Blueprint";

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-6xl mx-auto pb-12 text-slate-800">
        
        {/* Breadcrumbs & edit actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <button 
            onClick={() => navigate("/exams")} 
            className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-slate-700 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Registry
          </button>
          
          <div className="flex gap-2.5">
            <Button
              onClick={() => setEditOpen(true)}
              variant="outline"
              className="h-11 rounded-xl font-bold border-slate-200 bg-white flex items-center gap-2"
            >
              <Edit2 className="h-4 w-4 text-slate-500" /> Edit Blueprint
            </Button>
          </div>
        </div>

        {/* Blueprint Overview banner */}
        <div className="bg-slate-900 text-white rounded-[2rem] p-8 relative overflow-hidden shadow-xl">
          <div className="absolute top-0 right-0 w-44 h-44 bg-primary/20 rounded-full blur-3xl -mr-16 -mt-16" />
          
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div>
              <div className="flex items-center gap-3.5 mb-3 flex-wrap">
                <h1 className="text-3xl font-black tracking-tight">{exam.title}</h1>
                <span className={getStatusBadge(exam.status)}>{exam.status}</span>
              </div>
              
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-bold text-slate-300 uppercase tracking-wider">
                <span className="flex items-center gap-1.5">📚 {currentSubject}</span>
                <span className="flex items-center gap-1.5">🏫 {currentClass}</span>
                <span className="flex items-center gap-1.5">📅 {currentSession}</span>
              </div>
            </div>
            
            <div className="bg-white/10 border border-white/5 rounded-2xl p-4 text-right shrink-0">
              <span className="text-[9px] text-slate-400 block font-black uppercase tracking-widest">Total Value</span>
              <span className="text-2xl font-black text-amber-500">{totalScore.toFixed(1)} Pts</span>
              <span className="text-[10px] text-slate-300 block font-medium mt-0.5">{exam.question_count} Questions</span>
            </div>
          </div>
        </div>

        {/* Tabs Headers */}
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
              <div className="animate-in fade-in grid grid-cols-1 lg:grid-cols-3 gap-8">
                
                {/* Configuration detail boxes */}
                <div className="lg:col-span-2 space-y-6">
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">Configuration Specs</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-150 shadow-inner">
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Total Question Units</span>
                      <span className="text-xl font-black text-slate-800">{exam.question_count} Qs</span>
                    </div>
                    <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-150 shadow-inner">
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Response Mode</span>
                      <span className="text-xl font-black text-slate-800">{exam.option_mode} Options</span>
                    </div>
                    <div className="bg-slate-50/50 p-5 rounded-2xl border border-slate-150 shadow-inner">
                      <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Points per Answer</span>
                      <span className="text-xl font-black text-slate-800">{exam.score_per_question.toFixed(2)} Pts</span>
                    </div>
                  </div>

                  {exam.instructions && (
                    <div className="bg-amber-50/40 border border-amber-100 p-5 rounded-2xl text-slate-700">
                      <h4 className="text-xs font-black uppercase text-amber-800 tracking-wider mb-2">OMR Instructions</h4>
                      <p className="text-xs font-semibold leading-relaxed">{exam.instructions}</p>
                    </div>
                  )}
                </div>

                {/* Validation list */}
                <div>
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider mb-4">Readiness Checklist</h3>
                  <div className="bg-slate-50/50 rounded-2xl border border-slate-200/60 p-6 space-y-4 shadow-inner">
                    
                    <div className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-bold text-slate-700 uppercase tracking-tight">Academic Placements Verified</p>
                        <span className="text-[10px] text-slate-400">Class, Session, and Subject mapped</span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      {keyReady ? (
                        <CheckCircle className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="text-xs font-bold text-slate-700 uppercase tracking-tight">Answer Key Set</p>
                        <span className="text-[10px] text-slate-400 font-semibold block">
                          Mapped {mappedCount} of {exam.question_count} responses
                        </span>
                      </div>
                    </div>

                    {keyReady ? (
                      <div className="p-4 bg-emerald-50/50 border border-emerald-100 text-emerald-700 rounded-xl text-xs font-bold text-center mt-4">
                        Blueprint Ready for Marking!
                      </div>
                    ) : (
                      <div className="p-4 bg-amber-50/50 border border-amber-100 text-amber-700 rounded-xl text-xs font-bold text-center mt-4 leading-relaxed">
                        ⚠️ Please complete the Answer Key Engine mappings to release this OMR sheet template.
                      </div>
                    )}
                  </div>
                </div>

              </div>
            )}

            {activeTab === "answer_key" && (
              <div className="animate-in fade-in space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">Answer Key Layout</h3>
                    <p className="text-xs text-slate-400 font-semibold mt-1">Configure correct OMR bubbles for automatic scan engine matching.</p>
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      variant="outline" 
                      onClick={() => setLocalKey({})} 
                      className="h-10 rounded-xl font-bold border-slate-200 bg-white"
                    >
                      Clear Key
                    </Button>
                    <Button
                      onClick={handleSaveKey}
                      disabled={savingKey}
                      className="h-10 px-6 bg-primary hover:opacity-90 text-white rounded-xl font-bold flex items-center gap-1.5 shadow-md shadow-primary/10"
                    >
                      {savingKey ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save Key
                    </Button>
                  </div>
                </div>

                {/* File Upload / Import Panel */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
                  <div className="space-y-1">
                    <h4 className="text-xs font-black text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                      💾 Bulk Import Answer Key
                    </h4>
                    <p className="text-[11px] text-slate-400 font-semibold leading-relaxed">
                      Instead of manual mapping, upload a `.csv` or `.txt` file containing your key. Format: <code className="bg-white px-1 py-0.5 rounded border font-mono">Question,Answer</code> (e.g. <code className="bg-white px-1 py-0.5 rounded border font-mono">1,A</code>).
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5 items-center">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleDownloadCsvTemplate}
                      className="h-10 px-4 border border-slate-250 hover:bg-slate-100 text-slate-600 rounded-xl text-xs font-bold transition-all uppercase tracking-wider flex items-center gap-1.5 bg-white"
                    >
                      CSV Template
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleDownloadTxtTemplate}
                      className="h-10 px-4 border border-slate-250 hover:bg-slate-100 text-slate-600 rounded-xl text-xs font-bold transition-all uppercase tracking-wider flex items-center gap-1.5 bg-white"
                    >
                      TXT Template
                    </Button>
                    
                    <label 
                      className="h-10 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer transition-all uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                    >
                      Upload CSV/TXT
                      <input 
                        type="file" 
                        accept=".csv,.txt" 
                        onChange={handleFileUpload} 
                        className="hidden" 
                      />
                    </label>
                  </div>
                </div>

                {/* Interactive Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                  {Array.from({ length: exam.question_count }).map((_, idx) => {
                    const qNum = (idx + 1).toString();
                    return (
                      <div key={qNum} className="flex items-center gap-3 p-3 bg-slate-50/40 border border-slate-200/60 rounded-2xl shadow-inner">
                        <span className="w-6 text-right font-black text-slate-400 text-xs tracking-wider">{qNum}.</span>
                        <div className="flex gap-1.5 flex-1">
                          {options.map(opt => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleKeyChange(qNum, opt)}
                              className={`flex-1 aspect-square rounded-full flex items-center justify-center text-[10px] font-black transition-all active:scale-90 ${
                                localKey[qNum] === opt 
                                  ? 'bg-primary text-white shadow-md shadow-primary/20 scale-105' 
                                  : 'bg-white border border-slate-200 text-slate-500 hover:border-primary/40 hover:text-primary'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === "preview" && (
              <OMRPreviewTab examId={exam.id} />
            )}
          </div>
        </div>

      </div>

      {/* Edit Blueprint Configuration Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="rounded-3xl border border-slate-100 max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-8">
          <DialogHeader className="border-b border-slate-100 pb-4">
            <DialogTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
              <Edit2 className="h-5 w-5 text-primary" /> Modify Exam Blueprint
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleEditSubmit} className="space-y-6 pt-4 text-slate-800">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Exam Blueprint Title *</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="h-12 bg-white rounded-xl border-slate-200"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Academic Session *</Label>
                <select
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  required
                  className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 text-sm font-bold shadow-sm"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Class Placement *</Label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  required
                  className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 text-sm font-bold shadow-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Subject *</Label>
                <select
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  required
                  className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 text-sm font-bold shadow-sm"
                >
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>{sub.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Question Count *</Label>
                <Input
                  type="number"
                  min={5}
                  max={100}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(parseInt(e.target.value) || 40)}
                  required
                  className="h-12 bg-white rounded-xl border-slate-200 text-sm font-bold"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Option Layout *</Label>
                <select
                  value={optionMode}
                  onChange={(e) => setOptionMode(e.target.value)}
                  required
                  className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 text-sm font-bold"
                >
                  <option value="A-D">A, B, C, D (4 options)</option>
                  <option value="A-E">A, B, C, D, E (5 options)</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Score / Question *</Label>
                <Input
                  type="text"
                  value={scorePerQuestion}
                  onChange={(e) => handleScoreChange(e.target.value)}
                  required
                  className="h-12 bg-white rounded-xl border-slate-200 text-sm font-bold"
                />
              </div>
            </div>

            {/* Scheduling Details */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Exam Date</Label>
                <Input
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="h-12 bg-white rounded-xl border-slate-200 text-sm font-bold"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Duration (Minutes)</Label>
                <Input
                  type="number"
                  min={1}
                  value={durationMins}
                  onChange={(e) => setDurationMins(e.target.value)}
                  className="h-12 bg-white rounded-xl border-slate-200 text-sm font-bold"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Academic Term *</Label>
                <select
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  required
                  className="w-full h-12 px-4 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary/20 text-sm font-bold cursor-pointer"
                >
                  <option value="First Term">First Term</option>
                  <option value="Second Term">Second Term</option>
                  <option value="Third Term">Third Term</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Instructions</Label>
              <div className="flex items-center gap-2.5 mb-2 p-3 bg-slate-50/50 rounded-xl border border-slate-200/60 shadow-inner">
                <input 
                  type="checkbox"
                  id="default-instructions-edit"
                  checked={useDefaultInstructions}
                  onChange={(e) => setUseDefaultInstructions(e.target.checked)}
                  className="rounded border-slate-200 text-primary focus:ring-primary/20 h-4 w-4"
                />
                <label htmlFor="default-instructions-edit" className="text-xs font-bold text-slate-600 cursor-pointer select-none">
                  Include standard guidelines: <span className="text-slate-400 font-semibold italic">"Use HB pencil only. Fill bubbles completely."</span>
                </label>
              </div>
              <textarea
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Enter additional exam guidelines or special rules here..."
                className="w-full min-h-[80px] p-4 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm bg-white resize-none"
              />
            </div>

            <DialogFooter className="border-t border-slate-100 pt-5 flex gap-3">
              <Button type="button" variant="ghost" onClick={() => setEditOpen(false)} className="rounded-xl font-bold h-12">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={editLoading || !title.trim()}
                className="bg-primary hover:opacity-90 text-white font-bold rounded-xl h-12 px-8 flex items-center gap-2"
              >
                {editLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
