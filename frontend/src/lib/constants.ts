/**
 * Application-wide constants.
 * Never hardcode these values inline — always import from here.
 */

export const APP_NAME = "GenAlpha OMR";
export const APP_TAGLINE = "Examination Management Platform";
export const ORGANIZATION = "GenAlpha EdTech Solution Ltd.";

export const OMR_VARIANTS = [20, 40, 60, 80, 100] as const;
export type OmrVariant = (typeof OMR_VARIANTS)[number];

export const BUBBLE_OPTIONS = ["A", "B", "C", "D", "E"] as const;
export type BubbleOption = (typeof BUBBLE_OPTIONS)[number];

export const ACADEMIC_TERMS = [
  "First Term",
  "Second Term",
  "Third Term",
] as const;
export type AcademicTerm = (typeof ACADEMIC_TERMS)[number];

export const CLASS_LEVELS = [
  "Nursery 1",
  "Nursery 2",
  "Primary 1",
  "Primary 2",
  "Primary 3",
  "Primary 4",
  "Primary 5",
  "Primary 6",
  "JSS1",
  "JSS2",
  "JSS3",
  "SS1",
  "SS2",
  "SS3",
] as const;
export type ClassLevel = (typeof CLASS_LEVELS)[number];

export const USER_ROLES = {
  SUPER_ADMIN: "super_admin",
  ADMIN: "admin",
  EXAMINER: "examiner",
  VIEWER: "viewer",
} as const;
export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const EXAM_STATUSES = {
  DRAFT: "draft",
  PUBLISHED: "published",
  ARCHIVED: "archived",
} as const;

export const SHEET_STATUSES = {
  PENDING: "pending",
  APPROVED: "approved",
  DISPUTED: "disputed",
  VOIDED: "voided",
} as const;

export const PAGINATION_DEFAULT_LIMIT = 25;

export const QUERY_KEYS = {
  exams: "exams",
  exam: (id: string) => ["exam", id] as const,
  students: "students",
  student: (id: string) => ["student", id] as const,
  packages: "packages",
  package: (id: string) => ["package", id] as const,
  results: "results",
  result: (id: string) => ["result", id] as const,
  me: "me",
  tenant: "tenant",
} as const;
