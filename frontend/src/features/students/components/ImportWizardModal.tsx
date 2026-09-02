import { useState } from "react";
import { toast } from "sonner";
import { apiPost } from "@/lib/api";
import {
  Upload,
  Download,
  CheckCircle,
  Loader2,
  FileSpreadsheet,
  AlertCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface ImportWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ValidationResult {
  valid: boolean;
  warnings: string[];
  errors: string[];
  data: {
    full_name: string;
    admission_number: string | null;
    class_name: string;
    arm: string | null;
    gender: string | null;
  };
}

interface PreviewResponse {
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  preview: ValidationResult[];
}

export function ImportWizardModal({ isOpen, onClose }: ImportWizardModalProps) {
  const [step, setStep] = useState<"upload" | "validate" | "success">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  
  // Parsed and validated states
  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [rawRows, setRawRows] = useState<any[]>([]);

  if (!isOpen) return null;

  const downloadTemplate = () => {
    const headers = "Full Name,Admission No,Class Name,Arm,Gender";
    const sampleRow = "John Smith,2026/001,JSS 1,Gold,Male";
    const csvContent = "data:text/csv;charset=utf-8," + headers + "\n" + sampleRow;
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "student_import_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.[0]) return;
    const selectedFile = e.target.files[0];
    setFile(selectedFile);
    setLoading(true);

    try {
      const text = await selectedFile.text();
      const lines = text.split(/\r?\n/).filter(line => line.trim() !== "");
      
      if (lines.length <= 1) {
        toast.error("CSV file is empty or missing headers.");
        setLoading(false);
        return;
      }

      const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
      const parsedRows = lines.slice(1).map(line => {
        const values = line.split(",").map(v => v.trim());
        const row: any = {};
        headers.forEach((header, i) => {
          const val = values[i];
          if (header.includes("name")) {
            row.full_name = val || "";
          } else if (header.includes("admission") || header.includes("no")) {
            row.admission_number = val || null;
          } else if (header.includes("class")) {
            row.class_name = val || "";
          } else if (header.includes("arm")) {
            row.arm = val || null;
          } else if (header.includes("gender")) {
            row.gender = val || null;
          }
        });
        return row;
      });

      // Submit parsed rows for validation check
      const validationResult = await apiPost<PreviewResponse>("/students/import/validate", parsedRows);
      setPreviewData(validationResult);
      setRawRows(parsedRows);
      setStep("validate");
    } catch (err: any) {
      toast.error(err.message || "Failed to process CSV file.");
    } finally {
      setLoading(false);
    }
  };

  const handleCommitImport = async () => {
    if (!previewData || previewData.invalid_rows > 0) return;
    setLoading(true);

    try {
      await apiPost("/students/import/commit", rawRows);
      setStep("success");
      toast.success("All student records imported successfully!");
    } catch (err: any) {
      toast.error(err.message || "Commit failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setStep("upload");
    setFile(null);
    setPreviewData(null);
    setRawRows([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={handleClose} />

      <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-4xl relative z-10 flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-8 py-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50 rounded-t-[2rem]">
          <div>
            <h3 className="text-xl font-black text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-primary" /> Import Students
            </h3>
            <div className="flex gap-2 mt-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
              <span className={step === "upload" ? "text-primary" : ""}>1. Upload CSV</span>
              <span>→</span>
              <span className={step === "validate" ? "text-primary" : ""}>2. Validate Rows</span>
              <span>→</span>
              <span className={step === "success" ? "text-primary" : ""}>3. Completed</span>
            </div>
          </div>
          <button onClick={handleClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">
            &times;
          </button>
        </div>

        {/* Modal Panel content */}
        <div className="p-8 flex-1 overflow-y-auto">
          {step === "upload" && (
            <div className="space-y-6 animate-in fade-in">
              <div className="p-5 bg-blue-50/50 border border-blue-100 rounded-2xl flex justify-between items-center gap-4">
                <div>
                  <h4 className="text-sm font-black text-slate-950 uppercase tracking-tight">Need the CSV Template?</h4>
                  <p className="text-xs text-slate-500 mt-1 font-semibold">Ensure columns match: Full Name, Admission No, Class Name, Arm, Gender.</p>
                </div>
                <Button variant="outline" onClick={downloadTemplate} className="h-10 rounded-xl bg-white shadow-sm flex items-center gap-1.5 font-bold border-slate-200">
                  <Download className="h-4 w-4" /> Download
                </Button>
              </div>

              <div className="relative">
                {loading ? (
                  <div className="h-44 border-2 border-dashed border-slate-200 rounded-3xl flex flex-col items-center justify-center gap-3">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Validating files...</span>
                  </div>
                ) : (
                  <label htmlFor="csv-file-upload" className="flex flex-col items-center justify-center w-full h-44 border-2 border-dashed border-slate-200 rounded-3xl cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-all group">
                    <div className="flex flex-col items-center justify-center text-center">
                      <div className="p-3 bg-slate-100 rounded-2xl group-hover:bg-primary/10 group-hover:text-primary transition-colors mb-3">
                        <Upload className="w-5 h-5 text-slate-400 group-hover:text-primary" />
                      </div>
                      <p className="text-sm font-black text-slate-700">Click to upload CSV File</p>
                      <p className="text-[10px] text-slate-400 mt-1 uppercase font-bold tracking-widest">or drag and drop here</p>
                    </div>
                    <input 
                      id="csv-file-upload" 
                      type="file" 
                      className="hidden" 
                      accept=".csv"
                      onChange={handleFileChange}
                    />
                  </label>
                )}
              </div>
            </div>
          )}

          {step === "validate" && previewData && (
            <div className="space-y-6 animate-in fade-in">
              {/* Warnings/Error notifications */}
              {previewData.invalid_rows > 0 ? (
                <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl flex items-start gap-3 text-rose-700">
                  <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-black uppercase tracking-tight">Validation Failed ({previewData.invalid_rows} Errors)</h4>
                    <p className="text-xs font-semibold mt-1 leading-relaxed opacity-90">Please correct the highlighted errors in your CSV file and upload it again before importing.</p>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl flex items-start gap-3 text-emerald-700">
                  <CheckCircle className="h-5 w-5 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-black uppercase tracking-tight">Validation Clean!</h4>
                    <p className="text-xs font-semibold mt-1 opacity-95">All {previewData.valid_rows} rows are formatted correctly and ready for enrollment.</p>
                  </div>
                </div>
              )}

              {/* Data table */}
              <div className="border border-slate-100 rounded-2xl overflow-hidden shadow-sm max-h-60 overflow-y-auto">
                <table className="min-w-full divide-y divide-slate-100 text-sm">
                  <thead className="bg-slate-50/50">
                    <tr>
                      <th className="px-4 py-3 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                      <th className="px-4 py-3 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Full Name</th>
                      <th className="px-4 py-3 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Class Placement</th>
                      <th className="px-4 py-3 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">Messages</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 bg-white">
                    {previewData.preview.map((row, idx) => (
                      <tr key={idx} className={row.valid ? "bg-white" : "bg-rose-50/30"}>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {row.valid ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-600 uppercase tracking-widest bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">Ready</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-black text-rose-600 uppercase tracking-widest bg-rose-50 px-2 py-0.5 rounded-full border border-rose-100">Invalid</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{row.data.full_name}</td>
                        <td className="px-4 py-3 text-slate-600 font-medium">
                          {row.data.class_name} {row.data.arm ? `(${row.data.arm})` : ""}
                        </td>
                        <td className="px-4 py-3">
                          {row.errors.length > 0 ? (
                            <div className="text-xs text-rose-600 font-semibold space-y-0.5">
                              {row.errors.map((e, i) => <p key={i}>• {e}</p>)}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">Formatting check clean</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {step === "success" && previewData && (
            <div className="py-10 text-center animate-in zoom-in-95 duration-500 flex flex-col items-center">
              <div className="h-20 w-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-6 shadow-lg shadow-emerald-50">
                <CheckCircle className="h-10 w-10 animate-bounce" />
              </div>
              <h3 className="text-2xl font-black text-slate-900 tracking-tight uppercase">Import Completed!</h3>
              <p className="text-slate-500 font-semibold mt-1">Successfully enrolled {previewData.valid_rows} students into the central registry database.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-8 py-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center rounded-b-[2rem]">
          {step === "success" ? (
            <Button 
              onClick={handleClose}
              className="ml-auto bg-slate-900 hover:bg-slate-800 text-white font-bold h-11 px-8 rounded-xl"
            >
              Close & Reload
            </Button>
          ) : (
            <>
              <Button 
                variant="outline"
                onClick={step === "validate" ? () => setStep("upload") : handleClose}
                className="h-11 rounded-xl font-bold border-slate-200"
              >
                {step === "validate" ? "Back" : "Cancel"}
              </Button>
              
              <Button 
                disabled={loading || (step === "validate" && previewData?.invalid_rows! > 0) || (step === "upload" && !file)}
                onClick={step === "validate" ? handleCommitImport : () => {}}
                className="bg-primary hover:opacity-90 text-white font-bold h-11 px-8 rounded-xl shadow-lg shadow-primary/10 transition-all flex items-center"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing...
                  </>
                ) : (
                  step === "validate" ? "Commit Import" : "Upload File"
                )}
              </Button>
            </>
          )}
        </div>

      </div>
    </div>
  );
}
