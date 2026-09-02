// ============================================================
// DomainEvent — Base representation of all system-level events
// ============================================================

export interface DomainEvent<T = unknown> {
  readonly type: string;
  readonly payload: T;
  readonly timestamp: number;
}

export const EVENT_TYPES = {
  THEME_CHANGED: 'theme:changed',
  CONNECTIVITY_CHANGED: 'connectivity:changed',
  PERMISSION_GRANTED: 'permission:granted',
  PERMISSION_DENIED: 'permission:denied',
  DIALOG_OPENED: 'dialog:opened',
  DIALOG_CLOSED: 'dialog:closed',
  TOAST_SHOWN: 'toast:shown',
  NAVIGATION_CHANGED: 'navigation:changed',
  // Phase M4 Events
  DASHBOARD_OPENED: 'dashboard:opened',
  PACKAGE_OPENED: 'package:opened',
  STUDENT_OPENED: 'student:opened',
  RECENT_SEARCH_ADDED: 'search:added',
  WORKSPACE_RESUMED: 'workspace:resumed',
  WORKSPACE_CLOSED: 'workspace:closed',
  NOTES_SAVED: 'notes:saved',
  // Phase M5 Events
  DOWNLOAD_STARTED: 'download:started',
  DOWNLOAD_PAUSED: 'download:paused',
  DOWNLOAD_RESUMED: 'download:resumed',
  DOWNLOAD_COMPLETED: 'download:completed',
  DOWNLOAD_CANCELLED: 'download:cancelled',
  PACKAGE_VERIFIED: 'package:verified',
  PACKAGE_IMPORTED: 'package:imported',
  PACKAGE_DELETED: 'package:deleted',
  PACKAGE_ARCHIVED: 'package:archived',
  PACKAGE_CORRUPTED: 'package:corrupted',
  STORAGE_UPDATED: 'storage:updated',
  HEALTH_UPDATED: 'health:updated',
  // Phase M6 Events
  SESSION_STARTED: 'session:started',
  SESSION_PAUSED: 'session:paused',
  SESSION_RESUMED: 'session:resumed',
  SESSION_COMPLETED: 'session:completed',
  SESSION_LOCKED: 'session:locked',
  SESSION_CANCELLED: 'session:cancelled',
  SESSION_AUTO_SAVED: 'session:auto_saved',
  STUDENT_QUEUE_OPENED: 'queue:opened',
  STUDENT_FLAGGED: 'student:flagged',
  STUDENT_FLAG_REMOVED: 'student:flag_removed',
  SESSION_NOTE_ADDED: 'session:note_added',
  QUEUE_UPDATED: 'queue:updated',
  QUEUE_STATS_REFRESHED: 'queue:stats_refreshed',
  // Phase M7 Events: Intelligent Scanner & Camera Capture Engine
  CAMERA_STARTED: 'camera:started',
  CAMERA_STOPPED: 'camera:stopped',
  SHEET_DETECTED: 'sheet:detected',
  ALIGNMENT_IMPROVED: 'alignment:improved',
  AUTO_CAPTURED: 'scanner:auto_captured',
  MANUAL_CAPTURED: 'scanner:manual_captured',
  IMAGE_ENHANCED: 'scanner:image_enhanced',
  QR_DETECTED: 'qr:detected',
  QR_FAILED: 'qr:failed',
  CAPTURE_FAILED: 'scanner:capture_failed',
  CHECKPOINT_REACHED: 'scanner:checkpoint_reached',
  // Phase M8 Events: Computer Vision Recognition & Review Engine
  VISION_COMPLETED: 'vision:completed',
  VISION_FAILED: 'vision:failed',
  REVIEW_STARTED: 'review:started',
  CORRECTION_MADE: 'review:correction_made',
  REVIEW_COMPLETED: 'review:completed',
  SCORE_CALCULATED: 'score:calculated',
  // Phase M9 Events: Result Finalization, Vault & Sync Engine
  RESULT_FINALIZED: 'result:finalized',
  RESULT_QUEUED: 'result:queued',
  RESULT_SYNC_STARTED: 'result:sync_started',
  RESULT_SYNC_PROGRESS: 'result:sync_progress',
  RESULT_SYNCED: 'result:synced',
  RESULT_SYNC_FAILED: 'result:sync_failed',
  RESULT_RETRY_SCHEDULED: 'result:retry_scheduled',
  RESULT_CONFLICT_DETECTED: 'result:conflict_detected',
  RESULT_CONFLICT_RESOLVED: 'result:conflict_resolved',
  RESULT_ARCHIVED: 'result:archived',
} as const;

export type EventType = typeof EVENT_TYPES[keyof typeof EVENT_TYPES] | string;


