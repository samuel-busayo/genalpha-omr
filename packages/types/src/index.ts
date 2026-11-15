/**
 * Shared domain types for GenAlpha OMR.
 *
 * These types mirror the Rust structs/enums and are the single
 * source of truth for the API contract between backend and frontend/mobile.
 *
 * Import in frontend: import type { Tenant, Exam } from "@genalpha-omr/types"
 */

// ── Primitives ────────────────────────────────────────────────────────────────

export type UUID = string;
export type ISODateString = string;

// ── Enums ─────────────────────────────────────────────────────────────────────

export type UserRole = "super_admin" | "director" | "admin" | "examiner";

export type ExamStatus = "draft" | "published" | "archived";

export type SheetStatus = "pending" | "approved" | "disputed" | "voided";

export type SessionStatus = "in_progress" | "completed" | "synced" | "approved";

export type TenantPlan = "free" | "starter" | "pro" | "enterprise";

export type AcademicTerm = "First Term" | "Second Term" | "Third Term";

export type OmrVariant = 20 | 40 | 60 | 80 | 100;

export type BubbleOption = "A" | "B" | "C" | "D" | "E";

// ── Domain Entities ───────────────────────────────────────────────────────────

export interface Tenant {
  id: UUID;
  name: string;
  slug: string;
  logo_url: string | null;
  theme_primary: string;
  theme_secondary: string;
  contact_email: string;
  contact_phone: string | null;
  is_active: boolean;
  plan: TenantPlan;
  plan_expires_at: ISODateString | null;
  created_at: ISODateString;
  updated_at: ISODateString;
}

export interface User {
  id: UUID;
  tenant_id: UUID | null;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  email_verified: boolean;
  last_login_at: ISODateString | null;
  created_at: ISODateString;
}

export interface Exam {
  id: UUID;
  tenant_id: UUID;
  title: string;
  subject: string;
  class_level: string;
  arm: string | null;
  academic_year: string;
  term: AcademicTerm;
  duration_mins: number;
  total_questions: number;
  omr_variant: OmrVariant;
  instructions: string | null;
  status: ExamStatus;
  created_by: UUID | null;
  published_at: ISODateString | null;
  created_at: ISODateString;
  updated_at: ISODateString;
}

export interface AnswerKey {
  exam_id: UUID;
  question_no: number;
  correct_option: BubbleOption;
  marks: number;
}

export interface Student {
  id: UUID;
  tenant_id: UUID;
  admission_no: string;
  full_name: string;
  class_level: string;
  arm: string | null;
  gender: "male" | "female" | "other" | null;
  schmgt_student_id: string | null;
  is_active: boolean;
  created_at: ISODateString;
}

export interface ExamEnrolment {
  id: UUID;
  exam_id: UUID;
  student_id: UUID;
  tenant_id: UUID;
  qr_code_data: string;
  seat_number: number | null;
  created_at: ISODateString;
  // Joined
  student?: Student;
}

export interface ExamPackage {
  id: UUID;
  tenant_id: UUID;
  exam_id: UUID;
  version: number;
  download_url: string;
  download_count: number;
  is_valid: boolean;
  created_at: ISODateString;
  expires_at: ISODateString | null;
  // Joined
  exam?: Exam;
}

export interface MarkingSession {
  id: UUID;
  tenant_id: UUID;
  exam_id: UUID;
  package_id: UUID;
  device_id: string;
  marked_by: UUID | null;
  started_at: ISODateString;
  completed_at: ISODateString | null;
  synced_at: ISODateString | null;
  status: SessionStatus;
}

export interface MarkedSheet {
  id: UUID;
  tenant_id: UUID;
  session_id: UUID;
  student_id: UUID;
  exam_id: UUID;
  raw_answers: Record<string, BubbleOption>;
  computed_score: number | null;
  total_questions: number;
  status: SheetStatus;
  marked_at: ISODateString;
  synced_at: ISODateString | null;
  approved_at: ISODateString | null;
  approved_by: UUID | null;
  // Joined
  student?: Student;
}

// ── API Contract Types ─────────────────────────────────────────────────────────

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: "Bearer";
  expires_in: number;
}

export interface AuthUser extends Omit<User, "tenant_id"> {
  tenant_id: UUID | null;
}

export interface LoginResponse {
  user: AuthUser;
  tokens: AuthTokens;
}

// ── Exam Package Payload (mobile app deserializes this) ───────────────────────

export interface ExamPackagePayload {
  version: number;
  exam: Pick<Exam, "id" | "title" | "subject" | "class_level" | "academic_year" | "term" | "duration_mins" | "total_questions" | "omr_variant" | "instructions">;
  students: Array<Pick<Student, "id" | "full_name" | "admission_no"> & { qr_code_data: string }>;
  answer_key: Record<string, BubbleOption>;
  omr_template: `variant_${OmrVariant}`;
  scoring_rules: {
    marks_per_correct: number;
    negative: boolean;
  };
  hmac: string;
  expires_at: ISODateString;
}
