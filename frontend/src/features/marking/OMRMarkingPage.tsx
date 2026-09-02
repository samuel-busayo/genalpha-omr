import { useState, useEffect } from "react";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { apiGet } from "@/lib/api";
import axios from "axios";
import {
  Smartphone,
  QrCode,
  Play,
  CheckCircle,
  FileDown,
  Loader2,
  AlertTriangle,
  Check
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface Exam {
  id: string;
  title: string;
  class_name: string;
  subject_name: string;
  question_count: number;
  status: string;
  class_id: string;
}

interface Student {
  id: string;
  full_name: string;
  omr_id: string;
  class_id: string;
}

interface ResultPackage {
  id: string;
  exam_title: string;
  student_count: number;
  marker_name: string;
  status: string;
  created_at: string;
}

export function OMRMarkingPage() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [results, setResults] = useState<ResultPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingExamId, setSyncingExamId] = useState<string | null>(null);
  const [syncStep, setSyncStep] = useState<number>(0);
  const [syncDetails, setSyncDetails] = useState<string>("");
  const [tenantInfo, setTenantInfo] = useState<any>(() => {
    try {
      const cached = localStorage.getItem("omr_tenant_info");
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });

  const [user] = useState<{ full_name: string; role: string; email: string } | null>(() => {
    try {
      const u = localStorage.getItem("omr_user");
      return u ? JSON.parse(u) : null;
    } catch {
      return null;
    }
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const [tenantData, examsData, studentsData, resultsData] = await Promise.all([
        fetch("/api/v1/auth/tenant-info").then(r => r.ok ? r.json() : null).catch(() => null),
        apiGet<Exam[]>("/exams"),
        apiGet<Student[]>("/students"),
        apiGet<ResultPackage[]>("/results").catch(() => [])
      ]);
      setTenantInfo(tenantData);
      if (tenantData) {
        localStorage.setItem("omr_tenant_info", JSON.stringify(tenantData));
      }
      setExams(examsData);
      setStudents(studentsData);
      setResults(resultsData);
    } catch (err: any) {
      toast.error(err.message || "Failed to load OMR marking data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleDownloadSheet = async (examId: string, examTitle: string) => {
    toast.loading(`Generating PDF sheet package for ${examTitle}...`, { id: "pdf-gen" });
    try {
      // POST render_batch to get PDF
      const token = localStorage.getItem("omr_access_token");
      const res = await axios.post(`/api/v1/omr/exams/${examId}/render_batch`, {}, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob'
      });
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${examTitle.replace(/\s+/g, '_')}_OMR_Sheets.pdf`;
      link.click();
      toast.success("OMR Sheets generated successfully!", { id: "pdf-gen" });
    } catch (err: any) {
      toast.error(err.message || "Failed to generate OMR sheet package.", { id: "pdf-gen" });
    }
  };

  // Helper to compute SHA-256 of string/bytes
  const computeSha256 = async (bytes: Uint8Array): Promise<string> => {
    const hashBuffer = await crypto.subtle.digest("SHA-256", bytes as unknown as BufferSource);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
  };

  const handleSimulateSync = async (exam: Exam) => {
    setSyncingExamId(exam.id);
    setSyncStep(1);
    setSyncDetails("Initializing mobile OMR vision scanner...");

    // Filter students by class if possible, or take a random set
    const examStudents = students.filter(s => s.class_id === exam.class_id);
    const targetStudents = examStudents.length > 0 ? examStudents : students.slice(0, 10);

    if (targetStudents.length === 0) {
      toast.error("Enroll students in this class before running sync simulation.");
      setSyncingExamId(null);
      return;
    }

    // Step-by-step visual animation for premium experience
    setTimeout(async () => {
      setSyncStep(2);
      setSyncDetails("Calibrating timing marks and aligning bounding boxes...");

      setTimeout(async () => {
        setSyncStep(3);
        setSyncDetails(`Analyzing bubble matrices for ${targetStudents.length} student sheets...`);

        setTimeout(async () => {
          setSyncStep(4);
          setSyncDetails("Digitally signing result bundle and transmitting payload...");

          try {
            // Generate mock answers for target students
            const sheets = targetStudents.map(student => {
              const items = Array.from({ length: exam.question_count }, (_, index) => {
                const rand = Math.random();
                let original_value: string | null = "A";
                let corrected_value: string | null = "A";
                let bubble_state = "filled";
                let confidence = 0.92 + Math.random() * 0.08;

                if (rand < 0.05) {
                  original_value = null;
                  corrected_value = null;
                  bubble_state = "empty";
                } else if (rand < 0.08) {
                  original_value = "A,B";
                  corrected_value = null;
                  bubble_state = "double";
                  confidence = 0.45;
                } else {
                  const opt = ["A", "B", "C", "D", "E"][Math.floor(Math.random() * Math.min(5, exam.question_count))];
                  original_value = opt;
                  corrected_value = opt;
                }

                return {
                  question_number: index + 1,
                  original_value,
                  corrected_value,
                  confidence,
                  bubble_state
                };
              });

              return {
                student_id: student.id,
                items
              };
            });

            // Construct package mock bytes
            const encoder = new TextEncoder();
            const packageData = `OMR_SYNC_PACKAGE_EXAM_${exam.id}_ST_${Date.now()}`;
            const packageBytes = encoder.encode(packageData);
            const packageHash = await computeSha256(packageBytes);

            const metadata = {
              exam_id: exam.id,
              manifest_hash: packageHash,
              marker_name: user?.full_name || "Examiner App Sync Simulator",
              device_id: "iPad Pro OMR-Scan v2.1",
              signature: `ed25519-sig-${packageHash.substring(0, 16)}`,
              sheets
            };

            // Build multipart form
            const formData = new FormData();
            const packageBlob = new Blob([packageBytes], { type: "application/octet-stream" });
            formData.append("package", packageBlob, "omr_results.bin");
            formData.append("metadata", JSON.stringify(metadata));

            // Call backend endpoint
            const token = localStorage.getItem("omr_access_token");
            await axios.post("/api/v1/results/packages/ingest", formData, {
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "multipart/form-data"
              }
            });

            setSyncStep(5);
            setSyncDetails("Verification complete. Results synchronized successfully!");
            toast.success(`Synchronized ${targetStudents.length} student results successfully!`);
            fetchData(); // reload
          } catch (err: any) {
            toast.error(err.response?.data?.error?.message || err.message || "Sync simulation failed.");
            setSyncingExamId(null);
          }
        }, 1200);
      }, 1200);
    }, 1200);
  };

  const getSyncStatus = (examId: string) => {
    const pkg = results.find(r => r.exam_title === exams.find(e => e.id === examId)?.title);
    if (!pkg) return { label: "Pending Scan", color: "bg-slate-100 text-slate-500 border-slate-200" };
    return {
      label: `Synced (${pkg.student_count} scripts)`,
      color: "bg-emerald-100 text-emerald-800 border-emerald-200 font-bold"
    };
  };

  return (
    <DashboardLayout>
      <div className="space-y-8 animate-in fade-in duration-500 pb-10 text-slate-800">
        
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-3xl font-black tracking-tight text-slate-900">OMR Marking Center</h2>
            <p className="text-slate-500 mt-1 font-medium italic">Track assigned exam sheets, download print-ready PDFs, and synchronize scan packages from the mobile application.</p>
          </div>
        </div>

        {/* Info section & Mobile App Download */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Action flow instructions */}
          <div className="lg:col-span-2 bg-white rounded-[2rem] border border-slate-100 p-8 shadow-sm space-y-6 flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight mb-4">Examiner Workflow</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                  { step: "01", title: "Print Answer Sheets", desc: "Select an exam from the list below and download the pre-generated batch PDF sheets containing QR code identifiers." },
                  { step: "02", title: "Scan via Mobile App", desc: "Open the GenAlpha OMR Mobile app, point your camera at the completed exam sheets, and check automatically processed bubbles." },
                  { step: "03", title: "Instant Portal Sync", desc: "Tap 'Sync' on your device to immediately upload results. They will reflect instantly under the Results Menu for approval." }
                ].map(w => (
                  <div key={w.step} className="space-y-2.5 relative">
                    <div className="text-3xl font-black text-amber-500/20">{w.step}</div>
                    <h4 className="font-bold text-sm text-slate-800">{w.title}</h4>
                    <p className="text-xs text-slate-400 font-semibold leading-relaxed">{w.desc}</p>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="bg-amber-50/40 border border-amber-100 rounded-2xl p-4 flex gap-3.5 items-start">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs">
                <span className="font-black text-amber-900 uppercase block tracking-wider mb-1">Scanning Guidelines</span>
                <span className="text-amber-800 font-semibold leading-relaxed block">Make sure all black boundary lines, corner anchor boxes, and timing marks are fully visible within the camera frame during mobile scanning.</span>
              </div>
            </div>
          </div>

          {/* App download details */}
          <div 
            className="text-white rounded-[2rem] p-8 shadow-xl relative overflow-hidden flex flex-col justify-between"
            style={{ backgroundColor: tenantInfo?.theme_primary || '#0f172a' }}
          >
            <div className="absolute top-0 right-0 w-36 h-36 bg-primary/20 rounded-full blur-3xl -mr-12 -mt-12" />
            
            <div className="space-y-4">
              <div className="h-10 w-10 bg-white/10 rounded-xl flex items-center justify-center border border-white/10">
                <Smartphone className="h-5 w-5 text-amber-500" />
              </div>
              <div>
                <h3 className="text-lg font-black tracking-tight uppercase">OMR Mobile Companion</h3>
                <p className="text-xs text-slate-300 font-bold mt-1">Scan, verify, and ingest answer sheets instantly from Android or iOS devices.</p>
              </div>
            </div>

            {/* Mock Store Buttons and QR Code */}
            <div className="grid grid-cols-2 gap-4 items-center mt-6">
              <div className="space-y-2">
                <button className="w-full bg-white/10 hover:bg-white/15 border border-white/10 rounded-xl p-2.5 text-[10px] font-black uppercase text-left tracking-wider transition-all flex items-center gap-2">
                  <span>🤖 Play Store</span>
                </button>
                <button className="w-full bg-white/10 hover:bg-white/15 border border-white/10 rounded-xl p-2.5 text-[10px] font-black uppercase text-left tracking-wider transition-all flex items-center gap-2">
                  <span>🍎 App Store</span>
                </button>
              </div>
              <div className="bg-white p-2.5 rounded-2xl w-24 h-24 mx-auto flex items-center justify-center shrink-0 border border-white/10 shadow-lg">
                <QrCode className="h-full w-full text-slate-900" />
              </div>
            </div>

            <div className="text-[10px] text-slate-400 font-bold text-center mt-4">
              Requires iOS 15+ or Android 9.0+
            </div>
          </div>

        </div>

        {/* Assigned Exams Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest">Assigned Exam Packages</h3>
          </div>

          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-2">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Loading assigned exam roster...</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100">
                <thead className="bg-slate-50/50">
                  <tr className="border-b border-slate-100">
                    <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Exam Code & Title</th>
                    <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Target Class</th>
                    <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Subject</th>
                    <th className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">OMR Template</th>
                    <th className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">Sync Status</th>
                    <th className="px-6 py-4 text-right"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 bg-white">
                  {exams.map(exam => {
                    const status = getSyncStatus(exam.id);
                    const isSyncingThis = syncingExamId === exam.id;
                    return (
                      <tr key={exam.id} className="transition-colors hover:bg-slate-50/50">
                        <td className="px-6 py-4">
                          <span className="text-sm font-black text-slate-900 block">{exam.title}</span>
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Q-Count: {exam.question_count} items</span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-600">{exam.class_name}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-600">{exam.subject_name}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <button
                            onClick={() => handleDownloadSheet(exam.id, exam.title)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-600 hover:bg-primary hover:text-white rounded-xl text-xs font-bold border border-slate-200/50 shadow-sm transition-all"
                            title="Download answer sheet batch PDF"
                          >
                            <FileDown className="h-3.5 w-3.5" /> Sheet PDF
                          </button>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] uppercase tracking-widest border border-slate-200 ${status.color}`}>
                            {status.label}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                          {isSyncingThis ? (
                            <div className="h-10 px-4 flex items-center justify-center gap-2 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl text-xs font-black uppercase tracking-wider shrink-0 w-44 shadow-inner">
                              <Loader2 className="h-4.5 w-4.5 animate-spin" /> Syncing...
                            </div>
                          ) : (
                            <button
                              onClick={() => handleSimulateSync(exam)}
                              disabled={syncingExamId !== null}
                              className="h-10 px-4 bg-primary hover:opacity-90 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all inline-flex items-center gap-1.5 shadow-md disabled:opacity-50 disabled:cursor-not-allowed w-44 justify-center"
                            >
                              <Play className="h-3.5 w-3.5" /> Simulate Sync
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {exams.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-16 text-center">
                        <div className="h-16 w-16 bg-slate-50 border border-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4 text-2xl shadow-inner">
                          📂
                        </div>
                        <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">No Exams Available</h3>
                        <p className="mt-1 text-xs text-slate-400 font-semibold italic">Exams assigned to your class will appear here for grading.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Sync Progress Overlay Dialog */}
        {syncingExamId !== null && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-slate-900 text-white rounded-[2rem] border border-slate-800 shadow-2xl p-8 max-w-md w-full space-y-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-2xl -mr-12 -mt-12" />
              
              <div className="text-center space-y-2">
                <h3 className="text-lg font-black tracking-tight uppercase">Mobile Sync Pipeline</h3>
                <p className="text-xs text-slate-400 font-bold">Simulating mobile device scanning and ingestion</p>
              </div>

              {/* Progress visual */}
              <div className="space-y-4">
                {[
                  { step: 1, label: "Initializing vision hardware" },
                  { step: 2, label: "Calibrating timing layout" },
                  { step: 3, label: "Grading OMR matrices" },
                  { step: 4, label: "Digital signature verification" },
                  { step: 5, label: "Payload synced successfully" }
                ].map(item => {
                  const isActive = syncStep === item.step;
                  const isDone = syncStep > item.step;
                  return (
                    <div key={item.step} className="flex items-center gap-3">
                      <div className={`h-6 w-6 rounded-full border flex items-center justify-center shrink-0 transition-all text-xs font-black ${
                        isDone 
                          ? "bg-emerald-600 border-emerald-500 text-white" 
                          : isActive 
                            ? "bg-amber-500 border-amber-400 text-slate-900 animate-pulse" 
                            : "border-slate-800 text-slate-500 bg-slate-900/50"
                      }`}>
                        {isDone ? <Check className="h-3 w-3" /> : item.step}
                      </div>
                      <span className={`text-xs font-bold transition-colors ${
                        isDone ? "text-slate-400" : isActive ? "text-amber-400" : "text-slate-600"
                      }`}>
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 text-center text-xs font-bold text-slate-400">
                {syncDetails}
              </div>

              {syncStep === 5 && (
                <Button
                  onClick={() => setSyncingExamId(null)}
                  className="w-full h-11 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950/20"
                >
                  <CheckCircle className="h-4.5 w-4.5" /> Close Pipeline
                </Button>
              )}
            </div>
          </div>
        )}

      </div>
    </DashboardLayout>
  );
}
