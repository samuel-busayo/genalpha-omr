// ============================================================
// Workspace Types — Package, Student, Notes, Activity, Productivity
// ============================================================

export type PackageStatus = 'ready' | 'in_progress' | 'completed' | 'synced';

export interface PackageRecord {
  id: string;
  title: string;
  subject: string;
  className: string;
  session: string;
  term: string;
  teacherName: string;
  questionCount: number;
  optionMode: string;
  downloadDate: number;
  sizeBytes: number;
  completionPercent: number;
  isFavorite: boolean;
  isRecent: boolean;
  lastOpenedAt?: number;
  status: PackageStatus;
}

export type StudentStatus = 'not_started' | 'in_progress' | 'completed' | 'queued' | 'synced';

export interface StudentRecord {
  id: string;
  packageId: string;
  name: string;
  rollNumber: string;
  omrId: string;
  admissionNumber: string;
  status: StudentStatus;
  score?: number;
  totalScore?: number;
  photoUrl?: string;
  completionTimestamp?: number;
}

export type NoteType = 'absent' | 'damaged' | 'replacement' | 'late' | 'requires_review' | 'general';

export interface ExaminerNote {
  id: string;
  studentId: string;
  packageId: string;
  noteType: NoteType;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface ActivityRecord {
  id: string;
  eventType: string;
  title: string;
  description: string;
  metadata?: Record<string, unknown>;
  createdAt: number;
}

export interface WeeklyProductivity {
  day: string;
  count: number;
}

export interface ProductivityMetrics {
  packagesOpened: number;
  studentsReviewed: number;
  totalTimeSeconds: number;
  lastActiveDate: string;
  streakDays: number;
  weeklyData: WeeklyProductivity[];
}

export interface FilterOptions {
  status?: string;
  subject?: string;
  className?: string;
  session?: string;
  term?: string;
  favoritesOnly?: boolean;
  recentsOnly?: boolean;
}

export type SortOption =
  | 'alphabetical'
  | 'recently_opened'
  | 'completion'
  | 'newest'
  | 'oldest'
  | 'student_count';

export interface SearchResult {
  type: 'package' | 'student' | 'exam';
  id: string;
  title: string;
  subtitle: string;
  metadata?: string;
}

// ── Phase M6 Types ────────────────────────────────────────────────────────────

export type MarkingSessionState =
  | 'waiting'
  | 'ready'
  | 'opened'
  | 'in_progress'
  | 'paused'
  | 'review_pending'
  | 'completed'
  | 'locked'
  | 'cancelled';

export type StudentQueueStatus =
  | 'not_started'
  | 'ready'
  | 'in_progress'
  | 'paused'
  | 'completed'
  | 'locked'
  | 'absent'
  | 'replacement'
  | 'requires_review';

export type StudentFlag =
  | 'absent'
  | 'replacement'
  | 'damaged'
  | 'incomplete'
  | 'requires_review'
  | 'late_submission'
  | 'special_case';

export type SessionNoteCategory =
  | 'general'
  | 'damaged'
  | 'attendance'
  | 'behaviour'
  | 'replacement'
  | 'technical';

export interface MarkingSession {
  id: string;
  packageId: string;
  studentId: string;
  examId: string;
  examinerId: string;
  markerName: string;
  startedAt: number;
  lastActiveAt: number;
  completedAt?: number;
  state: MarkingSessionState;
  durationSeconds: number;
  revisionCount: number;
  currentQuestion: number;
  notes?: string;
  isLocked: boolean;
}

export interface SessionEvent {
  id: string;
  sessionId: string;
  eventType: string;
  fromState?: MarkingSessionState;
  toState?: MarkingSessionState;
  payload?: Record<string, unknown>;
  createdAt: number;
}

export interface StudentFlagRecord {
  id: string;
  studentId: string;
  packageId: string;
  flag: StudentFlag;
  notes?: string;
  createdAt: number;
}

export interface StudentHistoryRecord {
  id: string;
  studentId: string;
  packageId: string;
  sessionId?: string;
  eventType: string;
  description: string;
  metadata?: Record<string, unknown>;
  createdAt: number;
}

export interface QueueStatistics {
  packageId: string;
  totalStudents: number;
  completed: number;
  inProgress: number;
  paused: number;
  absent: number;
  replacement: number;
  requiresReview: number;
  notStarted: number;
  averageTimeSeconds: number;
  completionPercent: number;
  updatedAt: number;
}

export interface ResumeStateRecord {
  id: 'singleton';
  lastPackageId?: string;
  lastStudentId?: string;
  lastSessionId?: string;
  lastScreenPath?: string;
  lastQuestion: number;
  updatedAt: number;
}

export type QueueSortOption =
  | 'alphabetical'
  | 'admission_number'
  | 'omr_number'
  | 'completion'
  | 'recently_opened'
  | 'recently_updated';

export type QueueFilterOption =
  | 'all'
  | 'completed'
  | 'incomplete'
  | 'paused'
  | 'absent'
  | 'requires_review'
  | 'locked'
  | 'replacement'
  | 'recently_opened';

// ── Phase M7 Types: Intelligent Scanner & Camera Capture ──────────────────────

export type ScanSessionState =
  | 'idle'
  | 'initializing'
  | 'ready'
  | 'detecting'
  | 'aligned'
  | 'capturing'
  | 'processing'
  | 'completed'
  | 'failed';

export type CheckpointName =
  | 'camera_ready'
  | 'sheet_detected'
  | 'aligned'
  | 'captured'
  | 'enhanced'
  | 'forwarded';

export type CaptureMethod = 'auto' | 'manual';
export type FlashMode = 'auto' | 'on' | 'off' | 'torch';

export interface ImageQualityMetrics {
  blurScore: number;         // 0.0 (blurry) to 1.0 (sharp)
  brightness: number;        // 0.0 (dark) to 1.0 (overexposed)
  contrast: number;          // 0.0 to 1.0
  rotation: number;          // degrees off-axis (-45 to 45)
  perspectiveScore: number;  // 0.0 (distorted) to 1.0 (flat)
  allCornersVisible: boolean;
  isStable: boolean;
  occupancyPercent: number;  // % of frame covered by sheet
}

export interface QRPayload {
  packageId: string;
  examId: string;
  studentId: string;
  sheetId: string;
  templateVersion: string;
  validationHash: string;
}

export interface ScanAttempt {
  id: string;
  scanSessionId: string;
  attemptNumber: number;
  timestamp: number;
  captureTimeMs: number;
  blurScore: number;
  brightness: number;
  rotation: number;
  perspectiveScore: number;
  processingTimeMs: number;
  captureMethod: CaptureMethod;
  outcome: 'success' | 'failed' | 'retake';
  imagePath?: string;
  enhancedImagePath?: string;
}

export interface ScanSession {
  id: string;
  studentId: string;
  packageId: string;
  markingSessionId?: string;
  state: ScanSessionState;
  startedAt: number;
  completedAt?: number;
  attemptCount: number;
  bestAttemptId?: string;
  qrPayload?: QRPayload;
}

export interface ScanCheckpoint {
  id: string;
  scanSessionId: string;
  name: CheckpointName;
  reachedAt: number;
  metadata?: Record<string, unknown>;
}

export interface ScannerSettings {
  id: 'singleton';
  flashMode: FlashMode;
  autoCaptureEnabled: boolean;
  gridEnabled: boolean;
  autoEnhanceEnabled: boolean;
  captureQuality: number;
  stabilityDurationMs: number;
  blurThreshold: number;
  brightnessMin: number;
  brightnessMax: number;
}

// ── Phase M8 Types: Computer Vision Recognition & Review Engine ──────────────

export type AnswerState =
  | 'filled'
  | 'empty'
  | 'double_filled'
  | 'smudged'
  | 'unreadable'
  | 'partial';

export type ReviewState = 'accepted' | 'corrected' | 'voided' | 'pending';
export type VisionProviderType = 'mock' | 'opencv' | 'ai';

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AnswerRecord {
  id: string;
  resultId: string;
  questionNumber: number;
  detectedAnswer: string | null;
  state: AnswerState;
  confidence: number; // 0.0 to 1.0
  reviewState: ReviewState;
  correctedAnswer?: string;
  correctedBy?: string;
  correctedAt?: number;
  correctionReason?: string;
  bbox?: BoundingBox;
}

export interface VisionResult {
  id: string;
  scanSessionId: string;
  studentId: string;
  packageId: string;
  provider: VisionProviderType;
  analysisStartedAt: number;
  analysisCompletedAt: number;
  processingTimeMs: number;
  overallConfidence: number;
  warningCount: number;
  warnings: string[];
  isReviewed: boolean;
  questionCount: number;
  imagePath: string;
  enhancedImagePath?: string;
  answers?: AnswerRecord[];
}

export interface CorrectionRecord {
  id: string;
  resultId: string;
  questionNumber: number;
  originalAnswer: string | null;
  correctedAnswer: string;
  examinerId: string;
  timestamp: number;
  reason?: string;
}

export interface ScoreRecord {
  id: string;
  resultId: string;
  studentId: string;
  packageId: string;
  totalQuestions: number;
  answered: number;
  correct: number;
  wrong: number;
  voided: number;
  score: number;
  maxScore: number;
  percentage: number;
  calculatedAt: number;
}

export interface VisionAttempt {
  id: string;
  scanSessionId: string;
  resultId: string;
  attemptNumber: number;
  provider: VisionProviderType;
  overallConfidence: number;
  createdAt: number;
  isSelected: boolean;
}

// ── Phase M9 Types: Result Finalization, Vault & Sync Engine ────────────────

export type SyncStatus =
  | 'draft'
  | 'finalized'
  | 'queued'
  | 'syncing'
  | 'synced'
  | 'retrying'
  | 'conflict'
  | 'failed'
  | 'archived';

export type ConflictType =
  | 'duplicate_result'
  | 'revision_mismatch'
  | 'hash_mismatch'
  | 'package_mismatch'
  | 'student_mismatch';

export type ConflictResolutionState =
  | 'unresolved'
  | 'resolved_keep_local'
  | 'resolved_accept_server'
  | 'resolved_admin_required';

export interface FinalizedResultItem {
  questionNumber: number;
  originalValue: string | null;
  correctedValue: string | null;
  confidence: number;
  bubbleState: string | null;
}

export interface FinalizedResultPayload {
  manifestHash: string;
  examId: string;
  markerName: string;
  deviceId: string;
  signature: string;
  sheets: {
    studentId: string;
    items: FinalizedResultItem[];
  }[];
}

export interface FinalizedResult {
  id: string;
  resultId: string;
  packageId: string;
  packageVersion: number;
  examId: string;
  studentId: string;
  studentOmrId: string;
  studentName: string;
  admissionNumber: string;
  schoolTenantId?: string;
  subject: string;
  className: string;
  examinerId: string;
  markerName: string;
  deviceId: string;
  markingSessionId?: string;
  scanAttemptId?: string;
  visionProvider: string;
  recognitionTimestamp: number;
  reviewTimestamp: number;
  finalizedAt: number;
  questionCount: number;
  optionMode: string;
  score: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  voidCount: number;
  revision: number;
  integrityHash: string;
  syncState: SyncStatus;
  payload: FinalizedResultPayload;
}

export interface ResultRevision {
  id: string;
  finalizedResultId: string;
  revision: number;
  previousHash?: string;
  newHash: string;
  changedBy: string;
  reason: string;
  changes: Record<string, unknown>;
  createdAt: number;
}

export interface ServerAcknowledgement {
  resultPackageId: string;
  status: string;
  checksum: string;
  serverTimestamp?: number;
}

export interface ResultSyncQueueItem {
  id: string;
  finalizedResultId: string;
  idempotencyKey: string;
  revision: number;
  priority: number;
  status: 'queued' | 'syncing' | 'synced' | 'retrying' | 'conflict' | 'failed';
  attemptCount: number;
  lastAttemptAt?: number;
  nextRetryAt?: number;
  lastError?: string;
  serverAcknowledgement?: ServerAcknowledgement;
  createdAt: number;
  updatedAt: number;
}

export interface ResultConflictRecord {
  id: string;
  finalizedResultId: string;
  localRevision: number;
  serverRevision?: number;
  localHash: string;
  serverHash?: string;
  conflictType: ConflictType;
  details?: Record<string, unknown>;
  resolutionState: ConflictResolutionState;
  createdAt: number;
  resolvedAt?: number;
}

export interface FinalizationValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

