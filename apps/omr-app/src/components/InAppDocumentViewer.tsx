import { useEffect, useState } from "react";
import {
    CheckCircle2,
    Download,
    FileText,
    Globe,
    Loader2,
    Printer,
    X,
} from "lucide-react";
import { getRuntimePlatformSync } from "../lib/runtimePlatform";
import {
    IN_APP_WEB_FALLBACK_EVENT,
    openUrlInExternalBrowser,
    saveDocumentInSuite,
    type WebFallbackModalRequest,
} from "../lib/inAppBrowser";
import type { OmrSheetCandidate } from "../lib/omrPdfExport";
import {
    OmrSheetPreview,
    type OmrSheetPreviewExam,
    type OmrSheetPreviewSchoolInfo,
} from "./OmrSheetPreview";

export interface InAppPdfPreviewPayload {
    title: string;
    subtitle?: string;
    filename: string;
    pdfBlob: Blob;
    summaryRows?: Array<{ label: string; value: string }>;
    sheetPreview?: {
        exam: OmrSheetPreviewExam;
        schoolName: string;
        schoolInfo: OmrSheetPreviewSchoolInfo;
        candidates?: Array<OmrSheetCandidate & { id?: string }>;
    };
}

interface InAppDocumentViewerProps {
    document: InAppPdfPreviewPayload | null;
    onClose: () => void;
}

export function InAppDocumentViewer({ document, onClose }: InAppDocumentViewerProps) {
    const [blobUrl, setBlobUrl] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [savedPath, setSavedPath] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const platform = getRuntimePlatformSync();
    const isDesktop = platform === "windows" || platform === "macos" || platform === "linux" || platform === "web";

    useEffect(() => {
        setSavedPath(null);
        setSaveError(null);
        if (!document) {
            setBlobUrl(null);
            return;
        }
        const url = URL.createObjectURL(document.pdfBlob);
        setBlobUrl(url);
        return () => {
            URL.revokeObjectURL(url);
        };
    }, [document]);

    if (!document) return null;

    const handleSave = async () => {
        setIsSaving(true);
        setSaveError(null);
        try {
            const res = await saveDocumentInSuite({
                filename: document.filename,
                mimeType: "application/pdf",
                blob: document.pdfBlob,
            });
            setSavedPath(res.path);
        } catch (err: any) {
            setSaveError(err?.message || "Could not save file in suite.");
        } finally {
            setIsSaving(false);
        }
    };

    const handlePrint = () => {
        if (!blobUrl) return;
        const iframe = window.document.getElementById(
            "genalpha-inapp-pdf-frame"
        ) as HTMLIFrameElement | null;
        if (iframe?.contentWindow) {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
        } else {
            window.print();
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-5 safe-area-pt safe-area-pb">
            <div className="w-full max-w-4xl max-h-[88dvh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-slate-900 text-white shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
                            <FileText className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-extrabold truncate">{document.title}</h3>
                            {document.subtitle && (
                                <p className="text-[11px] text-slate-300 truncate">{document.subtitle}</p>
                            )}
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {isDesktop && blobUrl && (
                            <button
                                type="button"
                                onClick={handlePrint}
                                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-bold text-white transition"
                            >
                                <Printer className="h-3.5 w-3.5" />
                                Print
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={isSaving}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 px-3.5 py-1.5 text-xs font-black transition disabled:opacity-60"
                        >
                            {isSaving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Download className="h-3.5 w-3.5" />
                            )}
                            {savedPath ? "Save Again" : "Save PDF"}
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg bg-white/10 hover:bg-white/20 p-1.5 text-white transition"
                            aria-label="Close document preview"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {savedPath && (
                    <div className="px-4 sm:px-6 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center gap-2 text-xs font-semibold text-emerald-800 shrink-0">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span className="truncate">Saved inside suite to: {savedPath}</span>
                    </div>
                )}

                {saveError && (
                    <div className="px-4 sm:px-6 py-2.5 bg-rose-50 border-b border-rose-200 text-xs font-semibold text-rose-700 shrink-0">
                        {saveError}
                    </div>
                )}

                <div className="flex-1 min-h-0 overflow-y-auto bg-slate-100 flex flex-col">
                    {document.summaryRows && document.summaryRows.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 sm:p-4 bg-white border-b border-slate-200 shrink-0">
                            {document.summaryRows.map((row) => (
                                <div key={row.label} className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-100">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                        {row.label}
                                    </p>
                                    <p className="text-xs font-extrabold text-slate-800 truncate">
                                        {row.value}
                                    </p>
                                </div>
                            ))}
                        </div>
                    )}

                    {document.sheetPreview && !isDesktop ? (
                        <div className="p-2 sm:p-5 space-y-3 sm:space-y-4">
                            <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                <p className="text-xs text-slate-600">
                                    Tap <strong>Save PDF</strong> above to export this print-ready A4 OMR sheet directly to{" "}
                                    <span className="font-mono font-bold">Downloads/GenAlphaOMR/</span>.
                                </p>
                                <button
                                    type="button"
                                    onClick={handleSave}
                                    disabled={isSaving}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-black text-white shadow-sm shrink-0"
                                >
                                    {isSaving ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                        <Download className="h-3.5 w-3.5" />
                                    )}
                                    Save PDF
                                </button>
                            </div>
                            <OmrSheetPreview
                                exam={document.sheetPreview.exam}
                                schoolName={document.sheetPreview.schoolName}
                                schoolInfo={document.sheetPreview.schoolInfo}
                                candidates={document.sheetPreview.candidates}
                            />
                        </div>
                    ) : isDesktop && blobUrl ? (
                        <iframe
                            id="genalpha-inapp-pdf-frame"
                            src={blobUrl}
                            title={document.title}
                            className="w-full flex-1 min-h-[460px] border-0 bg-slate-200"
                        />
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 text-center space-y-4">
                            <div className="h-16 w-16 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center border border-indigo-200">
                                <FileText className="h-8 w-8" />
                            </div>
                            <div className="space-y-1.5 max-w-md">
                                <h4 className="text-base font-extrabold text-slate-900">
                                    OMR Sheet Ready: {document.filename}
                                </h4>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                    Tap <strong>Save PDF</strong> above to export this print-ready A4 OMR sheet directly to your device Downloads folder (<span className="font-mono">Downloads/GenAlphaOMR/</span>) without leaving the app.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleSave}
                                disabled={isSaving}
                                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-xs font-black text-white shadow-lg"
                            >
                                {isSaving ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Download className="h-4 w-4" />
                                )}
                                Save to Downloads/GenAlphaOMR
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

/**
 * Fallback built-in portal web viewer overlay when running outside Tauri native windows
 * (e.g., plain browser Vite preview). Native Desktop & Android open dedicated WebView windows.
 */
export function InAppWebFallbackHost() {
    const [request, setRequest] = useState<WebFallbackModalRequest | null>(null);

    useEffect(() => {
        const handler = (ev: Event) => {
            const detail = (ev as CustomEvent<WebFallbackModalRequest>).detail;
            if (detail?.url) setRequest(detail);
        };
        window.addEventListener(IN_APP_WEB_FALLBACK_EVENT, handler);
        return () => window.removeEventListener(IN_APP_WEB_FALLBACK_EVENT, handler);
    }, []);

    if (!request) return null;

    return (
        <div className="fixed inset-0 z-50 flex flex-col bg-white">
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-900 text-white border-b border-slate-700">
                <div className="flex items-center gap-2.5 min-w-0">
                    <Globe className="h-4 w-4 text-amber-400 shrink-0" />
                    <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">{request.title}</p>
                        <p className="text-[10px] text-slate-300 truncate">{request.url}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => openUrlInExternalBrowser(request.url).catch(() => { })}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 px-3 py-1.5 text-xs font-black transition"
                    >
                        <Globe className="h-3.5 w-3.5" /> Open External
                    </button>
                    <button
                        type="button"
                        onClick={() => setRequest(null)}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-bold"
                    >
                        <X className="h-3.5 w-3.5" /> Close
                    </button>
                </div>
            </div>
            <iframe
                src={request.url}
                title={request.title}
                className="flex-1 w-full border-0 bg-slate-50"
            />
        </div>
    );
}
