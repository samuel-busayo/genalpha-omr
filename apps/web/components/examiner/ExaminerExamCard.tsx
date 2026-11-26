"use client";

import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { formatOmrDuration } from "@/lib/utils";
import {
  AlertTriangle,
  ArrowRight,
  Barcode,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  KeyRound,
  PackageCheck,
  ScanLine,
  UploadCloud,
  UserCheck,
  Users,
} from "lucide-react";

export interface ExaminerPortalExamSummary {
  id: string;
  title: string;
  examCode: string;
  status: string;
  markingMode: "MANUAL" | "AUTOMATIC";
  sessionName: string;
  termName: string;
  durationMinutes: number;
  totalQuestions: number;
  optionsCount: number;
  totalMarks: number;
  passingScore: number;
  examDate: string | null;
  subject: { id: string; name: string; code: string } | null;
  class: { id: string; name: string } | null;
  classArm: { id: string; name: string } | null;
  isAssignedToMe: boolean;
  isOpenCampusExam: boolean;
  assignmentScope: "ASSIGNED_TO_YOU" | "OPEN_CAMPUS" | "ASSIGNED_TO_OTHER";
  assignedExaminer: { id: string; examinerCode: string | null; name: string } | null;
  enrolledCount: number;
  answerKeyConfiguredCount: number;
  keyReady: boolean;
  latestPackage: {
    id: string;
    version: number;
    packageHash: string;
    createdAt: string;
  } | null;
  gradedSheetsCount: number;
  rejectedSheetsCount?: number;
  gradingClosed?: boolean;
  flaggedSheetsCount: number;
  passedSheetsCount: number;
  lastResultAt: string | null;
  syncBatchesCount: number;
  mySyncBatchesCount: number;
  myUploadedSheetsCount: number;
  latestSyncAt: string | null;
  latestSyncDevice: string | null;
  latestSyncUploader: string | null;
  openConflictsCount: number;
  resolvedConflictsCount: number;
  issuedSheetsCount: number;
  autoGradedSheetsCount: number;
  createdAt: string;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return "Not synced yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not synced yet";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getExamStatusBadgeClass(status: string): string {
  switch (status) {
    case "PUBLISHED":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "ACTIVE":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "COMPLETED":
      return "bg-purple-100 text-purple-800 border-purple-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export function ExaminerExamCard({
  exam,
  themePrimary,
}: {
  exam: ExaminerPortalExamSummary;
  themePrimary?: string | null;
}) {
  const denom = Math.max(1, exam.enrolledCount || exam.gradedSheetsCount);
  const gradingPct = exam.enrolledCount
    ? Math.min(100, Math.round((exam.gradedSheetsCount / denom) * 100))
    : exam.gradedSheetsCount > 0
      ? 100
      : 0;
  const keyPct = Math.min(
    100,
    Math.round((exam.answerKeyConfiguredCount / Math.max(1, exam.totalQuestions)) * 100)
  );
  const accentColor = themePrimary || undefined;

  const assignmentBadge =
    exam.assignmentScope === "ASSIGNED_TO_YOU" ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/20 px-2.5 py-0.5 text-[11px] font-bold text-primary">
        <UserCheck className="w-3 h-3" />
        Assigned to You
      </span>
    ) : exam.assignmentScope === "OPEN_CAMPUS" ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
        <Users className="w-3 h-3" />
        Open Campus Exam
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
        Assigned: {exam.assignedExaminer?.name || "Colleague"}
      </span>
    );

  return (
    <Card className="rounded-3xl border-slate-200/80 hover:border-primary/40 hover:shadow-md transition-all bg-white shadow-xs">
      <CardContent className="p-5 sm:p-6 space-y-4">
        {/* Top Metadata & Badges */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {assignmentBadge}
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${getExamStatusBadgeClass(
                  exam.status
                )}`}
              >
                {exam.gradingClosed ? "Completed • Closed" : exam.status}
              </span>
              {(exam.rejectedSheetsCount || 0) > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700">
                  {exam.rejectedSheetsCount} Admin Rejected • Re-Scan
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                  exam.markingMode === "AUTOMATIC"
                    ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {exam.markingMode === "AUTOMATIC" && <Barcode className="w-3 h-3" />}
                {exam.markingMode === "AUTOMATIC" ? "Automatic Barcode Mode" : "Manual Marking Mode"}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-2">
              <h3 className="text-base sm:text-lg font-black text-slate-900 truncate">
                {exam.title}
              </h3>
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700">
                {exam.examCode}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                {exam.subject?.name || "Subject"} &bull; {exam.class?.name || "Class"}
                {exam.classArm?.name ? ` (${exam.classArm.name})` : ""}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                {exam.sessionName} &bull; {exam.termName}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                {formatOmrDuration(exam.durationMinutes)} &bull; {exam.totalQuestions} Qs
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/examiner/exams/${exam.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white hover:opacity-95 transition shadow-sm"
              style={accentColor ? { backgroundColor: accentColor } : undefined}
            >
              <span>Inspect Exam &amp; Roster</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* 3 Status Panels */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Panel 1: Answer Key & Package Readiness */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <KeyRound className="w-3.5 h-3.5 text-primary" />
                Key &amp; Package Status
              </span>
              {exam.keyReady ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Key Ready
                </span>
              ) : (
                <span className="text-[11px] font-bold text-amber-700">
                  Pending Key ({keyPct}%)
                </span>
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-700">
              <span>Answer Key Configured</span>
              <span className="font-mono font-bold">
                {exam.answerKeyConfiguredCount}/{exam.totalQuestions}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="inline-flex items-center gap-1">
                <PackageCheck className="w-3.5 h-3.5 text-slate-400" />
                Exam Package
              </span>
              <span className="font-mono font-semibold text-slate-800">
                {exam.latestPackage ? `v${exam.latestPackage.version} Ready` : "Not Published"}
              </span>
            </div>
          </div>

          {/* Panel 2: Grading Progress */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Grading Progress
              </span>
              <span className="font-mono text-xs font-bold text-slate-900">
                {exam.gradedSheetsCount}/{exam.enrolledCount} ({gradingPct}%)
              </span>
            </div>

            <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  gradingPct >= 100
                    ? "bg-emerald-600"
                    : gradingPct > 0
                      ? "bg-primary"
                      : "bg-slate-300"
                }`}
                style={{ width: `${gradingPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-600">
              <span>
                Passed: <strong className="text-slate-900">{exam.passedSheetsCount}</strong>
              </span>
              {exam.markingMode === "AUTOMATIC" ? (
                <span>
                  Issued Barcodes:{" "}
                  <strong className="text-slate-900">{exam.issuedSheetsCount}</strong>
                </span>
              ) : (
                <span>
                  Flagged:{" "}
                  <strong
                    className={
                      exam.flaggedSheetsCount > 0 ? "text-amber-700" : "text-slate-900"
                    }
                  >
                    {exam.flaggedSheetsCount}
                  </strong>
                </span>
              )}
            </div>
          </div>

          {/* Panel 3: Uploaded Sync & Conflict Status */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <UploadCloud className="w-3.5 h-3.5 text-primary" />
                Uploaded Sync
              </span>
              <span className="font-mono text-[11px] font-bold text-slate-800">
                {exam.syncBatchesCount} batch{exam.syncBatchesCount === 1 ? "" : "es"}
                {exam.mySyncBatchesCount > 0 ? ` (${exam.mySyncBatchesCount} yours)` : ""}
              </span>
            </div>

            <div className="text-xs text-slate-700 flex items-center justify-between gap-2">
              <span className="text-slate-500">Last Sync:</span>
              <span className="font-medium truncate">{formatShortDate(exam.latestSyncAt)}</span>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500 truncate">
                {exam.latestSyncDevice ? `Device: ${exam.latestSyncDevice}` : "Awaiting mobile app sync"}
              </span>
              {(exam.openConflictsCount > 0 || exam.flaggedSheetsCount > 0) && (
                <span className="inline-flex items-center gap-1 font-bold text-amber-700 shrink-0">
                  <AlertTriangle className="w-3 h-3" />
                  {exam.openConflictsCount > 0
                    ? `${exam.openConflictsCount} Conflict`
                    : `${exam.flaggedSheetsCount} Flagged`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Footer Quick Links */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          {exam.gradingClosed ? (
            <span className="inline-flex items-center gap-1.5 text-purple-700 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Completed Exam Grading &mdash; closed unless an admin rejects a script
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <ScanLine className="w-3.5 h-3.5 text-primary" />
              Scan &amp; grade scripts on the{" "}
              <Link href="/examiner/app" className="font-semibold text-primary hover:underline">
                GenAlpha OMR Mobile App
              </Link>
            </span>
          )}

          <div className="flex items-center gap-3">
            <Link
              href={`/examiner/sync?examId=${exam.id}`}
              className="font-semibold text-slate-700 hover:text-primary transition"
            >
              View Sync Logs &rarr;
            </Link>
            <Link
              href={`/examiner/exams/${exam.id}`}
              className="font-semibold text-primary hover:underline"
            >
              View Exam &amp; Roster &rarr;
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

