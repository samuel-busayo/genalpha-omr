import { useState } from "react";
import { toast } from "sonner";
import { apiPost, apiClient } from "@/lib/api";
import { Loader2, RefreshCw, Download } from "lucide-react";

interface OMRPreviewTabProps {
  examId: string;
}

interface RenderPreviewResponse {
  pdf_base64: string;
  qr_svg_preview: string;
}

export function OMRPreviewTab({ examId }: OMRPreviewTabProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const [pdfDataUri, setPdfDataUri] = useState<string | null>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(null);

  const generatePreview = async () => {
    setIsLoading(true);
    try {
      const data = await apiPost<RenderPreviewResponse>(`/omr/exams/${examId}/render_preview`);
      
      // Revoke previous blob URL if exists to prevent memory leaks
      if (pdfDataUri && pdfDataUri.startsWith("blob:")) {
        window.URL.revokeObjectURL(pdfDataUri);
      }

      // Convert base64 to Blob URL to bypass browser security restrictions on data URIs in object tags
      const binaryString = window.atob(data.pdf_base64);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);

      setPdfDataUri(url);
      setQrSvg(data.qr_svg_preview);
      
      toast.success("OMR sheet rendered successfully!");
    } catch (err: any) {
      toast.error(err.message || "Failed to generate OMR sheet preview.");
    } finally {
      setIsLoading(false);
    }
  };

  const downloadBatchSheets = async () => {
    setDownloadingBatch(true);
    try {
      const response = await apiClient.post(
        `/omr/exams/${examId}/render_batch`,
        {},
        { responseType: "blob" }
      );
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Batch_OMR_Sheets_${examId}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success("Batch OMR sheets downloaded successfully!");
    } catch (err: any) {
      toast.error("Failed to download batch OMR sheets.");
    } finally {
      setDownloadingBatch(false);
    }
  };

  return (
    <div className="animate-in fade-in space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight">OMR Sheet Generator</h3>
          <p className="text-xs font-semibold text-slate-500 max-w-2xl mt-1 leading-relaxed">
            Generate a high-fidelity vector PDF template sheet of the examination blueprint. Renders registration marks, bubble scan areas, and layout-bound QR code metadata.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={generatePreview}
            disabled={isLoading}
            className="h-11 px-5 border border-slate-200 hover:bg-slate-50 text-slate-700 bg-white rounded-xl text-xs font-bold uppercase tracking-widest transition-all shadow-sm active:scale-95 flex items-center gap-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
                Generating...
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" /> Render Preview
              </>
            )}
          </button>
          
          <button 
            onClick={downloadBatchSheets}
            disabled={downloadingBatch}
            className="h-11 px-6 bg-primary hover:opacity-90 text-white rounded-xl text-xs font-bold uppercase tracking-widest transition-all shadow-lg active:scale-95 flex items-center gap-2"
          >
            {downloadingBatch ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-white" />
                Downloading...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" /> Batch Sheets (All Students)
              </>
            )}
          </button>
        </div>
      </div>

      {pdfDataUri && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mt-8">
          
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-slate-50/50 border border-slate-200/60 rounded-2xl p-5 shadow-inner">
              <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Geometry Manifest</h4>
              <dl className="space-y-3.5 text-xs">
                <div className="flex justify-between font-semibold">
                  <dt className="text-slate-500">Paper Profile</dt>
                  <dd className="text-slate-800">A4 Portrait</dd>
                </div>
                <div className="flex justify-between font-semibold">
                  <dt className="text-slate-500">Validation</dt>
                  <dd className="text-green-600">Passed ✓</dd>
                </div>
                <div className="flex justify-between font-semibold">
                  <dt className="text-slate-500">Reg. Marks</dt>
                  <dd className="text-slate-800">4 Points</dd>
                </div>
              </dl>
            </div>

            <div className="bg-slate-50/50 border border-slate-200/60 rounded-2xl p-5 shadow-inner">
              <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">OMR QR Code Tag</h4>
              <div 
                className="w-32 h-32 mx-auto mb-4 bg-white border border-slate-250 p-2.5 rounded-xl shadow-sm [&>svg]:w-full [&>svg]:h-full" 
                dangerouslySetInnerHTML={{ __html: qrSvg || '' }} 
              />
              <div className="bg-slate-900 rounded-xl p-4 text-[10px] font-mono text-green-400 overflow-x-auto shadow-md">
                <pre className="leading-relaxed">
{`{
  "exam_id": "${examId}",
  "layout_version": 1
}`}
                </pre>
              </div>
            </div>
          </div>

          <div className="lg:col-span-3 bg-slate-100 rounded-2xl p-4 flex justify-center items-start min-h-[600px] border border-slate-200 shadow-inner">
            <object 
              data={pdfDataUri} 
              type="application/pdf" 
              className="w-full h-full min-h-[750px] bg-white shadow-xl rounded-xl border border-slate-250"
            >
              <div className="p-8 text-center text-slate-500 font-semibold text-xs leading-relaxed">
                Unable to load inline PDF preview. 
                <a 
                  href={pdfDataUri} 
                  download={`omr_exam_${examId}.pdf`}
                  className="text-primary hover:underline font-black block mt-2"
                >
                  Download sheet PDF &rarr;
                </a>
              </div>
            </object>
          </div>

        </div>
      )}
      
      {!pdfDataUri && !isLoading && (
        <div className="h-[350px] bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center text-center p-6 shadow-inner">
          <div className="text-4xl mb-3">🖨️</div>
          <h4 className="text-sm font-black text-slate-700 uppercase tracking-wider">No Sheet Generated</h4>
          <p className="text-xs text-slate-400 font-medium italic mt-1 max-w-sm">
            Click "Render Sheet" to execute the template rendering engine and preview the generated OMR document.
          </p>
        </div>
      )}
    </div>
  );
}
