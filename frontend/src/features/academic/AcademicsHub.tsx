import { useState, useEffect } from "react";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { apiGet, apiPost, apiPut } from "@/lib/api";
import { 
  Calendar, 
  Layers, 
  BookOpen, 
  Plus, 
  RefreshCw, 
  Loader2, 
  Search, 
  Trash2
} from "lucide-react";

interface AcademicSession {
  id: string;
  name: string;
  is_active: boolean;
  status: string;
  start_date: string | null;
  end_date: string | null;
}

interface ClassEntity {
  id: string;
  name: string;
  arms: string[];
  status: string;
  subject_ids: string[];
}

interface SubjectEntity {
  id: string;
  name: string;
  code: string | null;
  status: string;
}

export function AcademicsHub() {
  const [activeTab, setActiveTab] = useState<"sessions" | "classes" | "subjects">("sessions");
  
  // Loading & Error States
  const [loading, setLoading] = useState(false);

  // Lists state
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [classes, setClasses] = useState<ClassEntity[]>([]);
  const [subjects, setSubjects] = useState<SubjectEntity[]>([]);

  // Search states
  const [searchQuery, setSearchQuery] = useState("");

  // Modals state
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [selectedSession, setSelectedSession] = useState<AcademicSession | null>(null);
  const [sessionForm, setSessionForm] = useState({ name: "", start_date: "", end_date: "" });

  const [showClassModal, setShowClassModal] = useState(false);
  const [selectedClass, setSelectedClass] = useState<ClassEntity | null>(null);
  const [classForm, setClassForm] = useState({ name: "" });
  const [classArms, setClassArms] = useState<string[]>([""]);

  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState<SubjectEntity | null>(null);
  const [subjectForm, setSubjectForm] = useState({ name: "" });
  const [subjectRows, setSubjectRows] = useState<string[]>([""]);

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assigningClass, setAssigningClass] = useState<ClassEntity | null>(null);
  const [assignedSubjectIds, setAssignedSubjectIds] = useState<string[]>([]);

  // Fetch functions
  const fetchSessions = async () => {
    try {
      const data = await apiGet<AcademicSession[]>("/academic/sessions");
      setSessions(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchClasses = async () => {
    try {
      const data = await apiGet<ClassEntity[]>("/academic/classes");
      setClasses(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchSubjects = async () => {
    try {
      const data = await apiGet<SubjectEntity[]>("/academic/subjects");
      setSubjects(data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      await Promise.all([fetchSessions(), fetchClasses(), fetchSubjects()]);
    } catch (err: any) {
      toast.error(err.message || "Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Filter lists based on search query
  const filteredSessions = sessions.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  
  const filteredClasses = classes.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredSubjects = subjects.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    (s.code && s.code.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Form submits
  const handleSessionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionForm.name.trim()) return;

    try {
      setLoading(true);
      const path = selectedSession 
        ? `/academic/sessions/${selectedSession.id}` 
        : "/academic/sessions";
      
      const payload = {
        name: sessionForm.name,
        start_date: sessionForm.start_date || null,
        end_date: sessionForm.end_date || null
      };

      if (selectedSession) {
        await apiPut(path, payload);
      } else {
        await apiPost(path, payload);
      }

      setShowSessionModal(false);
      setSelectedSession(null);
      setSessionForm({ name: "", start_date: "", end_date: "" });
      await fetchSessions();
    } catch (err: any) {
      alert(err.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classForm.name.trim()) return;

    try {
      setLoading(true);
      const path = selectedClass 
        ? `/academic/classes/${selectedClass.id}` 
        : "/academic/classes";
      
      const arms = classArms
        .map(a => a.trim())
        .filter(a => a.length > 0);

      const payload = {
        name: classForm.name,
        arms: arms.length > 0 ? arms : null
      };

      if (selectedClass) {
        await apiPut(path, payload);
      } else {
        await apiPost(path, payload);
      }

      setShowClassModal(false);
      setSelectedClass(null);
      setClassForm({ name: "" });
      setClassArms([""]);
      await fetchClasses();
    } catch (err: any) {
      alert(err.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      setLoading(true);

      if (selectedSubject) {
        // Single Subject Edit
        if (!subjectForm.name.trim()) return;
        await apiPut(`/academic/subjects/${selectedSubject.id}`, { name: subjectForm.name, code: null });
      } else {
        // Multiple Subjects Creation
        const nonEntries = subjectRows.map(n => n.trim()).filter(n => n.length > 0);
        if (nonEntries.length === 0) return;

        for (const name of nonEntries) {
          await apiPost("/academic/subjects", { name, code: null });
        }
      }

      setShowSubjectModal(false);
      setSelectedSubject(null);
      setSubjectForm({ name: "" });
      setSubjectRows([""]);
      await fetchSubjects();
    } catch (err: any) {
      alert(err.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  // Archive / Activate / Restore actions
  const handleActivateSession = async (id: string) => {
    if (!confirm("Are you sure you want to set this session as active? This will automatically deactivate the current active session.")) return;
    try {
      setLoading(true);
      await apiPost(`/academic/sessions/${id}/activate`);
      await fetchSessions();
    } catch (err: any) {
      alert(err.message || "Failed to activate session");
    } finally {
      setLoading(false);
    }
  };

  const handleArchiveSession = async (id: string) => {
    if (!confirm("Are you sure you want to archive this session?")) return;
    try {
      setLoading(true);
      await apiPost(`/academic/sessions/${id}/archive`);
      await fetchSessions();
    } catch (err: any) {
      alert(err.message || "Failed to archive session");
    } finally {
      setLoading(false);
    }
  };

  const handleArchiveClass = async (id: string) => {
    if (!confirm("Are you sure you want to archive this class?")) return;
    try {
      setLoading(true);
      await apiPost(`/academic/classes/${id}/archive`);
      await fetchClasses();
    } catch (err: any) {
      alert(err.message || "Failed to archive class");
    } finally {
      setLoading(false);
    }
  };

  const handleRestoreClass = async (id: string) => {
    try {
      setLoading(true);
      await apiPost(`/academic/classes/${id}/restore`);
      await fetchClasses();
    } catch (err: any) {
      alert(err.message || "Failed to restore class");
    } finally {
      setLoading(false);
    }
  };

  const handleArchiveSubject = async (id: string) => {
    if (!confirm("Are you sure you want to archive this subject?")) return;
    try {
      setLoading(true);
      await apiPost(`/academic/subjects/${id}/archive`);
      await fetchSubjects();
    } catch (err: any) {
      alert(err.message || "Failed to archive subject");
    } finally {
      setLoading(false);
    }
  };

  const handleRestoreSubject = async (id: string) => {
    try {
      setLoading(true);
      await apiPost(`/academic/subjects/${id}/restore`);
      await fetchSubjects();
    } catch (err: any) {
      alert(err.message || "Failed to restore subject");
    } finally {
      setLoading(false);
    }
  };

  const handleAssignSubjectsSubmit = async () => {
    if (!assigningClass) return;
    try {
      setLoading(true);
      await apiPost(`/academic/classes/${assigningClass.id}/subjects`, { subject_ids: assignedSubjectIds });
      setShowAssignModal(false);
      setAssigningClass(null);
      setAssignedSubjectIds([]);
      await fetchClasses();
    } catch (err: any) {
      alert(err.message || "Failed to assign subjects");
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        
        {/* Header Section */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-100 pb-5">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">Academics</h1>
            <p className="text-sm text-slate-500 mt-1">Configure your sessions, classes, streams, and subjects.</p>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={loadAll} disabled={loading} className="gap-2">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            
            {activeTab === "sessions" && (
              <Button size="sm" onClick={() => {
                setSelectedSession(null);
                setSessionForm({ name: "", start_date: "", end_date: "" });
                setShowSessionModal(true);
              }} className="gap-2">
                <Plus className="h-4 w-4" /> Create Session
              </Button>
            )}
            
            {activeTab === "classes" && (
              <Button size="sm" onClick={() => {
                setSelectedClass(null);
                setClassForm({ name: "" });
                setClassArms([""]);
                setShowClassModal(true);
              }} className="gap-2">
                <Plus className="h-4 w-4" /> Create Class
              </Button>
            )}

            {activeTab === "subjects" && (
              <Button size="sm" onClick={() => {
                setSelectedSubject(null);
                setSubjectForm({ name: "" });
                setSubjectRows([""]);
                setShowSubjectModal(true);
              }} className="gap-2">
                <Plus className="h-4 w-4" /> Create Subject
              </Button>
            )}
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex p-1 bg-slate-100 rounded-xl w-fit border border-slate-200">
          {[
            { id: 'sessions', label: 'Sessions', icon: Calendar },
            { id: 'classes', label: 'Classes & Arms', icon: Layers },
            { id: 'subjects', label: 'Subjects', icon: BookOpen },
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id as any);
                  setSearchQuery("");
                }}
                className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 ${
                  active 
                    ? 'bg-white text-primary shadow-sm' 
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Filter Input */}
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input 
            placeholder={`Search ${activeTab}...`} 
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Main Tabs Content */}
        {activeTab === "sessions" && (
          <Card className="shadow-md border-slate-100 overflow-hidden">
            <CardHeader className="bg-slate-50/50 border-b border-slate-100">
              <CardTitle>Academic Sessions</CardTitle>
              <CardDescription>Configure calendars and set active sessions.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-slate-500">
                  <thead className="bg-slate-50 text-xs text-slate-700 uppercase">
                    <tr>
                      <th className="px-6 py-3">Session Name</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Timeline</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredSessions.map((session) => (
                      <tr key={session.id} className="hover:bg-slate-50/55 transition-colors">
                        <td className="px-6 py-4 font-semibold text-slate-900">{session.name}</td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            session.is_active 
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                              : session.status === 'archived' 
                                ? 'bg-slate-50 text-slate-500 border border-slate-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {session.is_active ? "ACTIVE" : session.status.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-slate-600">
                          {session.start_date || "N/A"} to {session.end_date || "N/A"}
                        </td>
                        <td className="px-6 py-4 text-right flex justify-end gap-2">
                          {!session.is_active && session.status !== 'archived' && (
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => handleActivateSession(session.id)}
                              className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 font-semibold"
                            >
                              Set Active
                            </Button>
                          )}
                          {session.status !== 'archived' && (
                            <>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => {
                                  setSelectedSession(session);
                                  setSessionForm({
                                    name: session.name,
                                    start_date: session.start_date || "",
                                    end_date: session.end_date || ""
                                  });
                                  setShowSessionModal(true);
                                }}
                                className="text-slate-600 hover:text-slate-900"
                              >
                                Edit
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => handleArchiveSession(session.id)}
                                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                              >
                                Archive
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredSessions.length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-slate-400">
                          No academic sessions found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

        {activeTab === "classes" && (
          <Card className="shadow-md border-slate-100 overflow-hidden">
            <CardHeader className="bg-slate-50/50 border-b border-slate-100">
              <CardTitle>Classes & Arms</CardTitle>
              <CardDescription>Setup grade classes and streams/arms.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-slate-500">
                  <thead className="bg-slate-50 text-xs text-slate-700 uppercase">
                    <tr>
                      <th className="px-6 py-3">Class Name</th>
                      <th className="px-6 py-3">Arms/Streams</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Subjects Assigned</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredClasses.map((cls) => (
                      <tr key={cls.id} className="hover:bg-slate-50/55 transition-colors">
                        <td className="px-6 py-4 font-semibold text-slate-900">{cls.name}</td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1">
                            {cls.arms.length > 0 ? cls.arms.map(arm => (
                              <span key={arm} className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-semibold border border-blue-100">
                                {arm}
                              </span>
                            )) : <span className="text-slate-400 italic">None</span>}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <Badge variant={cls.status === 'active' ? "default" : "secondary"}>
                            {cls.status.toUpperCase()}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 font-semibold text-slate-700">
                          {cls.subject_ids ? cls.subject_ids.length : 0} Subjects
                        </td>
                        <td className="px-6 py-4 text-right flex justify-end gap-2">
                          {cls.status === 'active' ? (
                            <>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => {
                                  setAssigningClass(cls);
                                  setAssignedSubjectIds(cls.subject_ids || []);
                                  setShowAssignModal(true);
                                }}
                                className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 font-semibold"
                              >
                                Assign Subjects
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => {
                                  setSelectedClass(cls);
                                  setClassForm({
                                    name: cls.name
                                  });
                                  setClassArms(cls.arms.length > 0 ? cls.arms : [""]);
                                  setShowClassModal(true);
                                }}
                                className="text-slate-600 hover:text-slate-900"
                              >
                                Edit
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => handleArchiveClass(cls.id)}
                                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                              >
                                Archive
                              </Button>
                            </>
                          ) : (
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => handleRestoreClass(cls.id)}
                              className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                            >
                              Restore
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredClasses.length === 0 && (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-slate-400">
                          No classes found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

        {activeTab === "subjects" && (
          <Card className="shadow-md border-slate-100 overflow-hidden">
            <CardHeader className="bg-slate-50/50 border-b border-slate-100">
              <CardTitle>Subjects</CardTitle>
              <CardDescription>Setup subject curriculum names.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-slate-500">
                  <thead className="bg-slate-50 text-xs text-slate-700 uppercase">
                    <tr>
                      <th className="px-6 py-3">Subject Name</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredSubjects.map((sub) => (
                      <tr key={sub.id} className="hover:bg-slate-50/55 transition-colors">
                        <td className="px-6 py-4 font-semibold text-slate-900">{sub.name}</td>
                        <td className="px-6 py-4">
                          <Badge variant={sub.status === 'active' ? "default" : "secondary"}>
                            {sub.status.toUpperCase()}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 text-right flex justify-end gap-2">
                          {sub.status === 'active' ? (
                            <>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => {
                                  setSelectedSubject(sub);
                                  setSubjectForm({
                                    name: sub.name
                                  });
                                  setShowSubjectModal(true);
                                }}
                                className="text-slate-600 hover:text-slate-900"
                              >
                                Edit
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => handleArchiveSubject(sub.id)}
                                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                              >
                                Archive
                              </Button>
                            </>
                          ) : (
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => handleRestoreSubject(sub.id)}
                              className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                            >
                              Restore
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredSubjects.length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-slate-400">
                          No subjects found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── SESSIONS MODAL ── */}
        <Dialog open={showSessionModal} onOpenChange={setShowSessionModal}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{selectedSession ? "Edit Session" : "Create Session"}</DialogTitle>
              <DialogDescription>Setup academic school year start and end timelines.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSessionSubmit} className="space-y-4 py-2">
              <div className="space-y-1">
                <Label htmlFor="session-name">Session Name</Label>
                <Input 
                  id="session-name" 
                  value={sessionForm.name} 
                  onChange={e => setSessionForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. 2026/2027" 
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label htmlFor="session-start">Start Date</Label>
                  <Input 
                    id="session-start" 
                    type="date"
                    value={sessionForm.start_date} 
                    onChange={e => setSessionForm(prev => ({ ...prev, start_date: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="session-end">End Date</Label>
                  <Input 
                    id="session-end" 
                    type="date"
                    value={sessionForm.end_date} 
                    onChange={e => setSessionForm(prev => ({ ...prev, end_date: e.target.value }))}
                  />
                </div>
              </div>
              <DialogFooter className="pt-4 border-t border-slate-100">
                <Button type="button" variant="outline" onClick={() => setShowSessionModal(false)}>Cancel</Button>
                <Button type="submit" disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* ── CLASSES MODAL ── */}
        <Dialog open={showClassModal} onOpenChange={setShowClassModal}>
          <DialogContent className="max-h-[75vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{selectedClass ? "Edit Class" : "Create Class"}</DialogTitle>
              <DialogDescription>Setup school class grades and stream subdivisions.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleClassSubmit} className="space-y-4 py-2">
              <div className="space-y-1">
                <Label htmlFor="class-name">Class Name</Label>
                <Input 
                  id="class-name" 
                  value={classForm.name} 
                  onChange={e => setClassForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. JSS 1" 
                  required
                />
              </div>
              <div className="space-y-3">
                <Label>Arms/Streams</Label>
                <div className="space-y-2">
                  {classArms.map((arm, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Input 
                        value={arm}
                        onChange={e => {
                          const newArms = [...classArms];
                          newArms[idx] = e.target.value;
                          setClassArms(newArms);
                        }}
                        placeholder={`Arm #${idx + 1} Name (e.g. Gold)`}
                      />
                      {classArms.length > 1 && (
                        <Button 
                          type="button" 
                          variant="ghost" 
                          size="icon" 
                          className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 shrink-0"
                          onClick={() => {
                            setClassArms(prev => prev.filter((_, i) => i !== idx));
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                <Button 
                  type="button" 
                  variant="outline" 
                  size="sm" 
                  className="mt-1" 
                  onClick={() => setClassArms(prev => [...prev, ""])}
                >
                  + Add Arm/Stream
                </Button>
                <p className="text-xs text-slate-400 mt-1">Leave empty or clear rows if class has no distinct arms.</p>
              </div>
              <DialogFooter className="pt-4 border-t border-slate-100">
                <Button type="button" variant="outline" onClick={() => setShowClassModal(false)}>Cancel</Button>
                <Button type="submit" disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* ── SUBJECTS MODAL ── */}
        <Dialog open={showSubjectModal} onOpenChange={setShowSubjectModal}>
          <DialogContent className="max-w-lg max-h-[75vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{selectedSubject ? "Edit Subject" : "Create Subjects"}</DialogTitle>
              <DialogDescription>
                {selectedSubject 
                  ? "Update the subject curriculum name." 
                  : "Setup multiple subject curriculum listings."
                }
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubjectSubmit} className="space-y-4 py-2">
              {selectedSubject ? (
                // Edit mode (single)
                <div className="space-y-1">
                  <Label htmlFor="subject-name">Subject Name</Label>
                  <Input 
                    id="subject-name" 
                    value={subjectForm.name} 
                    onChange={e => setSubjectForm({ name: e.target.value })}
                    placeholder="e.g. Mathematics" 
                    required
                  />
                </div>
              ) : (
                // Create mode (multiple rows)
                <div className="space-y-3">
                  <Label>Subject Names</Label>
                  <div className="space-y-2">
                    {subjectRows.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input 
                          value={row}
                          onChange={e => {
                            const newRows = [...subjectRows];
                            newRows[idx] = e.target.value;
                            setSubjectRows(newRows);
                          }}
                          placeholder={`Subject #${idx + 1} Name`}
                          required={idx === 0}
                        />
                        {subjectRows.length > 1 && (
                          <Button 
                            type="button" 
                            variant="ghost" 
                            size="icon" 
                            className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 shrink-0"
                            onClick={() => {
                              setSubjectRows(prev => prev.filter((_, i) => i !== idx));
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                  <Button 
                    type="button" 
                    variant="outline" 
                    size="sm" 
                    className="mt-1" 
                    onClick={() => setSubjectRows(prev => [...prev, ""])}
                  >
                    + Add Subject Row
                  </Button>
                </div>
              )}
              
              <DialogFooter className="pt-4 border-t border-slate-100">
                <Button type="button" variant="outline" onClick={() => setShowSubjectModal(false)}>Cancel</Button>
                <Button type="submit" disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* ── ASSIGN SUBJECTS MODAL ── */}
        <Dialog open={showAssignModal} onOpenChange={setShowAssignModal}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Assign Subjects to {assigningClass?.name}</DialogTitle>
              <DialogDescription>Select which subjects are offered by this class grade.</DialogDescription>
            </DialogHeader>
            
            <div className="max-h-[300px] overflow-y-auto space-y-2 py-4 border-t border-b border-slate-100 my-2">
              {subjects.filter(s => s.status === 'active').map(sub => {
                const checked = assignedSubjectIds.includes(sub.id);
                return (
                  <label key={sub.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                    <input 
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        if (checked) {
                          setAssignedSubjectIds(prev => prev.filter(id => id !== sub.id));
                        } else {
                          setAssignedSubjectIds(prev => [...prev, sub.id]);
                        }
                      }}
                      className="rounded border-slate-300 text-primary focus:ring-primary h-4 w-4"
                    />
                    <div className="text-sm font-medium text-slate-800">
                      {sub.name}
                    </div>
                  </label>
                );
              })}
              {subjects.filter(s => s.status === 'active').length === 0 && (
                <div className="text-center py-6 text-sm text-slate-400">
                  No active subjects found. Create some subjects first!
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowAssignModal(false)}>Cancel</Button>
              <Button type="button" onClick={handleAssignSubjectsSubmit} disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Assignments
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

      </div>
    </DashboardLayout>
  );
}
