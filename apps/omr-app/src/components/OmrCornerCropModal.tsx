import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Check,
    Crop,
    Eye,
    Loader2,
    Maximize,
    RotateCcw,
    RotateCw,
    SlidersHorizontal,
    Sparkles,
    X,
} from "lucide-react";
import { probeLiveCameraFrame } from "../lib/omr/OmrVisionPipeline";
import {
    OMR_CANONICAL_HEIGHT_PX,
    OMR_CANONICAL_WIDTH_PX,
    OmrEnhanceMode,
    Point2D,
    SheetCorners,
    refineFiducialsFromManualCrop,
    removeShadowsAndCorrectIllumination,
    rgbaToLuma,
    unbendCurvedSheet,
    warpSheetToCanonicalA4,
} from "../lib/omr/VisionGeometryEngine";

export interface CropSourceFrame {
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
}

type CornerKey = keyof SheetCorners;
type EdgeKey = "top" | "right" | "bottom" | "left";

const CORNER_KEYS: CornerKey[] = ["topLeft", "topRight", "bottomRight", "bottomLeft"];
const CORNER_LABELS: Record<CornerKey, string> = {
    topLeft: "TL",
    topRight: "TR",
    bottomRight: "BR",
    bottomLeft: "BL",
};

const ENHANCE_PRESETS: Array<{
    id: OmrEnhanceMode;
    label: string;
    hint: string;
}> = [
    { id: "auto", label: "Auto Enhance", hint: "Balanced shadow & lighting cleanup" },
    { id: "no_shadow", label: "No Shadow", hint: "Strong shadow removal for dark angles" },
    { id: "high_contrast", label: "High Contrast", hint: "Crisp black & white for faint pencil" },
    { id: "original", label: "Original", hint: "Keep raw dewarped camera colors" },
];

export function buildDefaultInsetCorners(
    width: number,
    height: number,
    insetRatio = 0.08
): SheetCorners {
    const ix = Math.round(width * insetRatio);
    const iy = Math.round(height * insetRatio);
    return {
        topLeft: { x: ix, y: iy },
        topRight: { x: width - ix, y: iy },
        bottomRight: { x: width - ix, y: height - iy },
        bottomLeft: { x: ix, y: height - iy },
    };
}

export function rotateFrame90(
    frame: CropSourceFrame,
    direction: "cw" | "ccw"
): CropSourceFrame {
    const { rgba, width, height } = frame;
    const newW = height;
    const newH = width;
    const out = new Uint8ClampedArray(newW * newH * 4);

    if (direction === "cw") {
        for (let y = 0; y < height; y++) {
            const dstX = height - 1 - y;
            const srcRow = y * width;
            for (let x = 0; x < width; x++) {
                const s = (srcRow + x) * 4;
                const d = (x * newW + dstX) * 4;
                out[d] = rgba[s]!;
                out[d + 1] = rgba[s + 1]!;
                out[d + 2] = rgba[s + 2]!;
                out[d + 3] = 255;
            }
        }
    } else {
        for (let y = 0; y < height; y++) {
            const srcRow = y * width;
            for (let x = 0; x < width; x++) {
                const dstY = width - 1 - x;
                const s = (srcRow + x) * 4;
                const d = (dstY * newW + y) * 4;
                out[d] = rgba[s]!;
                out[d + 1] = rgba[s + 1]!;
                out[d + 2] = rgba[s + 2]!;
                out[d + 3] = 255;
            }
        }
    }

    return { rgba: out, width: newW, height: newH };
}

export function rotateCorners90(
    corners: SheetCorners,
    width: number,
    height: number,
    direction: "cw" | "ccw"
): SheetCorners {
    const mapPt = (pt: Point2D): Point2D =>
        direction === "cw"
            ? { x: Math.max(0, Math.min(height - 1, height - 1 - pt.y)), y: Math.max(0, Math.min(width - 1, pt.x)) }
            : { x: Math.max(0, Math.min(height - 1, pt.y)), y: Math.max(0, Math.min(width - 1, width - 1 - pt.x)) };

    if (direction === "cw") {
        return {
            topLeft: mapPt(corners.bottomLeft),
            topRight: mapPt(corners.topLeft),
            bottomRight: mapPt(corners.topRight),
            bottomLeft: mapPt(corners.bottomRight),
        };
    }
    return {
        topLeft: mapPt(corners.topRight),
        topRight: mapPt(corners.bottomRight),
        bottomRight: mapPt(corners.bottomLeft),
        bottomLeft: mapPt(corners.topLeft),
    };
}

interface OmrCornerCropModalProps {
    initialFrame: CropSourceFrame;
    initialCorners?: SheetCorners | null;
    initialEnhanceMode?: OmrEnhanceMode;
    title?: string;
    subtitle?: string;
    busy?: boolean;
    onConfirm: (result: {
        frame: CropSourceFrame;
        corners: SheetCorners;
        enhanceMode: OmrEnhanceMode;
    }) => void | Promise<void>;
    onCancel: () => void;
}

interface DisplayTransform {
    offsetX: number;
    offsetY: number;
    scale: number;
    cssW: number;
    cssH: number;
}

export function OmrCornerCropModal({
    initialFrame,
    initialCorners,
    initialEnhanceMode = "auto",
    title = "Crop & Adjust OMR Sheet",
    subtitle = "Place the 4 green circles on the sheet corners or black corner boxes — bent sheets are flattened automatically.",
    busy = false,
    onConfirm,
    onCancel,
}: OmrCornerCropModalProps) {
    const [frame, setFrame] = useState<CropSourceFrame>(initialFrame);
    const [corners, setCorners] = useState<SheetCorners>(() => {
        if (initialCorners) return initialCorners;
        try {
            const probe = probeLiveCameraFrame(
                initialFrame.rgba,
                initialFrame.width,
                initialFrame.height
            );
            if (probe.corners) return probe.corners;
        } catch {
            // Fall back to default inset quad
        }
        return buildDefaultInsetCorners(initialFrame.width, initialFrame.height);
    });
    const [enhanceMode, setEnhanceMode] = useState<OmrEnhanceMode>(initialEnhanceMode);
    const [activeTab, setActiveTab] = useState<"crop" | "preview">("crop");
    const [compareOriginal, setCompareOriginal] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const stageRef = useRef<HTMLDivElement | null>(null);
    const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const sourceOffscreenRef = useRef<HTMLCanvasElement | null>(null);
    const transformRef = useRef<DisplayTransform>({
        offsetX: 0,
        offsetY: 0,
        scale: 1,
        cssW: 1,
        cssH: 1,
    });
    const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
    const [activeDrag, setActiveDrag] = useState<
        | { kind: "corner"; key: CornerKey }
        | { kind: "edge"; edge: EdgeKey; lastPt: Point2D }
        | null
    >(null);
    const dragRef = useRef(activeDrag);
    dragRef.current = activeDrag;

    // Keep offscreen bitmap in sync whenever frame rotates
    useEffect(() => {
        const off = document.createElement("canvas");
        off.width = frame.width;
        off.height = frame.height;
        const ctx = off.getContext("2d");
        if (ctx) {
            const imgData = new ImageData(
                new Uint8ClampedArray(frame.rgba),
                frame.width,
                frame.height
            );
            ctx.putImageData(imgData, 0, 0);
        }
        sourceOffscreenRef.current = off;
    }, [frame]);

    // Track stage viewport dimensions cleanly
    useEffect(() => {
        const el = stageRef.current;
        if (!el) return;
        const update = () => {
            setStageSize({ width: el.clientWidth, height: el.clientHeight });
        };
        update();
        let ro: ResizeObserver | null = null;
        if (typeof ResizeObserver !== "undefined") {
            ro = new ResizeObserver(update);
            ro.observe(el);
        }
        window.addEventListener("resize", update);
        return () => {
            ro?.disconnect();
            window.removeEventListener("resize", update);
        };
    }, [activeTab]);

    const clampImgPt = useCallback(
        (x: number, y: number): Point2D => ({
            x: Math.max(0, Math.min(frame.width - 1, x)),
            y: Math.max(0, Math.min(frame.height - 1, y)),
        }),
        [frame.height, frame.width]
    );

    const getEdgeMidpoints = useCallback((c: SheetCorners): Record<EdgeKey, Point2D> => {
        return {
            top: { x: (c.topLeft.x + c.topRight.x) / 2, y: (c.topLeft.y + c.topRight.y) / 2 },
            right: {
                x: (c.topRight.x + c.bottomRight.x) / 2,
                y: (c.topRight.y + c.bottomRight.y) / 2,
            },
            bottom: {
                x: (c.bottomRight.x + c.bottomLeft.x) / 2,
                y: (c.bottomRight.y + c.bottomLeft.y) / 2,
            },
            left: { x: (c.bottomLeft.x + c.topLeft.x) / 2, y: (c.bottomLeft.y + c.topLeft.y) / 2 },
        };
    }, []);

    // Paint Step 1 interactive crop canvas + 2.5x magnifier loupe
    useEffect(() => {
        if (activeTab !== "crop") return;
        const canvas = cropCanvasRef.current;
        const src = sourceOffscreenRef.current;
        if (!canvas || !src || stageSize.width <= 0 || stageSize.height <= 0) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = stageSize.width;
        const cssH = stageSize.height;
        if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
            canvas.width = Math.round(cssW * dpr);
            canvas.height = Math.round(cssH * dpr);
        }

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, cssW, cssH);

        const pad = 20;
        const availW = Math.max(40, cssW - pad * 2);
        const availH = Math.max(40, cssH - pad * 2);
        const scale = Math.min(availW / frame.width, availH / frame.height);
        const drawW = frame.width * scale;
        const drawH = frame.height * scale;
        const offsetX = (cssW - drawW) / 2;
        const offsetY = (cssH - drawH) / 2;

        transformRef.current = { offsetX, offsetY, scale, cssW, cssH };

        const toDisp = (pt: Point2D): Point2D => ({
            x: offsetX + pt.x * scale,
            y: offsetY + pt.y * scale,
        });

        // 1. Source image
        ctx.drawImage(src, offsetX, offsetY, drawW, drawH);

        const dTL = toDisp(corners.topLeft);
        const dTR = toDisp(corners.topRight);
        const dBR = toDisp(corners.bottomRight);
        const dBL = toDisp(corners.bottomLeft);

        // 2. Darkened mask outside selected sheet quad
        ctx.save();
        ctx.fillStyle = "rgba(2, 6, 23, 0.58)";
        ctx.beginPath();
        ctx.rect(offsetX, offsetY, drawW, drawH);
        ctx.moveTo(dTL.x, dTL.y);
        ctx.lineTo(dTR.x, dTR.y);
        ctx.lineTo(dBR.x, dBR.y);
        ctx.lineTo(dBL.x, dBL.y);
        ctx.closePath();
        ctx.fill("evenodd");
        ctx.restore();

        // 3. Subtle CamScanner-style 3x3 inner perspective guide grid
        ctx.save();
        ctx.strokeStyle = "rgba(16, 185, 129, 0.32)";
        ctx.lineWidth = 1;
        for (const t of [1 / 3, 2 / 3]) {
            const topP = { x: dTL.x + (dTR.x - dTL.x) * t, y: dTL.y + (dTR.y - dTL.y) * t };
            const botP = { x: dBL.x + (dBR.x - dBL.x) * t, y: dBL.y + (dBR.y - dBL.y) * t };
            ctx.beginPath();
            ctx.moveTo(topP.x, topP.y);
            ctx.lineTo(botP.x, botP.y);
            ctx.stroke();

            const leftP = { x: dTL.x + (dBL.x - dTL.x) * t, y: dTL.y + (dBL.y - dTL.y) * t };
            const rightP = { x: dTR.x + (dBR.x - dTR.x) * t, y: dTR.y + (dBR.y - dTR.y) * t };
            ctx.beginPath();
            ctx.moveTo(leftP.x, leftP.y);
            ctx.lineTo(rightP.x, rightP.y);
            ctx.stroke();
        }
        ctx.restore();

        // 4. Crisp emerald polygon border
        ctx.save();
        ctx.strokeStyle = "#10b981";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(dTL.x, dTL.y);
        ctx.lineTo(dTR.x, dTR.y);
        ctx.lineTo(dBR.x, dBR.y);
        ctx.lineTo(dBL.x, dBL.y);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // 5. Draggable edge midpoint handles (CamScanner-style green pill handles)
        const mids = getEdgeMidpoints(corners);
        const edgeAngles: Record<EdgeKey, number> = {
            top: Math.atan2(dTR.y - dTL.y, dTR.x - dTL.x),
            right: Math.atan2(dBR.y - dTR.y, dBR.x - dTR.x),
            bottom: Math.atan2(dBL.y - dBR.y, dBL.x - dBR.x),
            left: Math.atan2(dTL.y - dBL.y, dTL.x - dBL.x),
        };
        for (const edge of ["top", "right", "bottom", "left"] as EdgeKey[]) {
            const p = toDisp(mids[edge]);
            const isActiveEdge = activeDrag?.kind === "edge" && activeDrag.edge === edge;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(edgeAngles[edge]);
            ctx.fillStyle = isActiveEdge ? "#34d399" : "#10b981";
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(-13, -4.5, 26, 9, 5);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }

        // 6. 4 corner precision crosshair target rings
        for (const key of CORNER_KEYS) {
            const p = toDisp(corners[key]);
            const isDraggingThis = activeDrag?.kind === "corner" && activeDrag.key === key;
            const r = isDraggingThis ? 18 : 14;
            ctx.save();
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fillStyle = isDraggingThis
                ? "rgba(16, 185, 129, 0.25)"
                : "rgba(16, 185, 129, 0.14)";
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = "#ffffff";
            ctx.stroke();
            ctx.lineWidth = 2;
            ctx.strokeStyle = "#10b981";
            ctx.stroke();

            // Center precision crosshair dot
            ctx.beginPath();
            ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
            ctx.fillStyle = "#10b981";
            ctx.fill();

            // Label chip slightly offset outside
            ctx.font = "900 9px ui-monospace, SFMono-Regular, Menlo, monospace";
            ctx.fillStyle = "#ffffff";
            ctx.strokeStyle = "rgba(2, 6, 23, 0.85)";
            ctx.lineWidth = 3;
            const label = CORNER_LABELS[key];
            const lx = key.includes("Left") ? p.x - 16 : p.x + 16;
            const ly = key.includes("top") ? p.y - 16 : p.y + 22;
            ctx.textAlign = "center";
            ctx.strokeText(label, lx, ly);
            ctx.fillText(label, lx, ly);
            ctx.restore();
        }

        // 7. Live 2.5x Magnifier Loupe in opposite top corner while dragging a corner handle
        if (activeDrag?.kind === "corner") {
            const pt = corners[activeDrag.key];
            const loupeR = 56;
            const isLeftSide = activeDrag.key === "topLeft" || activeDrag.key === "bottomLeft";
            const loupeCx = isLeftSide ? cssW - loupeR - 14 : loupeR + 14;
            const loupeCy = loupeR + 14;
            const sampleSpan = Math.max(48, Math.round(Math.min(frame.width, frame.height) * 0.13));

            ctx.save();
            ctx.beginPath();
            ctx.arc(loupeCx, loupeCy, loupeR, 0, Math.PI * 2);
            ctx.closePath();
            ctx.fillStyle = "#0f172a";
            ctx.fill();
            ctx.clip();

            ctx.drawImage(
                src,
                pt.x - sampleSpan / 2,
                pt.y - sampleSpan / 2,
                sampleSpan,
                sampleSpan,
                loupeCx - loupeR,
                loupeCy - loupeR,
                loupeR * 2,
                loupeR * 2
            );

            // Crosshair lines inside loupe
            ctx.strokeStyle = "rgba(16, 185, 129, 0.92)";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(loupeCx - 20, loupeCy);
            ctx.lineTo(loupeCx + 20, loupeCy);
            ctx.moveTo(loupeCx, loupeCy - 20);
            ctx.lineTo(loupeCx, loupeCy + 20);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(loupeCx, loupeCy, 7, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.beginPath();
            ctx.arc(loupeCx, loupeCy, loupeR, 0, Math.PI * 2);
            ctx.lineWidth = 3;
            ctx.strokeStyle = "#10b981";
            ctx.stroke();
            ctx.restore();
        }

        ctx.restore();
    }, [activeDrag, activeTab, corners, frame, getEdgeMidpoints, stageSize]);

    // Cache canonical warp (with fiducial auto-snap + bent-sheet unbending) for Step 2 Live Preview
    const warpedCanonical = useMemo(() => {
        if (activeTab !== "preview") return null;
        const luma = rgbaToLuma(frame.rgba, frame.width, frame.height);
        const { corners: snapped } = refineFiducialsFromManualCrop(
            luma,
            frame.width,
            frame.height,
            corners
        );
        const planar = warpSheetToCanonicalA4(frame.rgba, frame.width, frame.height, snapped);
        return unbendCurvedSheet(planar, OMR_CANONICAL_WIDTH_PX, OMR_CANONICAL_HEIGHT_PX).rgba;
    }, [activeTab, corners, frame]);

    useEffect(() => {
        if (activeTab !== "preview" || !warpedCanonical) return;
        const canvas = previewCanvasRef.current;
        if (!canvas) return;

        const effectiveMode: OmrEnhanceMode = compareOriginal ? "original" : enhanceMode;
        const processed = removeShadowsAndCorrectIllumination(
            warpedCanonical,
            OMR_CANONICAL_WIDTH_PX,
            OMR_CANONICAL_HEIGHT_PX,
            effectiveMode
        );
        const scale = 3;
        const w = Math.floor(OMR_CANONICAL_WIDTH_PX / scale);
        const h = Math.floor(OMR_CANONICAL_HEIGHT_PX / scale);
        const previewData = new Uint8ClampedArray(w * h * 4);
        const src = processed.correctedRgba;
        for (let y = 0; y < h; y++) {
            const sy = y * scale;
            for (let x = 0; x < w; x++) {
                const s = (sy * OMR_CANONICAL_WIDTH_PX + x * scale) * 4;
                const d = (y * w + x) * 4;
                previewData[d] = src[s]!;
                previewData[d + 1] = src[s + 1]!;
                previewData[d + 2] = src[s + 2]!;
                previewData[d + 3] = 255;
            }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
            ctx.putImageData(new ImageData(previewData, w, h), 0, 0);
        }
    }, [activeTab, compareOriginal, enhanceMode, warpedCanonical]);

    const pointerToImagePoint = (e: React.PointerEvent<HTMLCanvasElement>): {
        cssPt: Point2D;
        imgPt: Point2D;
    } => {
        const rect = e.currentTarget.getBoundingClientRect();
        const cssX = e.clientX - rect.left;
        const cssY = e.clientY - rect.top;
        const { offsetX, offsetY, scale } = transformRef.current;
        const imgPt = clampImgPt((cssX - offsetX) / scale, (cssY - offsetY) / scale);
        return { cssPt: { x: cssX, y: cssY }, imgPt };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const { cssPt, imgPt } = pointerToImagePoint(e);
        const { offsetX, offsetY, scale } = transformRef.current;
        const toDisp = (pt: Point2D) => ({
            x: offsetX + pt.x * scale,
            y: offsetY + pt.y * scale,
        });

        // 1. Prioritize nearest corner within generous 38px touch target
        let bestCorner: CornerKey | null = null;
        let bestCornerDist = 38;
        for (const key of CORNER_KEYS) {
            const dPt = toDisp(corners[key]);
            const dist = Math.hypot(cssPt.x - dPt.x, cssPt.y - dPt.y);
            if (dist < bestCornerDist) {
                bestCornerDist = dist;
                bestCorner = key;
            }
        }

        if (bestCorner) {
            e.currentTarget.setPointerCapture(e.pointerId);
            setActiveDrag({ kind: "corner", key: bestCorner });
            setNotice(null);
            return;
        }

        // 2. Otherwise check edge midpoints (34px radius)
        const mids = getEdgeMidpoints(corners);
        let bestEdge: EdgeKey | null = null;
        let bestEdgeDist = 34;
        for (const edge of ["top", "right", "bottom", "left"] as EdgeKey[]) {
            const dPt = toDisp(mids[edge]);
            const dist = Math.hypot(cssPt.x - dPt.x, cssPt.y - dPt.y);
            if (dist < bestEdgeDist) {
                bestEdgeDist = dist;
                bestEdge = edge;
            }
        }

        if (bestEdge) {
            e.currentTarget.setPointerCapture(e.pointerId);
            setActiveDrag({ kind: "edge", edge: bestEdge, lastPt: imgPt });
            setNotice(null);
        }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const cur = dragRef.current;
        if (!cur) return;
        const { imgPt } = pointerToImagePoint(e);

        if (cur.kind === "corner") {
            setCorners((prev) => ({ ...prev, [cur.key]: imgPt }));
            return;
        }

        const dx = imgPt.x - cur.lastPt.x;
        const dy = imgPt.y - cur.lastPt.y;
        setActiveDrag({ kind: "edge", edge: cur.edge, lastPt: imgPt });
        setCorners((prev) => {
            const shift = (p: Point2D) => clampImgPt(p.x + dx, p.y + dy);
            if (cur.edge === "top") {
                return { ...prev, topLeft: shift(prev.topLeft), topRight: shift(prev.topRight) };
            }
            if (cur.edge === "right") {
                return {
                    ...prev,
                    topRight: shift(prev.topRight),
                    bottomRight: shift(prev.bottomRight),
                };
            }
            if (cur.edge === "bottom") {
                return {
                    ...prev,
                    bottomRight: shift(prev.bottomRight),
                    bottomLeft: shift(prev.bottomLeft),
                };
            }
            return { ...prev, topLeft: shift(prev.topLeft), bottomLeft: shift(prev.bottomLeft) };
        });
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (dragRef.current) {
            try {
                e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
                // Ignore if already released
            }
            setActiveDrag(null);
        }
    };

    const handleRotate = (dir: "cw" | "ccw") => {
        const nextFrame = rotateFrame90(frame, dir);
        const nextCorners = rotateCorners90(corners, frame.width, frame.height, dir);
        setFrame(nextFrame);
        setCorners(nextCorners);
        setNotice(dir === "cw" ? "Rotated 90° right" : "Rotated 90° left");
    };

    const handleAutoSnap = () => {
        try {
            const probe = probeLiveCameraFrame(frame.rgba, frame.width, frame.height);
            if (probe.corners) {
                setCorners(probe.corners);
                setNotice("Auto-snapped onto all 4 black corner alignment boxes.");
            } else {
                setNotice(
                    "Could not auto-find all 4 boxes — drag each green circle onto a black corner box."
                );
            }
        } catch {
            setNotice("Drag each green circle onto the 4 black corner boxes.");
        }
    };

    const handleResetFull = () => {
        setCorners(buildDefaultInsetCorners(frame.width, frame.height, 0.06));
        setNotice("Reset crop to full sheet inset.");
    };

    const handleConfirm = async () => {
        if (submitting || busy) return;
        setSubmitting(true);
        try {
            await onConfirm({ frame, corners, enhanceMode });
        } finally {
            setSubmitting(false);
        }
    };

    const isWorking = submitting || busy;

    return (
        <div className="fixed inset-0 z-[60] bg-slate-950 text-white flex flex-col">
            {/* Top Bar */}
            <div className="px-4 py-3 bg-slate-950 border-b border-white/10 flex items-center justify-between gap-3 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))]">
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <Crop className="h-4 w-4 text-emerald-400 shrink-0" />
                        <h3 className="text-sm font-black truncate">{title}</h3>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">{subtitle}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <div className="inline-flex rounded-xl bg-white/10 p-0.5 border border-white/10">
                        <button
                            type="button"
                            onClick={() => setActiveTab("crop")}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors ${
                                activeTab === "crop"
                                    ? "bg-emerald-500 text-slate-950"
                                    : "text-slate-300 hover:text-white"
                            }`}
                        >
                            1. Crop
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab("preview")}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors ${
                                activeTab === "preview"
                                    ? "bg-emerald-500 text-slate-950"
                                    : "text-slate-300 hover:text-white"
                            }`}
                        >
                            2. Filter
                        </button>
                    </div>
                    <button
                        type="button"
                        onClick={onCancel}
                        aria-label="Close cropper"
                        className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {/* Interactive Canvas Stage */}
            <div
                ref={stageRef}
                className="relative flex-1 bg-slate-900 overflow-hidden flex items-center justify-center select-none"
            >
                {activeTab === "crop" ? (
                    <canvas
                        ref={cropCanvasRef}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        className="h-full w-full touch-none cursor-crosshair"
                    />
                ) : (
                    <div className="h-full w-full p-4 flex flex-col items-center justify-center gap-3 overflow-auto">
                        <canvas
                            ref={previewCanvasRef}
                            className="max-h-full max-w-full rounded-xl shadow-2xl border border-white/15 bg-white object-contain"
                        />
                        <button
                            type="button"
                            onClick={() => setCompareOriginal((v) => !v)}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-black border flex items-center gap-1.5 ${
                                compareOriginal
                                    ? "bg-amber-500 text-slate-950 border-amber-400"
                                    : "bg-white/10 text-slate-200 border-white/15 hover:bg-white/15"
                            }`}
                        >
                            <Eye className="h-3.5 w-3.5" />
                            {compareOriginal ? "Showing Original" : "Compare Original"}
                        </button>
                    </div>
                )}

                {notice && (
                    <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-slate-950/90 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold shadow-lg max-w-[92%] truncate">
                        {notice}
                    </div>
                )}
            </div>

            {/* Bottom CamScanner-Style Toolbar + Filter Strip */}
            <div className="bg-slate-950 border-t border-white/10 px-4 pt-2.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] space-y-2.5 shrink-0">
                {/* Enhancement Filter Presets */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400 shrink-0 mr-1" />
                    {ENHANCE_PRESETS.map((preset) => {
                        const active = enhanceMode === preset.id;
                        return (
                            <button
                                key={preset.id}
                                type="button"
                                title={preset.hint}
                                onClick={() => {
                                    setEnhanceMode(preset.id);
                                    setCompareOriginal(false);
                                }}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-black shrink-0 border transition-colors ${
                                    active
                                        ? "bg-emerald-500 text-slate-950 border-emerald-400"
                                        : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/10"
                                }`}
                            >
                                {preset.label}
                            </button>
                        );
                    })}
                </div>

                {/* Rotate / Auto-Snap / Full Frame + Primary Grade Action */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            disabled={isWorking}
                            onClick={() => handleRotate("ccw")}
                            className="h-10 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-bold flex items-center gap-1"
                            title="Rotate Left 90°"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Left</span>
                        </button>
                        <button
                            type="button"
                            disabled={isWorking}
                            onClick={() => handleRotate("cw")}
                            className="h-10 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-bold flex items-center gap-1"
                            title="Rotate Right 90°"
                        >
                            <RotateCw className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Right</span>
                        </button>
                        <button
                            type="button"
                            disabled={isWorking}
                            onClick={handleAutoSnap}
                            className="h-10 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-bold flex items-center gap-1 text-emerald-300"
                            title="Auto-detect 4 corner boxes"
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Auto-Snap</span>
                        </button>
                        <button
                            type="button"
                            disabled={isWorking}
                            onClick={handleResetFull}
                            className="h-10 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-[11px] font-bold flex items-center gap-1"
                            title="Reset to full sheet"
                        >
                            <Maximize className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">All</span>
                        </button>
                    </div>

                    <div className="flex items-center gap-2 flex-1 justify-end">
                        <button
                            type="button"
                            disabled={isWorking}
                            onClick={onCancel}
                            className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold text-slate-200"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={isWorking}
                            onClick={handleConfirm}
                            className="h-10 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg disabled:opacity-50"
                        >
                            {isWorking ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    <span>Grading...</span>
                                </>
                            ) : (
                                <>
                                    <Check className="h-4 w-4" />
                                    <span>Dewarp &amp; Grade</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

