// ============================================================
// StartScannerCommand — Initialize camera and start a scan session
// ============================================================

import type { Command } from './Command';
import { cameraSession } from '@/services/CameraSession';
import { cameraManager } from '@/services/CameraManager';
import { useScannerStore } from '@/store/scannerStore';
import type { ScanSession } from '@/types/workspace';

export interface StartScannerPayload {
  studentId: string;
  packageId: string;
  markingSessionId?: string;
}

export class StartScannerCommand implements Command<ScanSession, StartScannerPayload> {
  async execute(payload: StartScannerPayload): Promise<ScanSession> {
    await cameraManager.initialize();
    const session = await cameraSession.startSession(payload.studentId, payload.packageId, payload.markingSessionId);
    useScannerStore.getState().setSessionState('initializing');
    return session;
  }
}

export const startScannerCommand = new StartScannerCommand();
