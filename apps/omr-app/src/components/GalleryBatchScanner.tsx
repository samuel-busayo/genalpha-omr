import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    Crop,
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
import type { OmrEnhanceMode, SheetCorners } from "../lib/omr/VisionGeometryEngine";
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
import { CropSourceFrame, OmrCornerCropModal } from "./OmrCornerCropModal";
import { ScanReviewModal } from "./ScanReviewModal";

type ItemStatus = "waiting" | "reading" | "saved" | "check" | "wrong" | "failed";

interface BatchItem {
    id: number;
    name: string;
    status: ItemStatus;
    message?: string;
    studentName?: string;
    scan?: ProcessedOmrSheetResult;
    lastCorners?: SheetCorners | null;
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
    const [croppingTarget, setCroppingTarget] = useState<{
        itemId: number;
        name: string;
        frame: CropSourceFrame;
        initialCorners?: SheetCorners | null;
        subtitle?: string;
    } | null>(null);
    const [reprocessingCrop, setReprocessingCrop] = useState(false);

    const workerRef = useRef<Worker | null>(null);
    const nextMsgIdRef = useRef(1);
    const pendingRef = useRef<
        Map<number, { resolve: (r: VisionWorkerResponse) => void; reject: (e: Error) => void }>
    >(new Map());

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

    const processFrameInWorker = useCallback(
        (
            frame: { buffer: Uint8ClampedArray; width: number; height: number },
            opts?: { manualCorners?: SheetCorners; enhanceMode?: OmrEnhanceMode }
        ) =>
            new Promise<VisionWorkerResponse>((resolve, reject) => {
                const worker = workerRef.current;
                if (!worker) {
                    reject(new Error("Vision scanner is not running."));
                    return;
                }
                const id = nextMsgIdRef.current++;
                pendingRef.current.set(id, { resolve, reject });
                const req: VisionWorkerRequest = {
                    id,
                    type: "PROCESS_SHEET",
                    buffer: frame.buffer.buffer as ArrayBuffer,
                    width: frame.width,
                    height: frame.height,
                    expectedExam,
                    forceProcess: true,
                    ...(opts?.manualCorners ? { manualCorners: opts.manualCorners } : {}),
                    ...(opts?.enhanceMode ? { enhanceMode: opts.enhanceMode } : {}),
                };
                worker.postMessage(req, [frame.buffer.buffer as ArrayBuffer]);
            }),
        [expectedExam]
    );

    const openCropForItem = useCallback(
        async (itemId: number, initialCorners?: SheetCorners | null, subtitle?: string) => {
            const file = files[itemId];
            if (!file) return;
            try {
                const decoded = await decodeImageFileToFrame(file, 2200);
                setCroppingTarget({
                    itemId,
                    name: file.name || `Photo ${itemId + 1}`,
                    frame: {
                        rgba: decoded.buffer,
                        width: decoded.width,
                        height: decoded.height,
                    },
                    initialCorners: initialCorners || null,
                    subtitle:
                        subtitle ||
                        "Place each green circle on the 4 black corner boxes, pick an enhancement filter, and tap Dewarp & Grade.",
                });
            } catch (err: any) {
                patchItem(itemId, {
                    status: "failed",
                    message: err?.message || "Could not open image for cropping.",
                });
            }
        },
        [files, patchItem]
    );

    useEffect(() => {
        cancelledRef.current = false;
        const worker = new Worker(new URL("../workers/omrVisionWorker.ts", import.meta.url), {
            type: "module",
        });
        workerRef.current = worker;

        worker.onmessage = (event: MessageEvent<VisionWorkerResponse>) => {
            const p = pendingRef.current.get(event.data.id);
            if (p) {
                pendingRef.current.delete(event.data.id);
                p.resolve(event.data);
            }
        };
        worker.onerror = (err) => {
            for (const p of pendingRef.current.values()) {
                p.reject(new Error(err.message || "The scanner stopped working."));
            }
            pendingRef.current.clear();
        };

        const seenStudentIds = seenStudentIdsRef.current;

        (async () => {
            for (let i = 0; i < files.length; i++) {
                if (cancelledRef.current) return;
                patchItem(i, { status: "reading" });
                try {
                    const frame = await decodeImageFileToFrame(files[i]!, 2200);
                    // Preserve a backup copy only on single-photo upload so failed corner lock / QR can open crop immediately
                    const singleBackup = isSingle ? new Uint8ClampedArray(frame.buffer) : null;
                    const res = await processFrameInWorker(frame);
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
                        patchItem(i, {
                            status: "failed",
                            message: res.payload.reason,
                            lastCorners: res.payload.corners,
                        });
                        if (isSingle && singleBackup) {
                            setCroppingTarget({
                                itemId: i,
                                name: files[i]?.name || "Photo 1",
                                frame: {
                                    rgba: singleBackup,
                                    width: frame.width,
                                    height: frame.height,
                                },
                                initialCorners: res.payload.corners,
                                subtitle:
                                    "Auto-lock couldn't find all 4 boxes — drag each green circle onto the 4 black corner boxes.",
                            });
                        }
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
                            lastCorners: scan.corners,
                        });
                        if (isSingle) {
                            if (scan.sheetMismatchKind === "MISSING_SHEET_CODE" && singleBackup) {
                                setCroppingTarget({
                                    itemId: i,
                                    name: files[i]?.name || "Photo 1",
                                    frame: {
                                        rgba: singleBackup,
                                        width: frame.width,
                                        height: frame.height,
                                    },
                                    initialCorners: scan.corners,
                                    subtitle:
                                        "Sheet QR code was not readable — verify the 4 corner boxes, rotate if sideways, or try No Shadow / High Contrast.",
                                });
                            } else {
                                setReviewingId(i);
                            }
                        }
                        continue;
                    }

                    if (isSingle) {
                        patchItem(i, {
                            status: "check",
                            message: `Ready for ${decision.studentName}. Please check and save.`,
                            studentName: decision.studentName,
                            scan,
                            lastCorners: scan.corners,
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
                            lastCorners: scan.corners,
                        });
                    } catch (err: any) {
                        patchItem(i, {
                            status: "failed",
                            message: err?.message || "Could not save this sheet.",
                            lastCorners: scan.corners,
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
            workerRef.current = null;
        };
        // The photos are chosen once; this screen is opened fresh for each upload.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleConfirmManualCrop = async (res: {
        frame: CropSourceFrame;
        corners: SheetCorners;
        enhanceMode: OmrEnhanceMode;
    }) => {
        if (!croppingTarget || reprocessingCrop) return;
        const targetId = croppingTarget.itemId;
        setReprocessingCrop(true);
        patchItem(targetId, { status: "reading", message: "Re-grading with adjusted corners..." });
        try {
            const copy = new Uint8ClampedArray(res.frame.rgba);
            const workerRes = await processFrameInWorker(
                { buffer: copy, width: res.frame.width, height: res.frame.height },
                { manualCorners: res.corners, enhanceMode: res.enhanceMode }
            );
            if (workerRes.type !== "PROCESS_RESULT" || !workerRes.payload.ok) {
                const errMsg =
                    workerRes.type === "ERROR"
                        ? workerRes.error
                        : workerRes.type === "PROCESS_RESULT" && !workerRes.payload.ok
                            ? workerRes.payload.reason
                            : "Could not read sheet with adjusted corners.";
                patchItem(targetId, {
                    status: "failed",
                    message: errMsg,
                    lastCorners: res.corners,
                });
                setCroppingTarget(null);
                return;
            }

            const scan = workerRes.payload;
            const decision = classifyScanForBatch(
                scan,
                exam,
                existingRef.current,
                seenStudentIdsRef.current,
                rejectedSheets
            );

            if (decision.kind === "review") {
                patchItem(targetId, {
                    status: decision.wrongSheet ? "wrong" : "check",
                    message: decision.reason,
                    scan,
                    lastCorners: scan.corners,
                });
            } else {
                patchItem(targetId, {
                    status: "check",
                    studentName: decision.studentName,
                    message: `Ready for ${decision.studentName}. Please check and save.`,
                    scan,
                    lastCorners: scan.corners,
                });
            }
            setCroppingTarget(null);
            setReviewingId(targetId);
        } catch (err: any) {
            patchItem(targetId, {
                status: "failed",
                message: err?.message || "Failed to re-grade cropped photo.",
            });
            setCroppingTarget(null);
        } finally {
            setReprocessingCrop(false);
        }
    };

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
                    className={`max-w-5xl mx-auto w-full grid gap-2.5 ${
                        isSingle ? "grid-cols-1 max-w-2xl" : "grid-cols-1 md:grid-cols-2"
                    }`}
                >
                    {items.map((it) => (
                        <div
                            key={it.id}
                            className={`rounded-2xl border p-3 flex items-start gap-3 bg-white ${
                                it.status === "saved"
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
                            <div className="flex items-center gap-1.5 shrink-0">
                                {(it.status === "failed" ||
                                    it.status === "wrong" ||
                                    it.status === "check") && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            openCropForItem(
                                                it.id,
                                                it.lastCorners,
                                                it.status === "failed"
                                                    ? "Align the 4 green circles on the 4 black corner boxes, rotate if needed, and tap Dewarp & Grade."
                                                    : "Adjust the 4 corners or enhancement filter (No Shadow / High Contrast) and re-grade."
                                            )
                                        }
                                        className="h-8 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-black flex items-center gap-1"
                                        title="Adjust 4 corners, rotate, or apply shadow filter"
                                    >
                                        <Crop className="h-3.5 w-3.5" />
                                        <span>{it.status === "failed" ? "Crop & Fix" : "Crop"}</span>
                                    </button>
                                )}
                                {it.scan && (it.status === "check" || it.status === "wrong") && (
                                    <button
                                        type="button"
                                        onClick={() => setReviewingId(it.id)}
                                        className="h-8 px-3 rounded-lg bg-primary text-white text-[11px] font-black flex items-center gap-1"
                                    >
                                        <Eye className="h-3.5 w-3.5" />
                                        {it.status === "wrong" ? "View" : "Check"}
                                    </button>
                                )}
                            </div>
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
                    onAdjustCorners={() => {
                        const targetId = reviewingItem.id;
                        const lastCorners = reviewingItem.scan?.corners || reviewingItem.lastCorners;
                        setReviewingId(null);
                        openCropForItem(
                            targetId,
                            lastCorners,
                            "Fine-tune the 4 corner boxes or switch enhancement filter, then tap Dewarp & Grade."
                        );
                    }}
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

            {croppingTarget && (
                <OmrCornerCropModal
                    initialFrame={croppingTarget.frame}
                    initialCorners={croppingTarget.initialCorners}
                    title={`Crop & Adjust • ${croppingTarget.name}`}
                    subtitle={croppingTarget.subtitle}
                    busy={reprocessingCrop}
                    onConfirm={handleConfirmManualCrop}
                    onCancel={() => setCroppingTarget(null)}
                />
            )}
        </div>
    );
}
