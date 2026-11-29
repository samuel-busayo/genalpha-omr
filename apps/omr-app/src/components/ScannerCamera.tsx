import { useCallback, useEffect, useRef, useState } from "react";
import {
    Camera,
    Crop,
    Flashlight,
    FlashlightOff,
    ImagePlus,
    Maximize2,
    Minimize2,
    RefreshCw,
    ScanLine,
    Video,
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
import type { OmrEnhanceMode, SheetCorners } from "../lib/omr/VisionGeometryEngine";
import type {
    VisionWorkerRequest,
    VisionWorkerResponse,
} from "../workers/omrVisionWorker";
import {
    CameraDeviceOption,
    enumerateConnectedCameras,
    filterImageFileList,
    filterImageFilesFromDrop,
    loadSavedCameraPreference,
    openCameraStreamWithFallbacks,
    pickPreferredCameraId,
    saveCameraPreference,
} from "../lib/cameraDevices";
import { CropSourceFrame, OmrCornerCropModal } from "./OmrCornerCropModal";

interface ScannerCameraProps {
    expectedExam: ExpectedExamHint;
    autoCaptureEnabled?: boolean;
    variant?: "modal" | "embedded";
    isDesktop?: boolean;
    onScanComplete: (result: ProcessedOmrSheetResult) => void;
    /** Photos picked from file input or drag-and-drop (one or many image files; no folders). */
    onGalleryFiles: (files: File[]) => void;
    onClose: () => void;
    onExpandFullscreen?: () => void;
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
        manualCorners?: SheetCorners;
        enhanceMode?: OmrEnhanceMode;
    };

export function ScannerCamera({
    expectedExam,
    autoCaptureEnabled = false,
    variant = "modal",
    isDesktop = false,
    onScanComplete,
    onGalleryFiles,
    onClose,
    onExpandFullscreen,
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

    const [cameraDevices, setCameraDevices] = useState<CameraDeviceOption[]>([]);
    const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
        () => loadSavedCameraPreference()?.deviceId || ""
    );
    const selectedDeviceIdRef = useRef(selectedDeviceId);
    selectedDeviceIdRef.current = selectedDeviceId;

    const [streamNonce, setStreamNonce] = useState(0);
    const [isRefreshingDevices, setIsRefreshingDevices] = useState(false);
    const [isMaximized, setIsMaximized] = useState(false);
    const [desktopCameraConsent, setDesktopCameraConsent] = useState<boolean>(() => {
        if (!isDesktop || typeof window === "undefined") return true;
        try {
            return window.localStorage.getItem("omr_desktop_camera_allowed") === "1";
        } catch {
            return false;
        }
    });

    const [cameraReady, setCameraReady] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [uploadNotice, setUploadNotice] = useState<string | null>(null);
    const [isDragActive, setIsDragActive] = useState(false);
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
    const [cropMode, setCropMode] = useState(false);
    const [cropModal, setCropModal] = useState<{
        frame: CropSourceFrame;
        initialCorners?: SheetCorners | null;
        subtitle?: string;
    } | null>(null);
    const cropModalOpenRef = useRef(false);
    cropModalOpenRef.current = Boolean(cropModal);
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

        const w = video.videoWidth || 1280;
        const h = video.videoHeight || 960;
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
            forceProcess: boolean,
            opts?: {
                manualCorners?: SheetCorners;
                enhanceMode?: OmrEnhanceMode;
                allowCropRescue?: boolean;
            }
        ) => {
            const rescueCopy = opts?.allowCropRescue
                ? new Uint8ClampedArray(frame.buffer)
                : null;
            const res = await callWorker(
                {
                    type: "PROCESS_SHEET",
                    buffer: frame.buffer.buffer as ArrayBuffer,
                    width: frame.width,
                    height: frame.height,
                    expectedExam,
                    forceProcess,
                    ...(opts?.manualCorners ? { manualCorners: opts.manualCorners } : {}),
                    ...(opts?.enhanceMode ? { enhanceMode: opts.enhanceMode } : {}),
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
                if (rescueCopy) {
                    setCropModal({
                        frame: {
                            rgba: rescueCopy,
                            width: frame.width,
                            height: frame.height,
                        },
                        initialCorners: res.payload.corners,
                        subtitle:
                            "Auto-lock missed a corner — place each green circle on the 4 black corner boxes.",
                    });
                } else {
                    setStatusBanner(res.payload.reason);
                }
                return;
            }

            if (
                rescueCopy &&
                !opts?.manualCorners &&
                res.payload.sheetMismatchKind === "MISSING_SHEET_CODE"
            ) {
                setCropModal({
                    frame: {
                        rgba: rescueCopy,
                        width: frame.width,
                        height: frame.height,
                    },
                    initialCorners: res.payload.corners,
                    subtitle:
                        "Sheet QR code was unclear — verify the 4 corner boxes or try No Shadow / High Contrast.",
                });
                return;
            }

            setCropModal(null);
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
        async (forceProcess = false, openCropFirst = false) => {
            const video = videoRef.current;
            if (!video || video.readyState < 2 || processingLockRef.current) return;

            processingLockRef.current = true;
            setIsProcessing(true);
            setStatusBanner(
                openCropFirst || (forceProcess && cropMode)
                    ? "Capturing frame for crop..."
                    : "Reading answer sheet..."
            );

            let stillBitmap: ImageBitmap | null = null;
            try {
                const vw = video.videoWidth;
                const vh = video.videoHeight;
                if (forceProcess || openCropFirst) {
                    stillBitmap = await captureHighResStillIfAvailable(vw, vh);
                }

                const frame = stillBitmap
                    ? extractScaledRgba(stillBitmap, stillBitmap.width, stillBitmap.height, 2200)
                    : extractScaledRgba(video, vw, vh, 2400);

                if (openCropFirst || (forceProcess && cropMode)) {
                    let scaledInitialCorners: SheetCorners | null = null;
                    if (probeState?.corners && vw > 0 && vh > 0) {
                        const sx = frame.width / vw;
                        const sy = frame.height / vh;
                        scaledInitialCorners = {
                            topLeft: {
                                x: probeState.corners.topLeft.x * sx,
                                y: probeState.corners.topLeft.y * sy,
                            },
                            topRight: {
                                x: probeState.corners.topRight.x * sx,
                                y: probeState.corners.topRight.y * sy,
                            },
                            bottomRight: {
                                x: probeState.corners.bottomRight.x * sx,
                                y: probeState.corners.bottomRight.y * sy,
                            },
                            bottomLeft: {
                                x: probeState.corners.bottomLeft.x * sx,
                                y: probeState.corners.bottomLeft.y * sy,
                            },
                        };
                    }
                    setCropModal({
                        frame: {
                            rgba: frame.buffer,
                            width: frame.width,
                            height: frame.height,
                        },
                        initialCorners: scaledInitialCorners,
                        subtitle:
                            "Place each green circle on the 4 black corner boxes, pick an enhancement filter, and tap Dewarp & Grade.",
                    });
                    return;
                }

                await submitFrameToVisionWorker(frame, forceProcess, {
                    allowCropRescue: forceProcess,
                });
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
            cropMode,
            extractScaledRgba,
            probeState,
            submitFrameToVisionWorker,
        ]
    );

    const handleConfirmManualCrop = useCallback(
        async (res: {
            frame: CropSourceFrame;
            corners: SheetCorners;
            enhanceMode: OmrEnhanceMode;
        }) => {
            if (processingLockRef.current) return;
            processingLockRef.current = true;
            setIsProcessing(true);
            try {
                const copy = new Uint8ClampedArray(res.frame.rgba);
                await submitFrameToVisionWorker(
                    { buffer: copy, width: res.frame.width, height: res.frame.height },
                    true,
                    {
                        manualCorners: res.corners,
                        enhanceMode: res.enhanceMode,
                        allowCropRescue: false,
                    }
                );
            } finally {
                processingLockRef.current = false;
                setIsProcessing(false);
            }
        },
        [submitFrameToVisionWorker]
    );

    // Worker initialization lifecycle (kept alive across camera switches)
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

        return () => {
            if (probeTimerRef.current) {
                window.clearInterval(probeTimerRef.current);
                probeTimerRef.current = null;
            }
            if (focusTimerRef.current) {
                window.clearTimeout(focusTimerRef.current);
                focusTimerRef.current = null;
            }
            worker.terminate();
            workerRef.current = null;
        };
    }, []);

    // Live hot-plug listener so USB webcams and wireless virtual cams update in place
    const syncConnectedCameraList = useCallback(async () => {
        try {
            const list = await enumerateConnectedCameras();
            setCameraDevices(list);
            return list;
        } catch {
            return [];
        }
    }, []);

    useEffect(() => {
        const mediaDevices = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
        if (!mediaDevices?.addEventListener) return;

        const onDeviceChange = () => {
            syncConnectedCameraList().then((devices) => {
                const cur = selectedDeviceIdRef.current;
                if (devices.length > 0 && cur && !devices.some((d) => d.deviceId === cur)) {
                    const fallbackId = pickPreferredCameraId(
                        devices,
                        loadSavedCameraPreference(),
                        undefined,
                        isDesktop
                    );
                    if (fallbackId) {
                        const match = devices.find((d) => d.deviceId === fallbackId);
                        saveCameraPreference(fallbackId, match?.label);
                        setSelectedDeviceId(fallbackId);
                    }
                }
            });
        };

        mediaDevices.addEventListener("devicechange", onDeviceChange);
        return () => mediaDevices.removeEventListener("devicechange", onDeviceChange);
    }, [isDesktop, syncConnectedCameraList]);

    // Camera stream lifecycle (restarts cleanly when chosen camera changes)
    useEffect(() => {
        if (isDesktop && !desktopCameraConsent) {
            setCameraReady(false);
            setCameraError(null);
            return;
        }
        let cancelled = false;

        async function startCamera() {
            setCameraReady(false);
            setCameraError(null);
            setTorchSupported(false);
            setTorchOn(false);
            setZoomRange(null);
            setProbeState(null);
            stableFramesRef.current = 0;

            streamRef.current?.getTracks().forEach((t) => t.stop());
            streamRef.current = null;

            if (!navigator.mediaDevices?.getUserMedia) {
                setCameraError(
                    isDesktop
                        ? "Live camera capture is unavailable. Connect a USB or wireless camera, or upload sheet images below."
                        : "The live camera is not available on this device. Use 'Upload Image(s)' below to scan sheet photos."
                );
                return;
            }

            try {
                const initialList = await syncConnectedCameraList();
                if (cancelled) return;

                const targetId = pickPreferredCameraId(
                    initialList,
                    loadSavedCameraPreference(),
                    selectedDeviceId || undefined,
                    isDesktop
                );

                let stream: MediaStream;
                try {
                    stream = await openCameraStreamWithFallbacks(targetId || undefined, isDesktop);
                } catch (targetedErr: any) {
                    const errName = String(targetedErr?.name || "");
                    if (
                        targetId &&
                        errName !== "NotAllowedError" &&
                        errName !== "PermissionDeniedError" &&
                        errName !== "SecurityError"
                    ) {
                        stream = await openCameraStreamWithFallbacks(undefined, isDesktop);
                    } else {
                        throw targetedErr;
                    }
                }

                if (cancelled) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }

                streamRef.current = stream;
                const track = stream.getVideoTracks()[0];

                // Permission unlock: re-enumerate so human-readable USB & wireless camera labels appear
                const unlockedList = await syncConnectedCameraList();
                if (cancelled) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }

                const activeTrackId = track?.getSettings?.().deviceId || targetId;
                if (activeTrackId) {
                    const matched = unlockedList.find((d) => d.deviceId === activeTrackId);
                    if (matched) {
                        saveCameraPreference(matched.deviceId, matched.label);
                    }
                    if (activeTrackId !== selectedDeviceIdRef.current && unlockedList.some((d) => d.deviceId === activeTrackId)) {
                        setSelectedDeviceId(activeTrackId);
                    }
                }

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
                    if (!cancelled) {
                        setCameraReady(true);
                        setStatusBanner("Fit all 4 black corner boxes inside the frame");
                    }
                }
            } catch (err: any) {
                if (cancelled) return;
                await syncConnectedCameraList();
                setCameraError(
                    err?.message ||
                    (isDesktop
                        ? "No active camera stream found. Select another connected camera, or upload sheet images."
                        : "Camera access was denied. Allow camera access, or upload sheet photos.")
                );
            }
        }

        startCamera();

        return () => {
            cancelled = true;
            if (probeTimerRef.current) {
                window.clearInterval(probeTimerRef.current);
                probeTimerRef.current = null;
            }
            streamRef.current?.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        };
    }, [desktopCameraConsent, isDesktop, selectedDeviceId, streamNonce, syncConnectedCameraList]);

    const handleAllowDesktopCamera = () => {
        try {
            window.localStorage.setItem("omr_desktop_camera_allowed", "1");
        } catch {
            // Ignore localStorage restrictions
        }
        setDesktopCameraConsent(true);
        setStreamNonce((n) => n + 1);
    };

    const handleToggleMaximize = useCallback(() => {
        setIsMaximized((prev) => !prev);
    }, []);

    // Live frame corner probe loop (runs every 280ms when camera is active)
    useEffect(() => {
        if (!cameraReady || cameraError) return;

        const probeCanvas = document.createElement("canvas");
        let isProbing = false;

        probeTimerRef.current = window.setInterval(async () => {
            const video = videoRef.current;
            if (
                !video ||
                video.readyState < 2 ||
                processingLockRef.current ||
                cropModalOpenRef.current ||
                isProbing
            ) {
                return;
            }

            isProbing = true;
            try {
                const vw = video.videoWidth;
                const vh = video.videoHeight;
                if (!vw || !vh) return;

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
                            ? torchSupported
                                ? "Too dark — tap the flashlight button or brighten room light"
                                : "Too dark — increase lighting over the answer sheet"
                            : "Glare detected — tilt sheet slightly"
                    );
                    stableFramesRef.current = 0;
                } else if (!mappedProbe.corners) {
                    setStatusBanner("Fit all 4 black corner boxes inside the frame");
                    stableFramesRef.current = 0;
                } else if (!mappedProbe.blur.isSharp) {
                    setStatusBanner("4 corners found — hold steady for a sharp image");
                    stableFramesRef.current = 0;
                } else if (mappedProbe.readyForAutoCapture) {
                    stableFramesRef.current += 1;
                    setStatusBanner(
                        autoMode && !cropMode
                            ? `Sheet ready (${Math.min(2, stableFramesRef.current)}/2) — capturing...`
                            : cropMode
                                ? "Sheet locked — click Capture & Crop"
                                : "Sheet looks clear — click Scan & Grade"
                    );
                    if (autoMode && !cropMode && stableFramesRef.current >= 2) {
                        stableFramesRef.current = 0;
                        await captureAndProcessFrame(false);
                    }
                } else {
                    setStatusBanner("Keep all 4 sheet corners flat and squarely visible");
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
        cropMode,
        drawOverlayCorners,
        torchSupported,
    ]);

    // Desktop keyboard shortcuts (Spacebar capture, Escape reduces maximized view or cancels)
    useEffect(() => {
        if (!isDesktop) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.code === "Escape") {
                if (isMaximized) {
                    setIsMaximized(false);
                } else {
                    onClose();
                }
                return;
            }
            if (!cameraReady || !desktopCameraConsent || e.code !== "Space") return;
            const target = e.target as HTMLElement | null;
            const tag = target?.tagName?.toLowerCase();
            if (tag === "input" || tag === "textarea" || tag === "select" || tag === "button") {
                return;
            }
            e.preventDefault();
            captureAndProcessFrame(true);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [cameraReady, captureAndProcessFrame, desktopCameraConsent, isDesktop, isMaximized, onClose]);

    const handleSelectCamera = (nextId: string) => {
        const chosen = cameraDevices.find((d) => d.deviceId === nextId);
        saveCameraPreference(nextId, chosen?.label);
        setSelectedDeviceId(nextId);
    };

    const handleRefreshCameras = async () => {
        setIsRefreshingDevices(true);
        await syncConnectedCameraList();
        setStreamNonce((n) => n + 1);
        window.setTimeout(() => setIsRefreshingDevices(false), 350);
    };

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
            setStatusBanner("Flashlight control is not supported on this camera.");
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

    const handlePhotoUpload = (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0 || processingLockRef.current) return;
        const { files, rejectedNonImageCount } = filterImageFileList(fileList);
        if (files.length === 0) {
            setUploadNotice("Only image files (PNG, JPG, WEBP, BMP) can be uploaded.");
            return;
        }
        setUploadNotice(
            rejectedNonImageCount > 0
                ? `${rejectedNonImageCount} non-image file(s) skipped.`
                : null
        );
        onGalleryFiles(files);
    };

    const handleDropOnStage = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragActive(false);
        if (processingLockRef.current) return;
        const { files, rejectedFolderCount, rejectedNonImageCount } = filterImageFilesFromDrop(
            e.dataTransfer
        );
        if (rejectedFolderCount > 0) {
            setUploadNotice(
                "Folders are not accepted. Drop one or more OMR sheet image files instead."
            );
            return;
        }
        if (files.length === 0) {
            if (rejectedNonImageCount > 0) {
                setUploadNotice("Please drop valid image files (PNG, JPG, WEBP, BMP).");
            }
            return;
        }
        setUploadNotice(
            rejectedNonImageCount > 0
                ? `${rejectedNonImageCount} non-image file(s) skipped.`
                : null
        );
        onGalleryFiles(files);
    };

    const isDesktopModal = isDesktop && variant === "modal";
    const outerContainerClass = isMaximized
        ? "fixed inset-3 z-50 rounded-3xl overflow-hidden border border-white/15 bg-slate-950 text-white flex flex-col shadow-2xl"
        : isDesktop && variant === "embedded"
          ? "rounded-3xl overflow-hidden border border-slate-200 bg-slate-950 text-white flex flex-col h-[75vh] min-h-[420px] shadow-sm"
          : isDesktopModal
            ? "w-full max-w-5xl h-[75vh] min-h-[420px] rounded-3xl overflow-hidden border border-white/15 bg-slate-950 text-white flex flex-col shadow-2xl"
            : variant === "embedded"
              ? "rounded-3xl overflow-hidden border border-slate-200 bg-slate-950 text-white flex flex-col h-[75vh] min-h-[420px] shadow-sm"
              : "fixed inset-0 z-50 bg-slate-950 text-white flex flex-col";

    const scannerDialog = (
        <div className={outerContainerClass}>
            {/* Top HUD Bar */}
            <div
                className={`px-4 py-3 bg-slate-950/90 border-b border-white/10 flex items-center justify-between gap-2 shrink-0 ${variant === "modal" && !isDesktop ? "pt-[max(0.75rem,env(safe-area-inset-top))]" : ""}`}
            >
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

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => setCropMode((v) => !v)}
                        title="Toggle CamScanner-style manual 4-corner crop & filter step before grading"
                        className={`h-8 px-2.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 border ${cropMode
                            ? "bg-emerald-500/25 text-emerald-200 border-emerald-400/50"
                            : "bg-white/10 text-slate-300 border-white/15"
                            }`}
                    >
                        <Crop className="h-3 w-3" />
                        <span>Crop {cropMode ? "ON" : "OFF"}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setAutoMode((v) => !v)}
                        className={`h-8 px-2.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 border ${autoMode && !cropMode
                            ? "bg-emerald-600/20 text-emerald-300 border-emerald-500/40"
                            : "bg-white/10 text-slate-300 border-white/15"
                            }`}
                    >
                        <Sparkles className="h-3 w-3" />
                        Auto {autoMode && !cropMode ? "ON" : "OFF"}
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

                    {(isDesktop || (variant === "embedded" && onExpandFullscreen)) && (
                        <button
                            type="button"
                            onClick={
                                isDesktop || !onExpandFullscreen
                                    ? handleToggleMaximize
                                    : onExpandFullscreen
                            }
                            aria-label={
                                isMaximized
                                    ? "Reduce scanner to initial 75% height"
                                    : "Maximize scanner"
                            }
                            title={
                                isMaximized
                                    ? "Reduce back to 75% screen height"
                                    : "Maximize scanner"
                            }
                            className={`h-8 px-2.5 rounded-lg border text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors ${isMaximized
                                ? "bg-primary text-white border-primary"
                                : "bg-white/10 hover:bg-white/20 text-slate-200 border-white/15"
                                }`}
                        >
                            {isMaximized ? (
                                <>
                                    <Minimize2 className="h-3.5 w-3.5" />
                                    <span>Reduce</span>
                                </>
                            ) : (
                                <>
                                    <Maximize2 className="h-3.5 w-3.5" />
                                    <span>Maximize</span>
                                </>
                            )}
                        </button>
                    )}

                    {(isDesktop || variant === "modal") && (
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label={isDesktop ? "Cancel Scanning" : "Close Camera"}
                            title={isDesktop ? "Cancel Scanning" : "Close Camera"}
                            className={`h-8 rounded-lg border flex items-center justify-center gap-1.5 transition-colors ${isDesktop
                                ? "px-2.5 bg-rose-500/15 hover:bg-rose-500/25 border-rose-400/30 text-rose-200 text-[10px] font-black uppercase tracking-wider"
                                : "w-8 bg-white/10 hover:bg-white/20 border-white/15 text-white"
                                }`}
                        >
                            <X className="h-3.5 w-3.5" />
                            {isDesktop && <span className="hidden sm:inline">Cancel</span>}
                        </button>
                    )}
                </div>
            </div>

            {/* Camera Device Source Bar (USB webcams, Document cameras, Wireless cameras) */}
            {(cameraDevices.length > 0 || isDesktop) && (
                <div className="px-3.5 py-2 bg-slate-900/95 border-b border-white/10 flex items-center gap-2 shrink-0">
                    <Video className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <label htmlFor="camera-device-select" className="text-[10px] font-black uppercase tracking-wider text-slate-400 shrink-0">
                        Camera:
                    </label>
                    <select
                        id="camera-device-select"
                        value={selectedDeviceId}
                        onChange={(e) => handleSelectCamera(e.target.value)}
                        className="flex-1 min-w-0 h-8 rounded-lg bg-slate-800 border border-white/15 px-2.5 text-xs font-semibold text-white focus:outline-hidden focus:ring-2 focus:ring-primary"
                    >
                        {cameraDevices.length === 0 ? (
                            <option value="">No camera detected</option>
                        ) : (
                            cameraDevices.map((dev) => (
                                <option key={dev.deviceId || dev.label} value={dev.deviceId}>
                                    {dev.label}
                                    {dev.isWirelessOrVirtual ? " (Wireless / Virtual)" : ""}
                                </option>
                            ))
                        )}
                    </select>
                    <button
                        type="button"
                        onClick={handleRefreshCameras}
                        title="Refresh connected cameras"
                        aria-label="Refresh connected cameras"
                        className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold flex items-center gap-1 shrink-0"
                    >
                        <RefreshCw className={`h-3 w-3 ${isRefreshingDevices ? "animate-spin" : ""}`} />
                        <span className="hidden sm:inline">Refresh</span>
                    </button>
                </div>
            )}

            {/* Live Camera Stage (also accepts dragged single/multi image files) */}
            <div
                onClick={handleTapToFocus}
                onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragActive(true);
                }}
                onDragLeave={() => setIsDragActive(false)}
                onDrop={handleDropOnStage}
                className="relative flex-1 bg-black overflow-hidden flex items-center justify-center"
            >
                {tapFocusPoint && (
                    <div
                        className="pointer-events-none absolute z-20 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-xl border-2 border-amber-400 shadow-[0_0_0_2px_rgba(0,0,0,0.35)] animate-pulse"
                        style={{ left: `${tapFocusPoint.x}%`, top: `${tapFocusPoint.y}%` }}
                    />
                )}

                {isDragActive && (
                    <div className="pointer-events-none absolute inset-3 z-30 rounded-2xl border-2 border-dashed border-emerald-400 bg-emerald-950/75 flex flex-col items-center justify-center gap-2 text-center p-6">
                        <ImagePlus className="h-9 w-9 text-emerald-300" />
                        <p className="text-sm font-black text-white">
                            Drop Sheet Image(s) to Grade
                        </p>
                        <p className="text-xs text-emerald-200">
                            Single or multiple image files supported (no folders)
                        </p>
                    </div>
                )}

                {uploadNotice && (
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute bottom-4 inset-x-4 z-30 mx-auto max-w-md px-3.5 py-2.5 rounded-xl bg-amber-500 text-slate-950 text-xs font-black flex items-center justify-between gap-2 shadow-lg"
                    >
                        <span>{uploadNotice}</span>
                        <button
                            type="button"
                            onClick={() => setUploadNotice(null)}
                            className="px-1.5 font-black"
                        >
                            ✕
                        </button>
                    </div>
                )}

                {isDesktop && !desktopCameraConsent ? (
                    <div className="p-6 max-w-md w-full mx-4 rounded-3xl bg-slate-900/95 border border-white/15 text-center space-y-4 shadow-2xl">
                        <div className="mx-auto h-16 w-16 rounded-2xl bg-white p-2 flex items-center justify-center shadow-sm">
                            <img
                                src="/icon.png"
                                alt="GenAlpha OMR Logo"
                                className="h-full w-full object-contain"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <div className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                                GenAlpha OMR Desktop
                            </div>
                            <h3 className="text-base font-black text-white">
                                Camera Access Permission
                            </h3>
                            <p className="text-xs text-slate-300 leading-relaxed">
                                Allow GenAlpha OMR to access your connected USB webcam or wireless camera to scan answer sheets. You can also upload sheet images below without camera access.
                            </p>
                        </div>
                        <div className="flex items-center justify-center gap-2.5 pt-1">
                            <button
                                type="button"
                                onClick={onClose}
                                className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-slate-200"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleAllowDesktopCamera}
                                className="h-10 px-5 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-black uppercase tracking-wider shadow-lg"
                            >
                                Allow Camera
                            </button>
                        </div>
                    </div>
                ) : cameraError ? (
                    <div className="p-6 max-w-sm text-center space-y-4">
                        <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                            <AlertCircle className="h-7 w-7 text-amber-400" />
                        </div>
                        <p className="text-sm font-bold text-slate-100">{cameraError}</p>
                        <p className="text-xs text-slate-400">
                            {isDesktop
                                ? "Plug in a USB webcam or start your wireless camera tool and click Refresh, or drag & upload one or more sheet image files below."
                                : "You can still scan by picking one or more photos of answer sheets below."}
                        </p>
                    </div>
                ) : (
                    <>
                        <video
                            ref={videoRef}
                            playsInline
                            muted
                            className="h-full w-full object-contain"
                        />
                        <canvas
                            ref={overlayCanvasRef}
                            className="absolute inset-0 h-full w-full object-contain pointer-events-none"
                        />

                        {/* A4 Portrait Target Guide Reticle */}
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                            <div className="relative h-[86%] max-h-[600px] max-w-[90%] aspect-[210/297] border-2 border-dashed border-white/45 rounded-xl">
                                <span className="absolute -top-1 -left-1 h-5 w-5 border-t-4 border-l-4 border-primary rounded-tl-md" />
                                <span className="absolute -top-1 -right-1 h-5 w-5 border-t-4 border-r-4 border-primary rounded-tr-md" />
                                <span className="absolute -bottom-1 -left-1 h-5 w-5 border-b-4 border-l-4 border-primary rounded-bl-md" />
                                <span className="absolute -bottom-1 -right-1 h-5 w-5 border-b-4 border-r-4 border-primary rounded-br-md" />
                            </div>
                        </div>
                    </>
                )}

                {/* Status HUD Pill */}
                <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-2 rounded-full bg-slate-950/85 border border-white/15 backdrop-blur-xs flex items-center gap-2 max-w-[92%]">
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

            {/* Bottom Shutter & File Upload Bar (single or multi image files, strictly no folders) */}
            <div
                className={`px-4 py-3 bg-slate-950 border-t border-white/10 flex items-center justify-between gap-2.5 shrink-0 ${variant === "modal" && !isDesktop ? "pb-[max(1rem,env(safe-area-inset-bottom))]" : ""}`}
            >
                <label className="h-10 sm:h-11 px-3.5 sm:px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold flex items-center gap-2 cursor-pointer shrink-0">
                    <ImagePlus className="h-4 w-4 text-slate-200" />
                    <span>{isDesktop ? "Upload Image(s)" : "Upload from Gallery"}</span>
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

                <div className="flex items-center gap-2 flex-1 justify-end">
                    {isDesktop && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="h-10 sm:h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-200 shrink-0"
                        >
                            Cancel
                        </button>
                    )}

                    <button
                        type="button"
                        disabled={isProcessing || !cameraReady}
                        onClick={() => captureAndProcessFrame(true, true)}
                        title="Capture photo and adjust 4 corners + enhancement filters"
                        className="h-10 sm:h-11 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-black flex items-center gap-1.5 disabled:opacity-45 shrink-0"
                    >
                        <Crop className="h-4 w-4" />
                        <span className="hidden sm:inline">Crop</span>
                    </button>

                    <button
                        type="button"
                        disabled={isProcessing || !cameraReady}
                        onClick={() => captureAndProcessFrame(true)}
                        className={`flex-1 max-w-[260px] h-10 sm:h-11 rounded-2xl text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-45 shadow-lg active:scale-95 transition-all ${probeState?.readyForAutoCapture
                            ? "bg-emerald-600 hover:bg-emerald-500 ring-2 ring-emerald-400/60"
                            : "bg-primary hover:bg-primary/90"
                            }`}
                    >
                        <Camera className="h-4 w-4 shrink-0" />
                        <span>
                            {isProcessing
                                ? "Grading Sheet..."
                                : cropMode
                                    ? "Capture & Crop"
                                    : isDesktop
                                        ? "Scan & Grade (Space)"
                                        : "Scan & Grade"}
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );

    const cropOverlay = cropModal ? (
        <OmrCornerCropModal
            initialFrame={cropModal.frame}
            initialCorners={cropModal.initialCorners}
            title={`Crop & Adjust • ${expectedExam.examCode}`}
            subtitle={cropModal.subtitle}
            busy={isProcessing}
            onConfirm={handleConfirmManualCrop}
            onCancel={() => setCropModal(null)}
        />
    ) : null;

    if (isDesktopModal && !isMaximized) {
        return (
            <>
                <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
                    {scannerDialog}
                </div>
                {cropOverlay}
            </>
        );
    }

    return (
        <>
            {scannerDialog}
            {cropOverlay}
        </>
    );
}
