"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { ExaminerPortalExamSummary } from "@/components/examiner/ExaminerExamCard";
import {
  AlertTriangle,
  ArrowLeft,
  Barcode,
  CheckCircle2,
  FileSpreadsheet,
  Search,
  UploadCloud,
  UserCheck,
} from "lucide-react";

interface SyncBatchRow {
  id: string;
  examId: string;
  examCode: string;
  examTitle: string;
  subjectName: string;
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
}

interface SyncedItemRow {
  id: string;
  examId: string;
  examCode: string;
  examTitle: string;
  studentIdentifier: string;
  studentName: string;
  rawScore: number;
  totalMarks: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  invalidCount: number;
  flaggedForReview: boolean;
  status?: string;
  rejectionReason?: string | null;
  rejectedAt?: string | null;
  rejectedByName?: string | null;
  markingMode: string;
  sheetBarcode: string | null;
  deviceId: string;
  batchId: string | null;
  uploadedByMe: boolean;
  syncedAt: string;
}

interface ConflictRow {
  id: string;
  examId: string;
  examCode: string;
  examTitle: string;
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
}

interface ExaminerSyncClientProps {
  school: {
    id: string;
    name: string;
    subdomain: string;
    themePrimary?: string;
    themeSecondary?: string;
  };
  exams: ExaminerPortalExamSummary[];
  recentSyncBatches: SyncBatchRow[];
  recentSyncedItems: SyncedItemRow[];
  conflicts: ConflictRow[];
  initialExamId?: string;
  initialRejectedOnly?: boolean;
}

export function ExaminerSyncClient({
  school,
  exams,
  recentSyncBatches,
  recentSyncedItems,
  conflicts,
  initialExamId = "",
  initialRejectedOnly = false,
}: ExaminerSyncClientProps) {
  const [selectedExamId, setSelectedExamId] = useState(initialExamId);
  const [myUploadsOnly, setMyUploadsOnly] = useState(false);
  const [rejectedOnly, setRejectedOnly] = useState(initialRejectedOnly);
  const [query, setQuery] = useState("");
  const schoolThemeColor = school.themePrimary || "#141f52";

  const q = query.trim().toLowerCase();

  const filteredBatches = useMemo(() => {
    return recentSyncBatches.filter((b) => {
      if (selectedExamId && b.examId !== selectedExamId) return false;
      if (myUploadsOnly && !b.uploadedByMe) return false;
      if (!q) return true;
      return [b.batchId, b.deviceId, b.examTitle, b.examCode, b.subjectName, b.uploaderName]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [recentSyncBatches, selectedExamId, myUploadsOnly, q]);

  const filteredItems = useMemo(() => {
    return recentSyncedItems.filter((item) => {
      if (selectedExamId && item.examId !== selectedExamId) return false;
      if (myUploadsOnly && !item.uploadedByMe) return false;
      if (rejectedOnly && item.status !== "REJECTED") return false;
      if (!q) return true;
      return [
        item.studentName,
        item.studentIdentifier,
        item.examTitle,
        item.examCode,
        item.sheetBarcode || "",
        item.rejectionReason || "",
        item.deviceId,
        item.batchId || "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [recentSyncedItems, selectedExamId, myUploadsOnly, rejectedOnly, q]);

  const totalRejectedCount = useMemo(
    () => recentSyncedItems.filter((i) => i.status === "REJECTED").length,
    [recentSyncedItems]
  );

  const filteredConflicts = useMemo(() => {
    return conflicts.filter((c) => {
      if (selectedExamId && c.examId !== selectedExamId) return false;
      if (!q) return true;
      return [c.studentIdentifier, c.examTitle, c.examCode, c.conflictType, c.status]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [conflicts, selectedExamId, q]);

  const myBatchesCount = filteredBatches.filter((b) => b.uploadedByMe).length;
  const mySheetsCount = filteredItems.filter((i) => i.uploadedByMe).length;
  const openConflictsCount = filteredConflicts.filter((c) => c.status === "OPEN").length;
  const flaggedItemsCount = filteredItems.filter((i) => i.flaggedForReview).length;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="space-y-1">
        <Link
          href="/examiner"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-primary transition mb-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </Link>

        <div
          className="rounded-3xl bg-white shadow-sm p-6 md:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
          style={{
            border: `2px solid ${schoolThemeColor}`,
            outline: `2px solid ${schoolThemeColor}33`,
            outlineOffset: "2px",
          }}
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold uppercase tracking-wider">
              Grading &amp; Upload Sync &bull; {school.name}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
              Grading &amp; Sync Tracker
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">
              Monitor result uploads sent from the GenAlpha OMR mobile app, review synced scripts,
              and track conflict notices.
            </p>
          </div>
          <Link
            href="/examiner/exams"
            className="text-xs font-bold text-primary hover:underline shrink-0"
          >
            View Assigned &amp; Available Exams &rarr;
          </Link>
        </div>
      </div>

      {/* Filter Controls */}
      <Card className="rounded-2xl border-slate-200/80 shadow-xs bg-white">
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search batch ID, device, candidate name, admission no, barcode..."
              className="pl-10 bg-white rounded-xl"
            />
          </div>

          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            aria-label="Filter by examination"
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="">All Campus Examinations ({exams.length})</option>
            {exams.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {exam.examCode} — {exam.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setMyUploadsOnly((v) => !v)}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 h-10 text-xs font-bold transition shrink-0 ${
              myUploadsOnly
                ? "text-white shadow-sm"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
            style={
              myUploadsOnly
                ? { backgroundColor: schoolThemeColor, borderColor: schoolThemeColor }
                : undefined
            }
          >
            <UserCheck className="w-4 h-4" />
            <span>My Uploads Only</span>
          </button>

          <button
            type="button"
            onClick={() => setRejectedOnly((v) => !v)}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 h-10 text-xs font-bold transition shrink-0 ${
              rejectedOnly
                ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                : "bg-white text-rose-700 border-rose-200 hover:bg-rose-50"
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Rejected ({totalRejectedCount})</span>
          </button>
        </CardContent>
      </Card>

      {totalRejectedCount > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-rose-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <strong className="font-black">
                {totalRejectedCount} Script(s) Rejected by Administrator for Re-Grading:
              </strong>{" "}
              Open the GenAlpha OMR Mobile App and go to <strong>Queue &rarr; Rejected</strong> to re-scan and remark those candidate sheets.
            </div>
          </div>
          {!rejectedOnly && (
            <button
              type="button"
              onClick={() => setRejectedOnly(true)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold shrink-0 self-start sm:self-center"
            >
              Show Rejected
            </button>
          )}
        </div>
      )}

      {/* 4 Admin-Aligned KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Batches Uploaded
              </span>
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                <UploadCloud className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-900">
              {filteredBatches.length}
            </p>
            <p className="text-[11px] font-semibold text-slate-500 mt-2">
              Synced mobile app uploads
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Synced Scripts
              </span>
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-900">{filteredItems.length}</p>
            <p className="text-[11px] font-semibold text-slate-500 mt-2">
              Graded scripts stored in portal
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Uploaded by Me
              </span>
              <div className="p-2 bg-sky-50 text-sky-600 rounded-xl">
                <UserCheck className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-900">{myBatchesCount}</p>
            <p className="text-[11px] font-semibold text-slate-500 mt-2">
              <strong className="text-slate-800">{mySheetsCount}</strong> sheets from your account
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Conflicts &amp; Flagged
              </span>
              <div className="p-2 bg-amber-50 text-amber-600 rounded-xl">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-slate-900">
              {openConflictsCount + flaggedItemsCount}
            </p>
            <p className="text-[11px] font-semibold text-slate-500 mt-2">
              <strong className="text-slate-800">{openConflictsCount}</strong> open conflicts &bull;{" "}
              <strong className="text-slate-800">{flaggedItemsCount}</strong> flagged sheets
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Sync Batches Table */}
      <Card className="rounded-3xl border-slate-200 overflow-hidden bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
          <CardTitle className="text-base sm:text-lg font-black text-slate-900">
            Uploaded Sync Batches
          </CardTitle>
          <CardDescription className="text-xs">
            Every offline or online grading upload sent from an authorized GenAlpha OMR mobile client.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          {filteredBatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              No sync batches match the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 pr-4">Batch &amp; Device</th>
                    <th className="py-2.5 pr-4">Examination</th>
                    <th className="py-2.5 pr-4">Uploader</th>
                    <th className="py-2.5 pr-4">Processed / Flagged</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Synced At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBatches.map((batch) => (
                    <tr key={batch.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <div className="font-mono font-bold text-slate-900">{batch.batchId}</div>
                        <div className="text-[11px] text-slate-500">{batch.deviceId}</div>
                      </td>
                      <td className="py-3 pr-4">
                        <Link
                          href={`/examiner/exams/${batch.examId}`}
                          className="font-semibold text-primary hover:underline"
                        >
                          {batch.examTitle}
                        </Link>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {batch.examCode} &bull; {batch.subjectName}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="font-medium text-slate-800">{batch.uploaderName}</span>
                        {batch.uploadedByMe && (
                          <span className="ml-1.5 inline-flex rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                            You
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono">
                        <span className="font-bold text-slate-900">{batch.processedSheets}</span>
                        <span className="text-slate-400">/{batch.totalSheets}</span>
                        {batch.flaggedSheets > 0 && (
                          <span className="ml-2 text-amber-700 font-semibold">
                            ({batch.flaggedSheets} flagged)
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {batch.conflictsCount > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                            <AlertTriangle className="w-3 h-3" />
                            {batch.conflictsCount} Conflict
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            <CheckCircle2 className="w-3 h-3" />
                            {batch.status}
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right text-xs text-slate-600 whitespace-nowrap">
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

      {/* Recent Synced Candidate Sheets */}
      <Card className="rounded-3xl border-slate-200 overflow-hidden bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
          <CardTitle className="text-base sm:text-lg font-black text-slate-900">
            Recent Synced Candidate Sheets ({filteredItems.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Individual candidate OMR sheets scanned in the mobile app and synced to your portal.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              No synced candidate sheets match the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-2.5 pr-4">Candidate</th>
                    <th className="py-2.5 pr-4">Examination</th>
                    <th className="py-2.5 pr-4">Mode / Barcode</th>
                    <th className="py-2.5 pr-4">Score</th>
                    <th className="py-2.5 pr-4">Breakdown</th>
                    <th className="py-2.5 pr-4">Source</th>
                    <th className="py-2.5 text-right">Synced At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.slice(0, 100).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-slate-900">{item.studentName}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {item.studentIdentifier}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <Link
                          href={`/examiner/exams/${item.examId}`}
                          className="font-semibold text-primary hover:underline"
                        >
                          {item.examTitle}
                        </Link>
                        <div className="text-[11px] font-mono text-slate-500">{item.examCode}</div>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {item.markingMode === "AUTOMATIC" && <Barcode className="w-3 h-3" />}
                          {item.markingMode}
                        </span>
                        {item.sheetBarcode && (
                          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                            {item.sheetBarcode}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono">
                        <span className="font-bold text-slate-900">
                          {item.rawScore}/{item.totalMarks}
                        </span>
                        <span className="ml-1.5 text-xs text-slate-500">
                          ({Math.round(item.percentage)}%)
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-[11px] font-mono text-slate-600 whitespace-nowrap">
                        {item.correctCount}✓ / {item.wrongCount}✕ / {item.blankCount}–
                        {item.invalidCount > 0 ? ` / ${item.invalidCount}!` : ""}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap items-center gap-1">
                          {item.status === "REJECTED" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                              <AlertTriangle className="w-3 h-3" />
                              Rejected
                            </span>
                          ) : item.flaggedForReview ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              <AlertTriangle className="w-3 h-3" />
                              Flagged
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              Synced
                            </span>
                          )}
                          {item.uploadedByMe && (
                            <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                              Yours
                            </span>
                          )}
                        </div>
                        {item.status === "REJECTED" && item.rejectionReason && (
                          <div className="text-[10px] font-semibold text-rose-700 mt-1 max-w-[200px]">
                            Reason: {item.rejectionReason}
                          </div>
                        )}
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {item.deviceId}
                        </div>
                      </td>
                      <td className="py-3 text-right text-xs text-slate-600 whitespace-nowrap">
                        {new Date(item.syncedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Conflicts Queue Monitor */}
      <Card className="rounded-3xl border-slate-200 overflow-hidden bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
          <CardTitle className="text-base sm:text-lg font-black text-slate-900">
            Duplicate &amp; Conflict Queue Monitor ({filteredConflicts.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Duplicate scans or score mismatches detected during app upload are logged here for
            administrator resolution.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          {filteredConflicts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              No duplicate scan or conflict notices reported for the selected filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredConflicts.map((c) => (
                <div
                  key={c.id}
                  className={`rounded-xl border p-4 space-y-2 ${
                    c.status === "OPEN"
                      ? "border-amber-300 bg-amber-50/70"
                      : "border-slate-200 bg-slate-50/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {c.studentIdentifier} &bull; {c.examCode}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        c.status === "OPEN"
                          ? "bg-amber-200 text-amber-900"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-800">{c.examTitle}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span>Type: {c.conflictType}</span>
                    {c.existingScore !== null && (
                      <span>
                        Existing:{" "}
                        <strong>
                          {c.existingScore}
                          {c.existingPct !== null ? ` (${Math.round(c.existingPct)}%)` : ""}
                        </strong>
                      </span>
                    )}
                    {c.incomingScore !== null && (
                      <span>
                        Incoming:{" "}
                        <strong>
                          {c.incomingScore}
                          {c.incomingPct !== null ? ` (${Math.round(c.incomingPct)}%)` : ""}
                        </strong>
                      </span>
                    )}
                  </div>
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
  );
}

