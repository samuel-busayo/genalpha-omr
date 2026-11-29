import {
    ExpectedExamHint,
    LiveFrameProbeResult,
    OmrVisionProcessOutput,
    probeLiveCameraFrame,
    processOmrSheetFrame,
} from "../lib/omr/OmrVisionPipeline";
import type { OmrEnhanceMode, SheetCorners } from "../lib/omr/VisionGeometryEngine";

export type VisionWorkerRequest =
    | {
          id: number;
          type: "PROBE_FRAME";
          buffer: ArrayBuffer;
          width: number;
          height: number;
      }
    | {
          id: number;
          type: "PROCESS_SHEET";
          buffer: ArrayBuffer;
          width: number;
          height: number;
          expectedExam?: ExpectedExamHint;
          forceProcess?: boolean;
          manualCorners?: SheetCorners;
          enhanceMode?: OmrEnhanceMode;
      };

export type VisionWorkerResponse =
    | {
          id: number;
          type: "PROBE_RESULT";
          payload: LiveFrameProbeResult;
      }
    | {
          id: number;
          type: "PROCESS_RESULT";
          payload: OmrVisionProcessOutput;
      }
    | {
          id: number;
          type: "ERROR";
          error: string;
      };

self.onmessage = async (event: MessageEvent<VisionWorkerRequest>) => {
    const req = event.data;
    try {
        if (req.type === "PROBE_FRAME") {
            const rgba = new Uint8ClampedArray(req.buffer);
            const payload = probeLiveCameraFrame(rgba, req.width, req.height);
            const msg: VisionWorkerResponse = {
                id: req.id,
                type: "PROBE_RESULT",
                payload,
            };
            self.postMessage(msg);
            return;
        }

        if (req.type === "PROCESS_SHEET") {
            const rgba = new Uint8ClampedArray(req.buffer);
            const payload = await processOmrSheetFrame({
                rgba,
                width: req.width,
                height: req.height,
                expectedExam: req.expectedExam,
                forceProcess: req.forceProcess,
                manualCorners: req.manualCorners,
                enhanceMode: req.enhanceMode,
            });
            const transferables: Transferable[] = [];
            if (payload.ok && payload.reviewPreview?.data?.buffer) {
                transferables.push(payload.reviewPreview.data.buffer);
            }
            if (payload.ok && payload.cleanPreview?.data?.buffer) {
                transferables.push(payload.cleanPreview.data.buffer);
            }
            const msg: VisionWorkerResponse = {
                id: req.id,
                type: "PROCESS_RESULT",
                payload,
            };
            (self as unknown as Worker).postMessage(msg, transferables);
        }
    } catch (err: any) {
        const msg: VisionWorkerResponse = {
            id: req.id,
            type: "ERROR",
            error: err?.message || "OMR Vision Worker error",
        };
        self.postMessage(msg);
    }
};

