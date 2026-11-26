"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatOmrDuration } from "@/lib/omr-sheet-pdf";
import {
  AlertTriangle,
  ArrowLeft,
  Barcode,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  KeyRound,
  PackageCheck,
  Search,
  UploadCloud,
  UserCheck,
  Users,
} from "lucide-react";

type DetailTab = "roster" | "sync";
type RosterFilter = "ALL" | "GRADED" | "PENDING" | "FLAGGED";

interface ExaminerExamDetailClientProps {
  exam: {
    id: string;
    examCode: string;
    title: string;
    status: string;
    markingMode: "MANUAL" | "AUTOMATIC";
    scoringType: string;
    totalQuestions: number;
    optionsCount: number;
    totalMarks: number;
    passingScore: number;
    durationMinutes: number;
    sessionName: string;
    termName: string;
    examDate: string | null;
    subject: { id: string; name: string; code: string } | null;
    class: { id: string; name: string } | null;
    classArm: { id: string; name: string } | null;
    assignedExaminer: { id: string; examinerCode: string | null; name: string } | null;
    assignmentScope: "ASSIGNED_TO_YOU" | "OPEN_CAMPUS" | "ASSIGNED_TO_OTHER";
    isAssignedToMe: boolean;
    answerKeyConfiguredCount: number;
    keyReady: boolean;
    packages: Array<{
      id: string;
      version: number;
      packageHash: string;
      signature: string;
      manifestJson: any;
      createdAt: string;
    }>;
    resultItems: Array<{
      id: string;
      studentId: string | null;
      studentIdentifier: string;
      rawScore: number;
      totalMarks: number;
      percentage: number;
      correctCount: number;
      wrongCount: number;
      blankCount: number;
      invalidCount: number;
      status?: string;
      rejectionReason?: string | null;
      flaggedForReview: boolean;
      confidence: number | null;
      scanMetadata: any;
      student: {
        id: string;
        admissionNumber: string;
        fullName: string;
      } | null;
      batchId: string | null;
      deviceId: string;
      uploadedByMe: boolean;
      syncedAt: string;
    }>;
  };
  students: Array<{
    id: string;
    admissionNumber: string;
    fullName: string;
    sex: string | null;
    classArm: { name: string } | null;
  }>;
  studentSheets: Array<{
    id: string;
    studentId: string;
    studentIdentifier: string;
    studentName: string;
    barcode: string;
    status: string;
    gradedAt: string | null;
  }>;
  syncBatches: Array<{
    id: string;
    batchId: string;
    deviceId: string;
    status: string;
    totalSheets: number;
    processedSheets: number;
    flaggedSheets: number;
    itemsCount: number;
    conflictsCount: number;
    payloadHash: string;
    uploadedByMe: boolean;
    uploaderName: string;
    syncedAt: string;
  }>;
  conflicts: Array<{
    id: string;
    studentIdentifier: string;
    conflictType: string;
    status: string;
    resolution: string | null;
    existingScore: number | null;
    existingPct: number | null;
    incomingScore: number | null;
    incomingPct: number | null;
    createdAt: string;
    resolvedAt: string | null;
  }>;
  schoolName: string;
  schoolInfo: {
    name: string;
    address: string;
    email: string;
    phone: string;
    slogan: string;
    logoUrl: string;
    themePrimary: string;
    themeSecondary: string;
  };
  initialTab?: DetailTab;
}

const formatStudentFullName = (s: {
  fullName?: string | null;
  admissionNumber?: string | null;
}): string => {
  return (s.fullName || "").trim() || s.admissionNumber || "Candidate";
};

export function ExaminerExamDetailClient({
  exam,
  students,
  studentSheets,
  syncBatches,
  conflicts,
  schoolInfo,
  initialTab = "roster",
}: ExaminerExamDetailClientProps) {
  const schoolThemeColor = schoolInfo?.themePrimary || "#141f52";
  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab);
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const latestPackage = exam.packages[0] || null;
  const openConflictsCount = conflicts.filter((c) => c.status === "OPEN").length;
  const activeResults = exam.resultItems.filter((r) => r.status !== "REJECTED");
  const rejectedCount = exam.resultItems.filter((r) => r.status === "REJECTED").length;
  const gradingClosed = exam.status === "COMPLETED" && rejectedCount === 0;
  const flaggedCount = activeResults.filter((r) => r.flaggedForReview).length;
  const passedCount = activeResults.filter((r) => r.percentage >= exam.passingScore).length;
  const myBatchesCount = syncBatches.filter((b) => b.uploadedByMe).length;

  const sheetByStudentId = useMemo(() => {
    const map = new Map<string, (typeof studentSheets)[number]>();
    for (const sh of studentSheets) {
      map.set(sh.studentId, sh);
    }
    return map;
  }, [studentSheets]);

  const resultByStudentId = useMemo(() => {
    const map = new Map<string, (typeof exam.resultItems)[number]>();
    for (const ri of exam.resultItems) {
      if (ri.studentId) {
        map.set(ri.studentId, ri);
      } else if (ri.studentIdentifier) {
        map.set(ri.studentIdentifier, ri);
      }
    }
    return map;
  }, [exam.resultItems]);

  const rosterRows = useMemo(() => {
    const base = students.map((student) => {
      const sheet = sheetByStudentId.get(student.id) || null;
      const result =
        resultByStudentId.get(student.id) ||
        resultByStudentId.get(student.admissionNumber) ||
        null;
      const fullName = formatStudentFullName(student);
      return {
        key: student.id,
        studentId: student.id,
        fullName,
        admissionNumber: student.admissionNumber,
        armName: student.classArm?.name || exam.classArm?.name || "",
        barcode: sheet?.barcode || null,
        sheetStatus: sheet?.status || null,
        result,
        isGraded: Boolean(result && result.status !== "REJECTED"),
        isRejected: Boolean(result && result.status === "REJECTED"),
        isFlagged: Boolean(result && result.status !== "REJECTED" && result.flaggedForReview),
      };
    });

    // Include any synced items not mapped to an enrolled profile (e.g. Manual walk-in IDs)
    const enrolledIds = new Set(students.map((s) => s.id));
    const enrolledAdmissions = new Set(students.map((s) => s.admissionNumber));
    for (const ri of exam.resultItems) {
      if (
        (ri.studentId && enrolledIds.has(ri.studentId)) ||
        enrolledAdmissions.has(ri.studentIdentifier)
      ) {
        continue;
      }
      base.push({
        key: `extra-${ri.id}`,
        studentId: ri.studentId || ri.id,
        fullName: ri.student
          ? formatStudentFullName(ri.student)
          : ri.studentIdentifier,
        admissionNumber: ri.student?.admissionNumber || ri.studentIdentifier,
        armName: exam.classArm?.name || "",
        barcode: ri.scanMetadata?.sheetBarcode || null,
        sheetStatus: ri.status === "REJECTED" ? "REJECTED" : "GRADED",
        result: ri,
        isGraded: ri.status !== "REJECTED",
        isRejected: ri.status === "REJECTED",
        isFlagged: ri.status !== "REJECTED" && ri.flaggedForReview,
      });
    }

    return base;
  }, [students, sheetByStudentId, resultByStudentId, exam.resultItems, exam.classArm?.name]);

  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rosterRows.filter((row) => {
      if (rosterFilter === "GRADED" && !row.isGraded) return false;
      if (rosterFilter === "PENDING" && row.isGraded) return false;
      if (rosterFilter === "FLAGGED" && !row.isFlagged) return false;
      if (!q) return true;
      return [row.fullName, row.admissionNumber, row.barcode || ""]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [rosterRows, rosterFilter, searchQuery]);

  const gradedRosterCount = rosterRows.filter((r) => r.isGraded).length;
  const denom = Math.max(1, rosterRows.length);
  const completionPct = Math.min(100, Math.round((gradedRosterCount / denom) * 100));

  const handleDownloadOmrPkg = () => {
    if (!latestPackage) return;
    const bundle = {
      examCode: exam.examCode,
      version: latestPackage.version,
      packageHash: latestPackage.packageHash,
      signature: latestPackage.signature,
      manifest: latestPackage.manifestJson,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${exam.examCode}-v${latestPackage.version}.omrpkg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Breadcrumb & Admin-Consistent Header */}
      <div className="space-y-3">
        <Link
          href="/examiner/exams"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-primary transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Assigned &amp; Available Exams</span>
        </Link>

        <div
          className="rounded-3xl bg-white shadow-sm p-6 md:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          style={{
            border: `2px solid ${schoolThemeColor}`,
            outline: `2px solid ${schoolThemeColor}33`,
            outlineOffset: "2px",
          }}
        >
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {exam.assignmentScope === "ASSIGNED_TO_YOU" ? (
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
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  Assigned: {exam.assignedExaminer?.name || "Colleague"}
                </span>
              )}

              <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold uppercase text-slate-700">
                {exam.status}
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  exam.markingMode === "AUTOMATIC"
                    ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                {exam.markingMode === "AUTOMATIC" && <Barcode className="w-3 h-3" />}
                {exam.markingMode === "AUTOMATIC" ? "Automatic Barcode Mode" : "Manual Marking Mode"}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                {exam.title}
              </h1>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800">
                {exam.examCode}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm text-slate-500 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-slate-400" />
                {exam.subject?.name || "Subject"} &bull; {exam.class?.name || "Class"}
                {exam.classArm?.name ? ` (${exam.classArm.name})` : ""}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-slate-400" />
                {exam.sessionName} &bull; {exam.termName}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-slate-400" />
                {formatOmrDuration(exam.durationMinutes)} &bull; {exam.totalQuestions} Questions
                ({exam.totalMarks} Marks)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {latestPackage && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl font-bold h-10 px-4 border-slate-200 bg-white hover:bg-slate-50"
                onClick={handleDownloadOmrPkg}
              >
                <PackageCheck className="w-4 h-4 mr-1.5" />
                <span>Offline Package (v{latestPackage.version})</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Completion / Reopen Lifecycle Notice */}
      {gradingClosed ? (
        <div className="rounded-2xl border border-purple-200 bg-purple-50/80 px-5 py-3.5 flex items-center gap-3 text-xs sm:text-sm text-purple-900">
          <CheckCircle2 className="w-5 h-5 text-purple-700 shrink-0" />
          <div>
            <span className="font-black">Completed Exam Grading:</span>{" "}
            All submitted scripts for this examination have been graded and finalized. Regrading is
            locked unless an administrator rejects a specific script for re-scanning.
          </div>
        </div>
      ) : rejectedCount > 0 ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 px-5 py-3.5 flex items-center gap-3 text-xs sm:text-sm text-rose-900">
          <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0" />
          <div>
            <span className="font-black">
              {rejectedCount} Script{rejectedCount === 1 ? "" : "s"} Rejected by Admin:
            </span>{" "}
            This examination is open in the GenAlpha OMR app so the rejected script(s) can be
            re-scanned and submitted.
          </div>
        </div>
      ) : null}

      {/* 4 Admin-Aligned KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Answer Key &amp; Package
              </span>
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                <KeyRound className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-black text-slate-900">
              {exam.answerKeyConfiguredCount}/{exam.totalQuestions} Keys
            </p>
            <p className="text-[11px] font-semibold text-slate-500 mt-2">
              {latestPackage
                ? `Exam Package v${latestPackage.version} Ready`
                : "Package pending admin publish"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Grading Completion
              </span>
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-black text-slate-900">
              {gradedRosterCount}/{rosterRows.length} ({completionPct}%)
            </p>
            <p className="text-[11px] font-semibold text-slate-500 mt-2">
              <strong className="text-slate-800">{passedCount}</strong> passed (&ge;{exam.passingScore}%)
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Sync Batches Uploaded
              </span>
              <div className="p-2 bg-sky-50 text-sky-600 rounded-xl">
                <UploadCloud className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-black text-slate-900">{syncBatches.length}</p>
            <p className="text-[11px] font-semibold text-slate-500 mt-2">
              <strong className="text-slate-800">{myBatchesCount}</strong> batch
              {myBatchesCount === 1 ? "" : "es"} uploaded by you
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Flagged &amp; Conflicts
              </span>
              <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-black text-slate-900">
              {flaggedCount + openConflictsCount}
            </p>
            <p className="text-[11px] font-semibold text-slate-500 mt-2">
              <strong className="text-slate-800">{flaggedCount}</strong> flagged sheets &bull;{" "}
              <strong className="text-slate-800">{openConflictsCount}</strong> open conflicts
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          {
            id: "roster" as const,
            label: `Candidate Grading Roster (${rosterRows.length})`,
          },
          {
            id: "sync" as const,
            label: `Uploaded Sync Batches & Conflicts (${syncBatches.length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition ${
              activeTab === tab.id
                ? "text-white shadow-sm"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
            }`}
            style={activeTab === tab.id ? { backgroundColor: schoolThemeColor } : undefined}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Candidate Grading Roster */}
      {activeTab === "roster" && (
        <Card className="rounded-3xl border-slate-200 overflow-hidden bg-white shadow-xs">
          <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-6 py-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base sm:text-lg font-black text-slate-900">
                  Candidate Grading Roster
                </CardTitle>
                <CardDescription className="text-xs">
                  Read-only live grading progress synced from the GenAlpha OMR mobile app. Scanning
                  and marking happen solely inside the mobile app.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "ALL", label: "All" },
                    { id: "GRADED", label: "Graded" },
                    { id: "PENDING", label: "Pending" },
                    { id: "FLAGGED", label: "Flagged" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRosterFilter(f.id)}
                    className={`rounded-full px-3 py-1 text-xs font-bold border transition ${
                      rosterFilter === f.id
                        ? "text-white"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                    style={
                      rosterFilter === f.id
                        ? { backgroundColor: schoolThemeColor, borderColor: schoolThemeColor }
                        : undefined
                    }
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student name, admission no, or barcode..."
                className="pl-10 bg-white rounded-xl"
              />
            </div>
          </CardHeader>

          <CardContent className="p-6">
            {filteredRoster.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No candidates match this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                      <th className="py-2.5 pr-4">Candidate</th>
                      {exam.markingMode === "AUTOMATIC" && (
                        <th className="py-2.5 pr-4">Dedicated Barcode</th>
                      )}
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 pr-4">Score</th>
                      <th className="py-2.5 pr-4">Breakdown</th>
                      <th className="py-2.5 text-right">Synced Batch / Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRoster.map((row) => (
                      <tr key={row.key} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-slate-900">{row.fullName}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {row.admissionNumber}
                            {row.armName ? ` • ${row.armName}` : ""}
                          </div>
                        </td>
                        {exam.markingMode === "AUTOMATIC" && (
                          <td className="py-3 pr-4 font-mono text-xs text-slate-700">
                            {row.barcode || "—"}
                          </td>
                        )}
                        <td className="py-3 pr-4">
                          {row.isFlagged ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                              <AlertTriangle className="w-3 h-3" />
                              Flagged
                            </span>
                          ) : row.isGraded ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              Graded
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                              Pending Scan
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono">
                          {row.result ? (
                            <>
                              <span className="font-bold text-slate-900">
                                {row.result.rawScore}/{row.result.totalMarks}
                              </span>
                              <span className="ml-1.5 text-xs text-slate-500">
                                ({Math.round(row.result.percentage)}%)
                              </span>
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {row.result ? (
                            <>
                              {row.result.correctCount}✓ / {row.result.wrongCount}✕ /{" "}
                              {row.result.blankCount}–
                              {row.result.invalidCount > 0
                                ? ` / ${row.result.invalidCount}!`
                                : ""}
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 text-right text-xs text-slate-600">
                          {row.result ? (
                            <div>
                              <div className="font-mono text-[11px] text-slate-700">
                                {row.result.batchId || row.result.deviceId}
                                {row.result.uploadedByMe ? " (You)" : ""}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {new Date(row.result.syncedAt).toLocaleString()}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Awaiting mobile scan</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 2: Sync Batches & Conflicts */}
      {activeTab === "sync" && (
        <div className="space-y-6">
          <Card className="rounded-3xl border-slate-200 overflow-hidden bg-white shadow-xs">
            <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
              <CardTitle className="text-base sm:text-lg font-black text-slate-900">
                Uploaded Sync Batches ({syncBatches.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Result uploads received from GenAlpha OMR mobile app devices for this exam.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              {syncBatches.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                  No sync batches uploaded for this examination yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-2.5 pr-4">Batch ID</th>
                        <th className="py-2.5 pr-4">Device</th>
                        <th className="py-2.5 pr-4">Uploader</th>
                        <th className="py-2.5 pr-4">Processed / Flagged</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 text-right">Synced At</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {syncBatches.map((batch) => (
                        <tr key={batch.id}>
                          <td className="py-3 pr-4 font-mono font-bold text-slate-900">
                            {batch.batchId}
                          </td>
                          <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                            {batch.deviceId}
                          </td>
                          <td className="py-3 pr-4">
                            <span>{batch.uploaderName}</span>
                            {batch.uploadedByMe && (
                              <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                                You
                              </span>
                            )}
                          </td>
                          <td className="py-3 pr-4 font-mono">
                            {batch.processedSheets}/{batch.totalSheets}
                            {batch.flaggedSheets > 0 && (
                              <span className="ml-2 text-amber-700 font-semibold">
                                ({batch.flaggedSheets} flagged)
                              </span>
                            )}
                          </td>
                          <td className="py-3 pr-4">
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                              {batch.status}
                            </span>
                          </td>
                          <td className="py-3 text-right text-xs text-slate-600">
                            {new Date(batch.syncedAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-slate-200 overflow-hidden bg-white shadow-xs">
            <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
              <CardTitle className="text-base sm:text-lg font-black text-slate-900">
                Conflict Notices ({conflicts.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Any duplicate sheet scans or score discrepancies reported for administrator check.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              {conflicts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                  Zero conflicts logged for this examination.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {conflicts.map((c) => (
                    <div
                      key={c.id}
                      className={`rounded-xl border p-4 space-y-1.5 ${
                        c.status === "OPEN"
                          ? "border-amber-300 bg-amber-50/70"
                          : "border-slate-200 bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {c.studentIdentifier}
                        </span>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white border">
                          {c.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">
                        Type: <strong>{c.conflictType}</strong>
                      </p>
                      <p className="text-xs text-slate-600">
                        Existing: <strong>{c.existingScore ?? "—"}</strong> &bull; Incoming:{" "}
                        <strong>{c.incomingScore ?? "—"}</strong>
                      </p>
                      {c.resolution && (
                        <p className="text-[11px] text-slate-600">
                          Resolution: <strong>{c.resolution}</strong>
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
