// ── All imports hoisted to top (ESLint: import/first) ─────────────────────────
import { logger } from '@/utils/logger';
import { secureStorage } from '@/storage/secureStorage';
import { sessionService } from '@/services/SessionService';
import { connectivityService } from '@/services/ConnectivityService';
import { eventBus } from '@/events';
import { analyticsService } from '@/services/AnalyticsService';
import { notificationService } from '@/services/NotificationService';

// Phase M4
import { packageService } from '@/services/PackageService';
import { storageService } from '@/services/StorageService';
import { productivityService } from '@/services/ProductivityService';
import { searchEngine } from '@/services/SearchEngine';
import { authenticationWorkflow } from '@/workflows/AuthenticationWorkflow';
import { dashboardWorkflow } from '@/workflows/DashboardWorkflow';
import { packageWorkflow } from '@/workflows/PackageWorkflow';
import { studentWorkflow } from '@/workflows/StudentWorkflow';

// Phase M5
import { packageDownloadService } from '@/services/PackageDownloadService';
import { downloadManager } from '@/services/DownloadManager';
import { packageImporter } from '@/services/PackageImporter';
import { packageHealthService } from '@/services/PackageHealthService';
import { storageManager } from '@/services/StorageManager';
import { packageValidator } from '@/domain/package/validators/PackageValidator';
import { downloadWorkflow } from '@/workflows/DownloadWorkflow';
import { verificationWorkflow } from '@/workflows/VerificationWorkflow';
import { importWorkflow } from '@/workflows/ImportWorkflow';
import { storageWorkflow } from '@/workflows/StorageWorkflow';
import { packageUpdateWorkflow } from '@/workflows/PackageUpdateWorkflow';
import { healthWorkflow } from '@/workflows/HealthWorkflow';

// Phase M6
import { queueManager } from '@/services/QueueManager';
import { sessionManager } from '@/services/SessionManager';
import { resumeManager } from '@/services/ResumeManager';
import { sessionTimer } from '@/services/SessionTimer';
import { sessionValidator } from '@/services/SessionValidator';
import { sessionHistoryService } from '@/services/SessionHistoryService';
import { queueWorkflow } from '@/workflows/QueueWorkflow';
import { sessionWorkflow } from '@/workflows/SessionWorkflow';
import { resumeWorkflow } from '@/workflows/ResumeWorkflow';
import { analyticsWorkflow } from '@/workflows/AnalyticsWorkflow';

// Phase M7
import { cameraPermissionService } from '@/services/CameraPermissionService';
import { cameraManager } from '@/services/CameraManager';
import { cameraSession } from '@/services/CameraSession';
import { captureController } from '@/services/CaptureController';
import { frameProcessor } from '@/services/FrameProcessor';
import { lightingAnalyzer } from '@/services/LightingAnalyzer';
import { imageEnhancementService } from '@/services/ImageEnhancementService';
import { perspectiveCorrectionService } from '@/services/PerspectiveCorrectionService';
import { scannerWorkflow } from '@/workflows/ScannerWorkflow';
import { captureWorkflow } from '@/workflows/CaptureWorkflow';
import { enhancementWorkflow } from '@/workflows/EnhancementWorkflow';
import { checkpointWorkflow } from '@/workflows/CheckpointWorkflow';

// Phase M8
import { mockVisionProvider } from '@/domain/vision/MockVisionProvider';
import { openCVVisionProvider } from '@/domain/vision/OpenCVVisionProvider';
import { visionEngine } from '@/services/VisionEngine';
import { confidenceEngine } from '@/services/ConfidenceEngine';
import { scoringEngine } from '@/services/ScoringEngine';
import { reviewEngine } from '@/services/ReviewEngine';
import { recognitionWorkflow } from '@/workflows/RecognitionWorkflow';
import { reviewWorkflow } from '@/workflows/ReviewWorkflow';
import { scoringWorkflow } from '@/workflows/ScoringWorkflow';
import { attemptWorkflow } from '@/workflows/AttemptWorkflow';

// Phase M9
import { resultFinalizationValidator } from '@/services/ResultFinalizationValidator';
import { resultIntegrityService } from '@/services/ResultIntegrityService';
import { resultPayloadBuilder } from '@/services/ResultPayloadBuilder';
import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { syncQueueEngine } from '@/services/SyncQueueEngine';
import { retryPolicy } from '@/services/RetryPolicy';
import { syncEngine } from '@/services/SyncEngine';
import { conflictEngine } from '@/services/ConflictEngine';
import { resultFinalizationWorkflow } from '@/workflows/ResultFinalizationWorkflow';
import { resultSyncWorkflow } from '@/workflows/ResultSyncWorkflow';
import { resultHistoryWorkflow } from '@/workflows/ResultHistoryWorkflow';
import { conflictResolutionWorkflow } from '@/workflows/ConflictResolutionWorkflow';
import { databaseIntegrityService } from '@/services/DatabaseIntegrityService';

// Phase M12
import { diagnosticsExportService } from '@/services/DiagnosticsExportService';

// ─────────────────────────────────────────────────────────────────────────────

const log = logger.create('ServiceContainer');

class ServiceContainer {
  private services = new Map<string, any>(); // eslint-disable-line @typescript-eslint/no-explicit-any

  /**
   * Register a dependency instance.
   */
  register<T>(token: string, instance: T): void {
    if (this.services.has(token)) {
      log.warn(`Service ${token} is already registered. Overwriting...`);
    }
    this.services.set(token, instance);
    log.debug(`Registered service: ${token}`);
  }

  /**
   * Resolve a registered dependency instance.
   */
  resolve<T>(token: string): T {
    const instance = this.services.get(token);
    if (!instance) {
      const errorMsg = `Service container could not resolve service: ${token}`;
      log.error(errorMsg);
      throw new Error(errorMsg);
    }
    return instance as T;
  }

  /**
   * Reset all services.
   */
  reset(): void {
    this.services.clear();
    log.info('Service container reset');
  }
}

export const serviceContainer = new ServiceContainer();

// ── Core ──────────────────────────────────────────────────────────────────────
serviceContainer.register('Logger', logger);
serviceContainer.register('Storage', secureStorage);
serviceContainer.register('EventBus', eventBus);
serviceContainer.register('Session', sessionService);
serviceContainer.register('Connectivity', connectivityService);
serviceContainer.register('Analytics', analyticsService);
serviceContainer.register('Notification', notificationService);

// ── Phase M4 services ─────────────────────────────────────────────────────────
serviceContainer.register('PackageService', packageService);
serviceContainer.register('StorageService', storageService);
serviceContainer.register('ProductivityService', productivityService);
serviceContainer.register('SearchEngine', searchEngine);

// ── Phase M4 workflows ────────────────────────────────────────────────────────
serviceContainer.register('AuthenticationWorkflow', authenticationWorkflow);
serviceContainer.register('DashboardWorkflow', dashboardWorkflow);
serviceContainer.register('PackageWorkflow', packageWorkflow);
serviceContainer.register('StudentWorkflow', studentWorkflow);

// ── Phase M5 services ─────────────────────────────────────────────────────────
serviceContainer.register('PackageDownloadService', packageDownloadService);
serviceContainer.register('DownloadManager', downloadManager);
serviceContainer.register('PackageImporter', packageImporter);
serviceContainer.register('PackageHealthService', packageHealthService);
serviceContainer.register('StorageManager', storageManager);
serviceContainer.register('PackageValidator', packageValidator);

// ── Phase M5 workflows ────────────────────────────────────────────────────────
serviceContainer.register('DownloadWorkflow', downloadWorkflow);
serviceContainer.register('VerificationWorkflow', verificationWorkflow);
serviceContainer.register('ImportWorkflow', importWorkflow);
serviceContainer.register('StorageWorkflow', storageWorkflow);
serviceContainer.register('PackageUpdateWorkflow', packageUpdateWorkflow);
serviceContainer.register('HealthWorkflow', healthWorkflow);

// ── Phase M6: Student Queue & Marking Session Engine ─────────────────────────
serviceContainer.register('QueueManager', queueManager);
serviceContainer.register('SessionManager', sessionManager);
serviceContainer.register('ResumeManager', resumeManager);
serviceContainer.register('SessionTimer', sessionTimer);
serviceContainer.register('SessionValidator', sessionValidator);
serviceContainer.register('SessionHistoryService', sessionHistoryService);
serviceContainer.register('QueueWorkflow', queueWorkflow);
serviceContainer.register('SessionWorkflow', sessionWorkflow);
serviceContainer.register('ResumeWorkflow', resumeWorkflow);
serviceContainer.register('AnalyticsWorkflow', analyticsWorkflow);

// ── Phase M7: Intelligent Scanner & Camera Capture Engine ────────────────────
serviceContainer.register('CameraPermissionService', cameraPermissionService);
serviceContainer.register('CameraManager', cameraManager);
serviceContainer.register('CameraSession', cameraSession);
serviceContainer.register('CaptureController', captureController);
serviceContainer.register('FrameProcessor', frameProcessor);
serviceContainer.register('LightingAnalyzer', lightingAnalyzer);
serviceContainer.register('ImageEnhancementService', imageEnhancementService);
serviceContainer.register('PerspectiveCorrectionService', perspectiveCorrectionService);
serviceContainer.register('ScannerWorkflow', scannerWorkflow);
serviceContainer.register('CaptureWorkflow', captureWorkflow);
serviceContainer.register('EnhancementWorkflow', enhancementWorkflow);
serviceContainer.register('CheckpointWorkflow', checkpointWorkflow);

// ── Phase M8: Computer Vision Recognition & Review Engine ─────────────────────
serviceContainer.register('MockVisionProvider', mockVisionProvider);
serviceContainer.register('OpenCVVisionProvider', openCVVisionProvider);
serviceContainer.register('VisionEngine', visionEngine);
serviceContainer.register('ConfidenceEngine', confidenceEngine);
serviceContainer.register('ScoringEngine', scoringEngine);
serviceContainer.register('ReviewEngine', reviewEngine);
serviceContainer.register('RecognitionWorkflow', recognitionWorkflow);
serviceContainer.register('ReviewWorkflow', reviewWorkflow);
serviceContainer.register('ScoringWorkflow', scoringWorkflow);
serviceContainer.register('AttemptWorkflow', attemptWorkflow);

// ── Phase M9: Result Finalization, Vault & Sync Engine ────────────────────────
serviceContainer.register('ResultFinalizationValidator', resultFinalizationValidator);
serviceContainer.register('ResultIntegrityService', resultIntegrityService);
serviceContainer.register('ResultPayloadBuilder', resultPayloadBuilder);
serviceContainer.register('ResultVaultRepository', resultVaultRepository);
serviceContainer.register('SyncQueueEngine', syncQueueEngine);
serviceContainer.register('RetryPolicy', retryPolicy);
serviceContainer.register('SyncEngine', syncEngine);
serviceContainer.register('ConflictEngine', conflictEngine);
serviceContainer.register('ResultFinalizationWorkflow', resultFinalizationWorkflow);
serviceContainer.register('ResultSyncWorkflow', resultSyncWorkflow);
serviceContainer.register('ResultHistoryWorkflow', resultHistoryWorkflow);
serviceContainer.register('ConflictResolutionWorkflow', conflictResolutionWorkflow);
serviceContainer.register('DatabaseIntegrityService', databaseIntegrityService);

// ── Phase M12: Production Observability ────────────────────────────────────────
serviceContainer.register('DiagnosticsExportService', diagnosticsExportService);

export default serviceContainer;
