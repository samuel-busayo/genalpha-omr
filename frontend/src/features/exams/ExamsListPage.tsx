import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { apiGet, apiPost } from "@/lib/api";
import {
  Search,
  Plus,
  Loader2,
  FileText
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
  session_name: string;
  class_id: string;
  class_name: string;
  subject_id: string;
  subject_name: string;
  question_count: number;
  option_mode: string;
  score_per_question: number;
  status: string;
  created_at: string;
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

export function ExamsListPage() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Create Modal states
  const [createOpen, setCreateOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);

  // Form states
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
  const [activeSessionOnly, setActiveSessionOnly] = useState(true);

  // Options fetched from registry
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);

  const fetchExams = async () => {
    setLoading(true);
    try {
      const data = await apiGet<Exam[]>("/exams", { active_session_only: activeSessionOnly });
      setExams(data);
    } catch (err: any) {
      toast.error(err.message || "Failed to load examinations.");
    } finally {
      setLoading(false);
    }
  };

  const loadDialogOptions = async () => {
    try {
      const [sessionsData, classesData, subjectsData] = await Promise.all([
        apiGet<AcademicSession[]>("/academic/sessions"),
        apiGet<AcademicClass[]>("/academic/classes"),
        apiGet<Subject[]>("/academic/subjects")
      ]);
      setSessions(sessionsData);
      setClasses(classesData);
      setSubjects(subjectsData);

      if (sessionsData.length > 0) setSelectedSessionId(sessionsData[0].id);
      if (classesData.length > 0) setSelectedClassId(classesData[0].id);
      if (subjectsData.length > 0) setSelectedSubjectId(subjectsData[0].id);
    } catch (err: any) {
      toast.error(err.message || "Failed to load form settings.");
    }
  };

  useEffect(() => {
    loadDialogOptions();
  }, []);

  useEffect(() => {
    fetchExams();
  }, [activeSessionOnly]);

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

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please provide an examination title.");
      return;
    }

    setCreateLoading(true);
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

      await apiPost("/exams", payload);
      toast.success("Exam blueprint successfully created!");
      setCreateOpen(false);
      
      // Reset title / instructions
      setTitle("");
      setInstructions("");
      setScorePerQuestion("1.0");
      setUseDefaultInstructions(true);
      setExamDate("");
      setDurationMins("120");
      setTerm("First Term");
      fetchExams();
    } catch (err: any) {
      toast.error(err.message || "Failed to create exam blueprint.");
    } finally {
      setCreateLoading(false);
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
    return `inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest border shadow-sm ${config[status] || config.draft}`;
  };

  const filtered = exams.filter(e => {
    const matchesSearch = e.title.toLowerCase().includes(search.toLowerCase()) || 
                          e.subject_name.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || e.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <DashboardLayout>
      <div className="space-y-8 animate-in fade-in duration-500 pb-10">
        
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">Exam Registry</h2>
            <p className="text-slate-500 mt-1 font-medium italic">Create exam blueprints, configure OMR sheet templates, and manage answer keys.</p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              onClick={() => setCreateOpen(true)}
              className="h-11 px-6 bg-primary hover:opacity-90 text-white rounded-xl text-sm font-bold shadow-lg flex items-center gap-2 active:scale-95 transition-all"
            >
              <Plus className="h-4 w-4" /> Create Exam
            </Button>
          </div>
        </div>

        {/* Toolbar Filters */}
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col sm:flex-row gap-4 items-center justify-between">
          <div className="relative flex-1 w-full group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-primary transition-colors" />
            <input
              type="text"
              placeholder="Search exams by title or subject..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-11 pr-4 h-12 w-full bg-slate-50 border-none rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-white transition-all text-slate-800"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto items-center">
            <div className="flex items-center gap-2.5 px-4 h-12 bg-slate-50 rounded-xl border-none cursor-pointer hover:bg-slate-100/50 transition-all select-none w-full sm:w-auto">
              <input
                type="checkbox"
                id="activeSessionOnly"
                checked={activeSessionOnly}
                onChange={(e) => setActiveSessionOnly(e.target.checked)}
                className="rounded border-slate-200 text-primary focus:ring-primary/20 h-4 w-4 cursor-pointer"
              />
              <label htmlFor="activeSessionOnly" className="text-xs font-bold text-slate-600 cursor-pointer select-none whitespace-nowrap">
                Active Session Only
              </label>
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full sm:w-48 h-12 px-4 bg-slate-50 border-none rounded-xl text-sm font-bold text-slate-700 focus:ring-2 focus:ring-primary/20 focus:bg-white transition-all cursor-pointer"
            >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="ready">Ready</option>
            <option value="generated">Generated</option>
            <option value="marking">Marking</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

        {/* Exam Roster Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-2">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Retrieving blueprints...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead className="bg-slate-50/50">
                  <tr className="border-b border-slate-100">
                    <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Exam Blueprint</th>
                    <th scope="col" className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Session & Placement</th>
                    <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Questions</th>
                    <th scope="col" className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                    <th scope="col" className="relative px-6 py-4"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 bg-white">
                  {filtered.map((exam) => (
                    <tr key={exam.id} className="transition-colors hover:bg-slate-50/50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 bg-primary/10 text-primary rounded-xl flex items-center justify-center border border-primary/20 shrink-0">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="text-sm font-black text-slate-900 block leading-tight">{exam.title}</span>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">{exam.subject_name}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-xs font-semibold text-slate-700">{exam.session_name}</div>
                        <div className="text-[10px] font-black text-slate-400 uppercase tracking-tight">{exam.class_name}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-center">
                        <span className="text-xs font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-lg">{exam.question_count} Qs</span>
                        <span className="text-[10px] text-slate-400 font-bold block mt-1">x {exam.score_per_question} pts</span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-center">
                        <span className={getStatusBadge(exam.status)}>
                          {exam.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-bold">
                        <Link 
                          to={`/exams/${exam.id}`} 
                          className="h-10 px-4 bg-slate-100 hover:bg-primary hover:text-white rounded-xl text-xs flex items-center justify-center transition-all inline-flex w-fit"
                        >
                          Manage blueprint &rarr;
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filtered.length === 0 && (
                <div className="p-16 text-center">
                  <div className="h-16 w-16 bg-slate-50 border border-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4 text-2xl shadow-inner">
                    📝
                  </div>
                  <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">No exams found</h3>
                  <p className="mt-1 text-xs text-slate-400 font-semibold italic">Configure a new exam blueprint to initiate sheet scans.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create Exam Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="rounded-3xl border border-slate-100 max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-8">
          <DialogHeader className="border-b border-slate-100 pb-4">
            <DialogTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
              <Plus className="h-5 w-5 text-primary" /> Create Exam Blueprint
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateExam} className="space-y-6 pt-4 text-slate-800">
            {/* Identity */}
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Exam Blueprint Title *</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 2026 Mathematics Mid-Term"
                required
                className="h-12 bg-white rounded-xl border-slate-200"
              />
            </div>

            {/* Placements */}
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

            {/* Questions config */}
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
                <span className="text-[9px] text-slate-400 block font-semibold">Min: 5, Max: 100</span>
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

            {/* Instructions */}
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Special instructions</Label>
              <div className="flex items-center gap-2.5 mb-2 p-3 bg-slate-50/50 rounded-xl border border-slate-200/60 shadow-inner">
                <input 
                  type="checkbox"
                  id="default-instructions-create"
                  checked={useDefaultInstructions}
                  onChange={(e) => setUseDefaultInstructions(e.target.checked)}
                  className="rounded border-slate-200 text-primary focus:ring-primary/20 h-4 w-4"
                />
                <label htmlFor="default-instructions-create" className="text-xs font-bold text-slate-600 cursor-pointer select-none">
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
              <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)} className="rounded-xl font-bold h-12">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createLoading || !title.trim()}
                className="bg-primary hover:opacity-90 text-white font-bold rounded-xl h-12 px-8 flex items-center gap-2"
              >
                {createLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create Blueprint
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
