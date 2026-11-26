import { useCallback, useEffect, useRef, useState } from "react";
import {
    Camera,
    Flashlight,
    FlashlightOff,
    ImagePlus,
    RefreshCw,
    ScanLine,
    X,
    ZoomIn,
    AlertCircle,
    CheckCircle2,
    Sparkles,
} from "lucide-react";
import type {
    ExpectedExamHint,
    LiveFrameProbeResult,
    ProcessedOmrSheetResult,
} from "../lib/omr/OmrVisionPipeline";
import type {
    VisionWorkerRequest,
    VisionWorkerResponse,
} from "../workers/omrVisionWorker";

interface ScannerCameraProps {
    expectedExam: ExpectedExamHint;
    autoCaptureEnabled?: boolean;
    onScanComplete: (result: ProcessedOmrSheetResult) => void;
    /** Photos picked from the phone gallery (one or many). */
    onGalleryFiles: (files: File[]) => void;
    onClose: () => void;
}

type WorkerCallPayload =
    | {
        type: "PROBE_FRAME";
        buffer: ArrayBuffer;
        width: number;
        height: number;
    }
    | {
        type: "PROCESS_SHEET";
        buffer: ArrayBuffer;
        width: number;
        height: number;
        expectedExam?: ExpectedExamHint;
        forceProcess?: boolean;
    };

export function ScannerCamera({
    expectedExam,
    autoCaptureEnabled = false,
    onScanComplete,
    onGalleryFiles,
    onClose,
}: ScannerCameraProps) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const workerRef = useRef<Worker | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const pendingCallbacksRef = useRef<
        Map<
            number,
            {
                resolve: (res: VisionWorkerResponse) => void;
                reject: (err: Error) => void;
            }
        >
    >(new Map());
    const nextMsgIdRef = useRef(1);

    const [cameraReady, setCameraReady] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [statusBanner, setStatusBanner] = useState<string>(
        "Fit all 4 black corner boxes inside the frame"
    );
    const [probeState, setProbeState] = useState<LiveFrameProbeResult | null>(null);
    const [torchSupported, setTorchSupported] = useState(false);
    const [torchOn, setTorchOn] = useState(false);
    const [zoomRange, setZoomRange] = useState<{ min: number; max: number } | null>(null);
    const [zoomValue, setZoomValue] = useState(1);
    const [autoMode, setAutoMode] = useState(autoCaptureEnabled);
    const [focusCapabilities, setFocusCapabilities] = useState<{
        hasContinuousAf: boolean;
        hasContinuousAe: boolean;
        hasPointsOfInterest: boolean;
    }>({ hasContinuousAf: false, hasContinuousAe: false, hasPointsOfInterest: false });
    const [tapFocusPoint, setTapFocusPoint] = useState<{ x: number; y: number } | null>(null);
    const focusTimerRef = useRef<number | null>(null);

    const stableFramesRef = useRef(0);
    const processingLockRef = useRef(false);
    const probeTimerRef = useRef<number | null>(null);

    const callWorker = useCallback(
        (req: WorkerCallPayload, transferables: Transferable[] = []) => {
            return new Promise<VisionWorkerResponse>((resolve, reject) => {
                const worker = workerRef.current;
                if (!worker) {
                    reject(new Error("Vision engine not initialized."));
                    return;
                }
                const id = nextMsgIdRef.current++;
                pendingCallbacksRef.current.set(id, { resolve, reject });
                worker.postMessage({ ...req, id } as VisionWorkerRequest, transferables);
            });
        },
        []
    );

    const playWrongSheetBuzz = useCallback(() => {
        try {
            const Ctx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            [280, 185].forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "sawtooth";
                const t0 = ctx.currentTime + idx * 0.16;
                osc.frequency.setValueAtTime(freq, t0);
                gain.gain.setValueAtTime(0.11, t0);
                gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(t0);
                osc.stop(t0 + 0.15);
            });
            setTimeout(() => ctx.close().catch(() => undefined), 420);
        } catch {
            // Audio alert is optional
        }
    }, []);

    const playShutterChime = useCallback(() => {
        try {
            const Ctx =
                window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.08);
            gain.gain.setValueAtTime(0.08, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.15);
            setTimeout(() => ctx.close().catch(() => undefined), 220);
        } catch {
            // Audio chime is purely optional
        }
    }, []);

    const drawOverlayCorners = useCallback((probe: LiveFrameProbeResult | null) => {
        const canvas = overlayCanvasRef.current;
        const video = videoRef.current;
        if (!canvas || !video) return;

        const w = video.videoWidth || 1080;
        const h = video.videoHeight || 1920;
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.clearRect(0, 0, w, h);

        if (!probe?.corners) return;
        const { topLeft, topRight, bottomRight, bottomLeft } = probe.corners;
        const color = probe.readyForAutoCapture ? "#10b981" : "#f59e0b";

        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(4, Math.round(w * 0.005));
        ctx.fillStyle = probe.readyForAutoCapture
            ? "rgba(16, 185, 129, 0.12)"
            : "rgba(245, 158, 11, 0.08)";

        ctx.beginPath();
        ctx.moveTo(topLeft.x, topLeft.y);
        ctx.lineTo(topRight.x, topRight.y);
        ctx.lineTo(bottomRight.x, bottomRight.y);
        ctx.lineTo(bottomLeft.x, bottomLeft.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        for (const pt of [topLeft, topRight, bottomRight, bottomLeft]) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, Math.max(8, Math.round(w * 0.012)), 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();
        }
        ctx.restore();
    }, []);

    const extractScaledRgba = useCallback(
        (
            source: CanvasImageSource,
            srcW: number,
            srcH: number,
            maxDim = 2200
        ): { buffer: Uint8ClampedArray; width: number; height: number } => {
            const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
            const w = Math.max(100, Math.round(srcW * scale));
            const h = Math.max(100, Math.round(srcH * scale));
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (!ctx) throw new Error("Unable to read camera canvas.");
            ctx.drawImage(source, 0, 0, w, h);
            const imageData = ctx.getImageData(0, 0, w, h);
            return {
                buffer: new Uint8ClampedArray(imageData.data),
                width: w,
                height: h,
            };
        },
        []
    );

    const captureHighResStillIfAvailable = useCallback(
        async (videoW: number, videoH: number): Promise<ImageBitmap | null> => {
            const track = streamRef.current?.getVideoTracks()[0];
            const ImageCaptureCtor = (window as any).ImageCapture;
            if (!track || typeof ImageCaptureCtor !== "function") return null;

            try {
                const ic = new ImageCaptureCtor(track);
                const photoBlob = await Promise.race<Blob | null>([
                    ic.takePhoto(),
                    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
                ]);
                if (!photoBlob) return null;
                const bitmap = await createImageBitmap(photoBlob);
                const sameOrientation =
                    bitmap.width >= bitmap.height === (videoW >= videoH);
                const isHigherRes = bitmap.width > videoW || bitmap.height > videoH;
                if (!sameOrientation || !isHigherRes) {
                    bitmap.close();
                    return null;
                }
                return bitmap;
            } catch {
                return null;
            }
        },
        []
    );

    const submitFrameToVisionWorker = useCallback(
        async (
            frame: { buffer: Uint8ClampedArray; width: number; height: number },
            forceProcess: boolean
        ) => {
            const res = await callWorker(
                {
                    type: "PROCESS_SHEET",
                    buffer: frame.buffer.buffer as ArrayBuffer,
                    width: frame.width,
                    height: frame.height,
                    expectedExam,
                    forceProcess,
                },
                [frame.buffer.buffer as ArrayBuffer]
            );

            if (res.type === "ERROR") {
                setStatusBanner(res.error);
                return;
            }
            if (res.type !== "PROCESS_RESULT") return;

            if (!res.payload.ok) {
                stableFramesRef.current = 0;
                setStatusBanner(res.payload.reason);
                return;
            }

            if (res.payload.qrExamMismatch) {
                playWrongSheetBuzz();
            } else {
                playShutterChime();
            }
            onScanComplete(res.payload);
        },
        [callWorker, expectedExam, onScanComplete, playShutterChime, playWrongSheetBuzz]
    );

    const captureAndProcessFrame = useCallback(
        async (forceProcess = false) => {
            const video = videoRef.current;
            if (!video || video.readyState < 2 || processingLockRef.current) return;

            processingLockRef.current = true;
            setIsProcessing(true);
            setStatusBanner("Reading answer sheet...");

            let stillBitmap: ImageBitmap | null = null;
            try {
                const vw = video.videoWidth;
                const vh = video.videoHeight;
                if (forceProcess) {
                    stillBitmap = await captureHighResStillIfAvailable(vw, vh);
                }

                const frame = stillBitmap
                    ? extractScaledRgba(stillBitmap, stillBitmap.width, stillBitmap.height, 2200)
                    : extractScaledRgba(video, vw, vh, 2400);

                await submitFrameToVisionWorker(frame, forceProcess);
            } catch (err: any) {
                setStatusBanner(err?.message || "Failed to analyze OMR frame.");
            } finally {
                if (stillBitmap) {
                    stillBitmap.close();
                }
                processingLockRef.current = false;
                setIsProcessing(false);
            }
        },
        [
            captureHighResStillIfAvailable,
            extractScaledRgba,
            submitFrameToVisionWorker,
        ]
    );

    useEffect(() => {
        const worker = new Worker(
            new URL("../workers/omrVisionWorker.ts", import.meta.url),
            { type: "module" }
        );
        workerRef.current = worker;

        worker.onmessage = (event: MessageEvent<VisionWorkerResponse>) => {
            const msg = event.data;
            const pending = pendingCallbacksRef.current.get(msg.id);
            if (pending) {
                pendingCallbacksRef.current.delete(msg.id);
                pending.resolve(msg);
            }
        };

        worker.onerror = (err) => {
            for (const pending of pendingCallbacksRef.current.values()) {
                pending.reject(new Error(err.message || "Vision worker crashed"));
            }
            pendingCallbacksRef.current.clear();
        };

        let cancelled = false;

        async function startCamera() {
            if (!navigator.mediaDevices?.getUserMedia) {
                setCameraError(
                    "The live camera is not available on this phone. Use 'Upload from Gallery' below to scan sheet photos."
                );
                return;
            }
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        facingMode: { ideal: "environment" },
                        width: { ideal: 2560 },
                        height: { ideal: 1920 },
                    },
                    audio: false,
                });

                if (cancelled) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }

                streamRef.current = stream;
                const track = stream.getVideoTracks()[0];
                if (track && typeof track.getCapabilities === "function") {
                    const caps = track.getCapabilities() as any;
                    if (caps?.torch) setTorchSupported(true);
                    if (caps?.zoom && typeof caps.zoom.min === "number") {
                        setZoomRange({
                            min: caps.zoom.min,
                            max: Math.min(3.5, caps.zoom.max || 3.5),
                        });
                        setZoomValue(caps.zoom.min || 1);
                    }

                    // Configure hardware Auto-Focus and Auto-Exposure when supported by WebView Camera
                    const focusModes: string[] = Array.isArray(caps?.focusMode) ? caps.focusMode : [];
                    const exposureModes: string[] = Array.isArray(caps?.exposureMode)
                        ? caps.exposureMode
                        : [];
                    const hasContinuousAf = focusModes.includes("continuous");
                    const hasContinuousAe = exposureModes.includes("continuous");
                    const hasPointsOfInterest = Boolean(
                        caps?.pointsOfInterest || focusModes.includes("single-shot")
                    );
                    setFocusCapabilities({
                        hasContinuousAf,
                        hasContinuousAe,
                        hasPointsOfInterest,
                    });

                    const adv: Record<string, unknown> = {};
                    if (hasContinuousAf) adv.focusMode = "continuous";
                    if (hasContinuousAe) adv.exposureMode = "continuous";
                    if (Object.keys(adv).length > 0 && typeof track.applyConstraints === "function") {
                        track.applyConstraints({ advanced: [adv as any] }).catch(() => undefined);
                    }
                }

                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    await videoRef.current.play();
                    setCameraReady(true);
                }
            } catch (err: any) {
                setCameraError(
                    err?.message ||
                    "Camera access was denied. Allow the camera, or use 'Upload from Gallery'."
                );
            }
        }

        startCamera();

        return () => {
            cancelled = true;
            if (probeTimerRef.current) {
                window.clearInterval(probeTimerRef.current);
            }
            if (focusTimerRef.current) {
                window.clearTimeout(focusTimerRef.current);
            }
            streamRef.current?.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
            worker.terminate();
            workerRef.current = null;
        };
    }, []);

    // Live frame corner probe loop (runs every 260ms when camera is active)
    useEffect(() => {
        if (!cameraReady || cameraError) return;

        const probeCanvas = document.createElement("canvas");
        let isProbing = false;

        probeTimerRef.current = window.setInterval(async () => {
            const video = videoRef.current;
            if (!video || video.readyState < 2 || processingLockRef.current || isProbing) {
                return;
            }

            isProbing = true;
            try {
                const vw = video.videoWidth;
                const vh = video.videoHeight;
                if (!vw || !vh) return;

                // Probe on ~720px max dim for fast feedback, then map coords back to video size
                const scale = Math.min(1, 720 / Math.max(vw, vh));
                const pw = Math.round(vw * scale);
                const ph = Math.round(vh * scale);
                probeCanvas.width = pw;
                probeCanvas.height = ph;
                const ctx = probeCanvas.getContext("2d", { willReadFrequently: true });
                if (!ctx) return;

                ctx.drawImage(video, 0, 0, pw, ph);
                const img = ctx.getImageData(0, 0, pw, ph);
                const copy = new Uint8ClampedArray(img.data);

                const res = await callWorker(
                    {
                        type: "PROBE_FRAME",
                        buffer: copy.buffer,
                        width: pw,
                        height: ph,
                    },
                    [copy.buffer]
                );

                if (res.type !== "PROBE_RESULT") return;
                const payload = res.payload;
                const invScale = 1 / scale;

                const mappedProbe: LiveFrameProbeResult = payload.corners
                    ? {
                        ...payload,
                        corners: {
                            topLeft: {
                                x: payload.corners.topLeft.x * invScale,
                                y: payload.corners.topLeft.y * invScale,
                            },
                            topRight: {
                                x: payload.corners.topRight.x * invScale,
                                y: payload.corners.topRight.y * invScale,
                            },
                            bottomRight: {
                                x: payload.corners.bottomRight.x * invScale,
                                y: payload.corners.bottomRight.y * invScale,
                            },
                            bottomLeft: {
                                x: payload.corners.bottomLeft.x * invScale,
                                y: payload.corners.bottomLeft.y * invScale,
                            },
                        },
                    }
                    : payload;

                setProbeState(mappedProbe);
                drawOverlayCorners(mappedProbe);

                if (!mappedProbe.lighting.isAcceptable) {
                    setStatusBanner(
                        mappedProbe.lighting.recommendation === "turn_on_torch"
                            ? "Too dark — tap the flashlight button"
                            : "Glare detected — tilt sheet slightly"
                    );
                    stableFramesRef.current = 0;
                } else if (!mappedProbe.corners) {
                    setStatusBanner("Fit all 4 black corner boxes inside the frame");
                    stableFramesRef.current = 0;
                } else if (!mappedProbe.blur.isSharp) {
                    setStatusBanner("4 corners found — hold still for a clear photo");
                    stableFramesRef.current = 0;
                } else if (mappedProbe.readyForAutoCapture) {
                    stableFramesRef.current += 1;
                    setStatusBanner(
                        autoMode
                            ? `Sheet ready (${Math.min(3, stableFramesRef.current)}/3) — taking photo...`
                            : "Sheet looks clear — tap Scan & Grade"
                    );
                    if (autoMode && stableFramesRef.current >= 3) {
                        stableFramesRef.current = 0;
                        await captureAndProcessFrame(false);
                    }
                } else {
                    setStatusBanner("Hold your phone flat directly above the sheet");
                    stableFramesRef.current = 0;
                }
            } catch {
                // Ignore transient probe error
            } finally {
                isProbing = false;
            }
        }, 280);

        return () => {
            if (probeTimerRef.current) {
                window.clearInterval(probeTimerRef.current);
                probeTimerRef.current = null;
            }
        };
    }, [
        autoMode,
        callWorker,
        cameraError,
        cameraReady,
        captureAndProcessFrame,
        drawOverlayCorners,
    ]);

    const toggleTorch = async () => {
        const track = streamRef.current?.getVideoTracks()[0];
        if (!track) return;
        const next = !torchOn;
        try {
            await track.applyConstraints({
                advanced: [{ torch: next } as any],
            });
            setTorchOn(next);
        } catch {
            setStatusBanner("Flashlight control is not supported on this lens.");
        }
    };

    const handleZoomChange = async (value: number) => {
        setZoomValue(value);
        const track = streamRef.current?.getVideoTracks()[0];
        if (!track) return;
        try {
            await track.applyConstraints({
                advanced: [{ zoom: value } as any],
            });
        } catch {
            // Ignore unsupported zoom updates
        }
    };

    const handleTapToFocus = async (e: React.MouseEvent<HTMLDivElement>) => {
        if (!cameraReady || cameraError) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const normX = Math.max(0.05, Math.min(0.95, px / rect.width));
        const normY = Math.max(0.05, Math.min(0.95, py / rect.height));

        setTapFocusPoint({ x: normX * 100, y: normY * 100 });
        if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = window.setTimeout(() => setTapFocusPoint(null), 950);

        const track = streamRef.current?.getVideoTracks()[0];
        if (!track || typeof track.applyConstraints !== "function") return;
        const caps = typeof track.getCapabilities === "function" ? (track.getCapabilities() as any) : {};
        const focusModes: string[] = Array.isArray(caps?.focusMode) ? caps.focusMode : [];

        try {
            if (focusModes.includes("single-shot")) {
                await track.applyConstraints({
                    advanced: [
                        {
                            focusMode: "single-shot",
                            ...(caps?.pointsOfInterest ? { pointsOfInterest: [{ x: normX, y: normY }] } : {}),
                        } as any,
                    ],
                });
                if (focusModes.includes("continuous")) {
                    window.setTimeout(() => {
                        track
                            .applyConstraints({ advanced: [{ focusMode: "continuous" } as any] })
                            .catch(() => undefined);
                    }, 900);
                }
            } else if (caps?.pointsOfInterest) {
                await track.applyConstraints({
                    advanced: [{ pointsOfInterest: [{ x: normX, y: normY }] } as any],
                });
            }
        } catch {
            // Tap focus indicator still helps guide framing; ignore unsupported hardware constraints
        }
    };

    const handlePhotoUpload = (files: FileList | null) => {
        if (!files || files.length === 0 || processingLockRef.current) return;
        // One photo or many: the upload screen reads, grades and saves them.
        onGalleryFiles(Array.from(files));
    };

    return (
        <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col">
            {/* Top HUD Bar */}
            <div className="px-4 py-3 bg-slate-950/90 border-b border-white/10 flex items-center justify-between gap-2 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))]">
                <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                        Scanning {expectedExam.examCode}
                    </div>
                    <div className="text-xs font-bold truncate flex items-center gap-1.5">
                        <span>{expectedExam.totalQuestions} Questions ({expectedExam.optionsCount} Options)</span>
                        {(focusCapabilities.hasContinuousAf ||
                            focusCapabilities.hasContinuousAe ||
                            focusCapabilities.hasPointsOfInterest) && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[9px] font-black uppercase">
                                {[
                                    focusCapabilities.hasContinuousAf || focusCapabilities.hasPointsOfInterest
                                        ? "AF"
                                        : null,
                                    focusCapabilities.hasContinuousAe ? "AE" : null,
                                ]
                                    .filter(Boolean)
                                    .join("•")}
                            </span>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setAutoMode((v) => !v)}
                        className={`h-8 px-2.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 border ${autoMode
                                ? "bg-emerald-600/20 text-emerald-300 border-emerald-500/40"
                                : "bg-white/10 text-slate-300 border-white/15"
                            }`}
                    >
                        <Sparkles className="h-3 w-3" />
                        Auto {autoMode ? "ON" : "OFF"}
                    </button>

                    {torchSupported && (
                        <button
                            type="button"
                            onClick={toggleTorch}
                            aria-label="Toggle Flashlight"
                            className={`h-8 w-8 rounded-lg flex items-center justify-center border ${torchOn
                                    ? "bg-amber-500 text-slate-950 border-amber-400"
                                    : "bg-white/10 text-white border-white/15"
                                }`}
                        >
                            {torchOn ? (
                                <Flashlight className="h-4 w-4" />
                            ) : (
                                <FlashlightOff className="h-4 w-4" />
                            )}
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close Camera"
                        className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {/* Live Camera Stage */}
            <div
                onClick={handleTapToFocus}
                className="relative flex-1 bg-black overflow-hidden flex items-center justify-center"
            >
                {tapFocusPoint && (
                    <div
                        className="pointer-events-none absolute z-20 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-xl border-2 border-amber-400 shadow-[0_0_0_2px_rgba(0,0,0,0.35)] animate-pulse"
                        style={{ left: `${tapFocusPoint.x}%`, top: `${tapFocusPoint.y}%` }}
                    />
                )}
                {cameraError ? (
                    <div className="p-6 max-w-sm text-center space-y-4">
                        <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                            <AlertCircle className="h-7 w-7 text-amber-400" />
                        </div>
                        <p className="text-sm font-bold text-slate-100">{cameraError}</p>
                        <p className="text-xs text-slate-400">
                            You can still scan by picking one or more photos of answer sheets from your gallery below.
                        </p>
                    </div>
                ) : (
                    <>
                        <video
                            ref={videoRef}
                            playsInline
                            muted
                            className="h-full w-full object-cover"
                        />
                        <canvas
                            ref={overlayCanvasRef}
                            className="absolute inset-0 h-full w-full object-cover pointer-events-none"
                        />

                        {/* A4 Portrait Target Guide Reticle */}
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-5">
                            <div className="relative h-[86%] max-h-[640px] aspect-[210/297] border-2 border-dashed border-white/45 rounded-xl">
                                <span className="absolute -top-1 -left-1 h-5 w-5 border-t-4 border-l-4 border-primary rounded-tl-md" />
                                <span className="absolute -top-1 -right-1 h-5 w-5 border-t-4 border-r-4 border-primary rounded-tr-md" />
                                <span className="absolute -bottom-1 -left-1 h-5 w-5 border-b-4 border-l-4 border-primary rounded-bl-md" />
                                <span className="absolute -bottom-1 -right-1 h-5 w-5 border-b-4 border-r-4 border-primary rounded-br-md" />
                            </div>
                        </div>
                    </>
                )}

                {/* Status HUD Pill */}
                <div className="absolute top-4 left-1/2 -translate-x-1/2 px-3.5 py-2 rounded-full bg-slate-950/85 border border-white/15 backdrop-blur-xs flex items-center gap-2 max-w-[92%]">
                    {isProcessing ? (
                        <RefreshCw className="h-3.5 w-3.5 text-primary animate-spin shrink-0" />
                    ) : probeState?.readyForAutoCapture ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    ) : (
                        <ScanLine className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    )}
                    <span className="text-[11px] font-bold text-white truncate">
                        {statusBanner}
                    </span>
                </div>

                {/* Optional Optical Zoom Control */}
                {zoomRange && zoomRange.max > zoomRange.min && (
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-slate-950/80 border border-white/15 flex items-center gap-2"
                    >
                        <ZoomIn className="h-3.5 w-3.5 text-slate-300" />
                        <input
                            type="range"
                            min={zoomRange.min}
                            max={zoomRange.max}
                            step={0.1}
                            value={zoomValue}
                            onChange={(e) => handleZoomChange(Number(e.target.value))}
                            className="w-28 accent-emerald-400"
                        />
                        <span className="text-[10px] font-mono font-bold text-slate-200 w-8">
                            {zoomValue.toFixed(1)}x
                        </span>
                    </div>
                )}
            </div>

            {/* Bottom Shutter & Native Photo Bar */}
            <div className="px-4 py-4 bg-slate-950 border-t border-white/10 flex items-center justify-between gap-3 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <label className="h-12 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold flex items-center gap-2 cursor-pointer shrink-0">
                    <ImagePlus className="h-4 w-4 text-slate-200" />
                    <span>Upload from Gallery</span>
                    <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => {
                            handlePhotoUpload(e.target.files);
                            e.target.value = "";
                        }}
                        className="hidden"
                    />
                </label>

                <button
                    type="button"
                    disabled={isProcessing || !cameraReady}
                    onClick={() => captureAndProcessFrame(true)}
                    className={`flex-1 max-w-[260px] h-12 rounded-2xl text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-45 shadow-lg active:scale-95 transition-all ${probeState?.readyForAutoCapture
                            ? "bg-emerald-600 hover:bg-emerald-500 ring-2 ring-emerald-400/60"
                            : "bg-primary hover:bg-primary/90"
                        }`}
                >
                    <Camera className="h-4 w-4 shrink-0" />
                    <span>{isProcessing ? "Grading Sheet..." : "Scan & Grade"}</span>
                </button>
            </div>
        </div>
    );
}
