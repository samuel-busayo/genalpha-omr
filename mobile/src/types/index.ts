// ============================================================
// GenAlpha OMR Mobile — Shared TypeScript Types (Phase M2)
// ============================================================

// Re-export all auth-domain types from dedicated file
export * from './auth';

export type PackageStatus =
  | 'downloaded'
  | 'verified'
  | 'opened'
  | 'completed'
  | 'synced';

export type ResultStatus = 'pending' | 'retrying' | 'uploaded' | 'approved' | 'failed';

export type StudentMarkingStatus = 'not_marked' | 'partially_marked' | 'completed' | 'synced';

export type OptionMode = 'A-D' | 'A-E';

// ── Package Structures (matches backend geometry) ──────────────────────────────

export interface QrPayload {
  package_id: string;
  exam_id: string;
  student_id: string;
  version: number;
}

export interface BubbleNode {
  question_number: number;
  option: string;
  center_x: number;
  center_y: number;
  radius: number;
}

export interface LayoutManifest {
  version: number;
  paper: { name: string; width_mm: number; height_mm: number };
  registration_marks: { x: number; y: number }[];
  timing_marks: { x: number; y: number }[];
  qr_area: { x: number; y: number; width: number; height: number };
  candidate_area: { x: number; y: number; width: number; height: number };
  bubbles: BubbleNode[];
}

export interface StudentSnapshot {
  id: string;
  omr_id: string;
  name: string;
  class_name: string;
  arm?: string;
  qr_seed: string;
}

export interface ExamPackage {
  id: string;
  exam_id: string;
  exam_title: string;
  version: number;
  question_count: number;
  option_mode: OptionMode;
  student_count: number;
  package_hash: string;
  digital_signature: string;
  status: PackageStatus;
  created_at: string;
}

// ── Local Result Record ────────────────────────────────────────────────────────

export interface BubbleAnswer {
  question: number;
  selected_option: string | null;
}

export interface MarkingResult {
  id: string;
  package_id: string;
  student_id: string;
  marker_name: string;
  answers: BubbleAnswer[];
  score: number;
  total: number;
  revision: number;
  marked_at: string;
  sync_status: ResultStatus;
}

// ── Sync Queue Entry ───────────────────────────────────────────────────────────
export interface SyncQueueEntry {
  id: string;
  result_id: string;
  package_id: string;
  status: ResultStatus;
  attempts: number;
  last_error?: string;
  created_at: string;
}
