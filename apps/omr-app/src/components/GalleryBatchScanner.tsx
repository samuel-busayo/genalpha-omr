import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    Eye,
    ImageIcon,
    Loader2,
    X,
    XCircle,
} from "lucide-react";
import type {
    ExpectedExamHint,
    ProcessedOmrSheetResult,
} from "../lib/omr/OmrVisionPipeline";
import type { GradedSheetResult, OmrExamPackage } from "../lib/omr/ScoringEngine";
import {
    SaveSheetParams,
    classifyScanForBatch,
    decodeImageFileToFrame,
} from "../lib/omr/galleryBatch";
import type {
    VisionWorkerRequest,
    VisionWorkerResponse,
} from "../workers/omrVisionWorker";
import { ScanReviewModal } from "./ScanReviewModal";

type ItemStatus = "waiting" | "reading" | "saved" | "check" | "wrong" | "failed";

interface BatchItem {
    id: number;
    name: string;
    status: ItemStatus;
    message?: string;
    studentName?: string;
    scan?: ProcessedOmrSheetResult;
}

interface GalleryBatchScannerProps {
    files: File[];
    exam: OmrExamPackage;
    expectedExam: ExpectedExamHint;
    existingSheets: GradedSheetResult[];
    rejectedSheets?: { examId: string; studentIdentifier: string }[];
    onSaveSheet: (params: SaveSheetParams, scan: ProcessedOmrSheetResult) => Promise<void>;
    /** Called once when the examiner closes this screen. */
    onClose: (savedCount: number) => void;
}

export function GalleryBatchScanner({
    files,
    exam,
    expectedExam,
    existingSheets,
    rejectedSheets = [],
    onSaveSheet,
    onClose,
}: GalleryBatchScannerProps) {
    const isSingle = files.length === 1;
    const [items, setItems] = useState<BatchItem[]>(() =>
        files.map((f, i) => ({ id: i, name: f.name || `Photo ${i + 1}`, status: "waiting" }))
    );
    const [finished, setFinished] = useState(false);
    const [reviewingId, setReviewingId] = useState<number | null>(null);

    const savedCountRef = useRef(0);
    const cancelledRef = useRef(false);
    const seenStudentIdsRef = useRef<Set<string>>(new Set());
    const existingRef = useRef(existingSheets);
    existingRef.current = existingSheets;
    const onSaveRef = useRef(onSaveSheet);
    onSaveRef.current = onSaveSheet;

    const patchItem = useCallback((id: number, patch: Partial<BatchItem>) => {
        setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
    }, []);

    useEffect(() => {
        cancelledRef.current = false;
        const worker = new Worker(new URL("../workers/omrVisionWorker.ts", import.meta.url), {
            type: "module",
        });
        let nextMsgId = 1;
        const pending = new Map<
            number,
            { resolve: (r: VisionWorkerResponse) => void; reject: (e: Error) => void }
        >();

        worker.onmessage = (event: MessageEvent<VisionWorkerResponse>) => {
            const p = pending.get(event.data.id);
            if (p) {
                pending.delete(event.data.id);
                p.resolve(event.data);
            }
        };
        worker.onerror = (err) => {
            for (const p of pending.values()) {
                p.reject(new Error(err.message || "The scanner stopped working."));
            }
            pending.clear();
        };

        const processFrame = (frame: {
            buffer: Uint8ClampedArray;
            width: number;
            height: number;
        }) =>
            new Promise<VisionWorkerResponse>((resolve, reject) => {
                const id = nextMsgId++;
                pending.set(id, { resolve, reject });
                const req: VisionWorkerRequest = {
                    id,
                    type: "PROCESS_SHEET",
                    buffer: frame.buffer.buffer as ArrayBuffer,
                    width: frame.width,
                    height: frame.height,
                    expectedExam,
                    forceProcess: true,
                };
                worker.postMessage(req, [frame.buffer.buffer as ArrayBuffer]);
            });

        const seenStudentIds = seenStudentIdsRef.current;

        (async () => {
            for (let i = 0; i < files.length; i++) {
                if (cancelledRef.current) return;
                patchItem(i, { status: "reading" });
                try {
                    const frame = await decodeImageFileToFrame(files[i]!, 2200);
                    const res = await processFrame(frame);
                    if (cancelledRef.current) return;

                    if (res.type === "ERROR") {
                        patchItem(i, { status: "failed", message: res.error });
                        continue;
                    }
                    if (res.type !== "PROCESS_RESULT") {
                        patchItem(i, { status: "failed", message: "Could not read this photo." });
                        continue;
                    }
                    if (!res.payload.ok) {
                        patchItem(i, { status: "failed", message: res.payload.reason });
                        continue;
                    }

                    const scan = res.payload;
                    const decision = classifyScanForBatch(
                        scan,
                        exam,
                        existingRef.current,
                        seenStudentIds,
                        rejectedSheets
                    );

                    if (decision.kind === "review") {
                        patchItem(i, {
                            status: decision.wrongSheet ? "wrong" : "check",
                            message: decision.reason,
                            scan,
                        });
                        if (isSingle) setReviewingId(i);
                        continue;
                    }

                    if (isSingle) {
                        // One photo: always let the examiner look before saving.
                        patchItem(i, {
                            status: "check",
                            message: `Ready for ${decision.studentName}. Please check and save.`,
                            studentName: decision.studentName,
                            scan,
                        });
                        setReviewingId(i);
                        continue;
                    }

                    try {
                        await onSaveRef.current(
                            {
                                studentId: decision.studentId,
                                studentIdentifier: decision.studentIdentifier,
                                studentName: decision.studentName,
                                ...(decision.sheetBarcode
                                    ? { sheetBarcode: decision.sheetBarcode }
                                    : {}),
                                answers: scan.answers,
                                averageConfidence: scan.averageConfidence,
                                flaggedQuestions: [],
                                isManualOverride: false,
                            },
                            scan
                        );
                        seenStudentIds.add(decision.studentId);
                        savedCountRef.current += 1;
                        patchItem(i, {
                            status: "saved",
                            studentName: decision.studentName,
                            message: undefined,
                        });
                    } catch (err: any) {
                        patchItem(i, {
                            status: "failed",
                            message: err?.message || "Could not save this sheet.",
                        });
                    }
                } catch (err: any) {
                    patchItem(i, {
                        status: "failed",
                        message: err?.message || "Could not read this photo.",
                    });
                }
            }
            if (!cancelledRef.current) setFinished(true);
        })();

        return () => {
            cancelledRef.current = true;
            worker.terminate();
        };
        // The photos are chosen once; this screen is opened fresh for each upload.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const counts = useMemo(() => {
        const c = { saved: 0, check: 0, wrong: 0, failed: 0, done: 0 };
        for (const it of items) {
            if (it.status === "saved") c.saved++;
            else if (it.status === "check") c.check++;
            else if (it.status === "wrong") c.wrong++;
            else if (it.status === "failed") c.failed++;
            if (it.status !== "waiting" && it.status !== "reading") c.done++;
        }
        return c;
    }, [items]);

    const reviewingItem = items.find((it) => it.id === reviewingId && it.scan) || null;
    const needsAttention = counts.check + counts.wrong + counts.failed;

    const handleClose = () => {
        cancelledRef.current = true;
        onClose(savedCountRef.current);
    };

    return (
        <div className="fixed inset-0 z-50 bg-slate-50 text-slate-900 flex flex-col">
            <div className="bg-white border-b border-slate-200 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))]">
                <div className="max-w-5xl mx-auto w-full px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <div className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                            {isSingle ? "Photo Upload" : "Batch Upload"} • {exam.examCode}
                        </div>
                        <div className="text-sm font-black truncate">
                            {finished
                                ? needsAttention === 0
                                    ? "All sheets saved"
                                    : `${counts.saved} saved • ${needsAttention} need a look`
                                : `Reading photo ${Math.min(counts.done + 1, items.length)} of ${items.length}...`}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        aria-label="Close"
                        className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-black flex items-center gap-1.5"
                    >
                        <X className="h-4 w-4" />
                        {finished ? "Done" : "Stop"}
                    </button>
                </div>
            </div>

            <div className="h-1.5 bg-slate-200 shrink-0">
                <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${Math.round((counts.done / Math.max(1, items.length)) * 100)}%` }}
                />
            </div>

            {!isSingle && (
                <div className="max-w-5xl mx-auto w-full grid grid-cols-3 gap-2 px-4 py-3 shrink-0">
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2 text-center">
                        <div className="text-[10px] font-bold uppercase text-emerald-700">Saved</div>
                        <div className="text-lg font-black text-emerald-900">{counts.saved}</div>
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-2 text-center">
                        <div className="text-[10px] font-bold uppercase text-amber-700">Needs Check</div>
                        <div className="text-lg font-black text-amber-900">{counts.check}</div>
                    </div>
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-2 text-center">
                        <div className="text-[10px] font-bold uppercase text-rose-700">
                            Wrong / Failed
                        </div>
                        <div className="text-lg font-black text-rose-900">
                            {counts.wrong + counts.failed}
                        </div>
                    </div>
                </div>
            )}

            <div className="flex-1 overflow-y-auto px-4 pb-6 pt-2">
                <div
                    className={`max-w-5xl mx-auto w-full grid gap-2.5 ${isSingle ? "grid-cols-1 max-w-2xl" : "grid-cols-1 md:grid-cols-2"
                        }`}
                >
                    {items.map((it) => (
                        <div
                            key={it.id}
                            className={`rounded-2xl border p-3 flex items-start gap-3 bg-white ${it.status === "saved"
                                    ? "border-emerald-200"
                                    : it.status === "check"
                                        ? "border-amber-300"
                                        : it.status === "wrong" || it.status === "failed"
                                            ? "border-rose-300"
                                            : "border-slate-200"
                                }`}
                        >
                            <div className="mt-0.5 shrink-0">
                                {it.status === "saved" ? (
                                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                                ) : it.status === "check" ? (
                                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                                ) : it.status === "wrong" || it.status === "failed" ? (
                                    <XCircle className="h-5 w-5 text-rose-600" />
                                ) : it.status === "reading" ? (
                                    <Loader2 className="h-5 w-5 text-primary animate-spin" />
                                ) : (
                                    <Clock className="h-5 w-5 text-slate-400" />
                                )}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 text-xs font-black truncate">
                                    <ImageIcon className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                    <span className="truncate">{it.studentName || it.name}</span>
                                </div>
                                <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                                    {it.status === "waiting" && "Waiting..."}
                                    {it.status === "reading" && "Reading answers..."}
                                    {it.status === "saved" && `Saved • ${it.name}`}
                                    {(it.status === "check" ||
                                        it.status === "wrong" ||
                                        it.status === "failed") &&
                                        (it.message || "Please check this sheet.")}
                                </div>
                            </div>
                            {it.scan && (it.status === "check" || it.status === "wrong") && (
                                <button
                                    type="button"
                                    onClick={() => setReviewingId(it.id)}
                                    className="shrink-0 h-8 px-3 rounded-lg bg-primary text-white text-[11px] font-black flex items-center gap-1"
                                >
                                    <Eye className="h-3.5 w-3.5" />
                                    {it.status === "wrong" ? "View" : "Check"}
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            </div>

            {finished && (
                <div className="bg-white border-t border-slate-200 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                    <div className="max-w-5xl mx-auto w-full px-4 py-3 flex justify-end">
                        <button
                            type="button"
                            onClick={handleClose}
                            className="w-full md:w-56 h-11 rounded-2xl bg-primary text-white text-sm font-black uppercase tracking-wider"
                        >
                            Done
                        </button>
                    </div>
                </div>
            )}

            {reviewingItem?.scan && (
                <ScanReviewModal
                    exam={exam}
                    scanResult={reviewingItem.scan}
                    existingSheets={existingSheets}
                    retakeLabel="Back"
                    onConfirmSave={async (params) => {
                        await onSaveRef.current(params, reviewingItem.scan!);
                        if (params.studentId) {
                            seenStudentIdsRef.current.add(params.studentId);
                        }
                        savedCountRef.current += 1;
                        patchItem(reviewingItem.id, {
                            status: "saved",
                            studentName: params.studentName,
                            message: undefined,
                            scan: undefined,
                        });
                        setReviewingId(null);
                        if (isSingle) {
                            onClose(savedCountRef.current);
                        }
                    }}
                    onRetake={() => setReviewingId(null)}
                    onCancel={() => setReviewingId(null)}
                />
            )}
        </div>
    );
}

