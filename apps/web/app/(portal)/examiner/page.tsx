import Link from "next/link";
import { getExaminerPortalOverview } from "@/app/actions/omr";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OmrAppDownloadBanner } from "@/components/examiner/OmrAppDownloadBanner";
import {
  ExaminerExamCard,
  type ExaminerPortalExamSummary,
} from "@/components/examiner/ExaminerExamCard";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  KeyRound,
  ScanLine,
  ShieldCheck,
  Smartphone,
  UploadCloud,
} from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ExaminerDashboardPage() {
  const overview = await getExaminerPortalOverview();

  if (!overview.success || !overview.examiner || !overview.school || !overview.releaseInfo) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <Card className="border-rose-200 bg-rose-50 rounded-2xl">
          <CardContent className="p-6 space-y-2">
            <h1 className="text-lg font-black text-rose-900">Examiner Portal Unavailable</h1>
            <p className="text-sm text-rose-700">
              {overview.error || "Unable to load your Examiner workspace. Please sign in again."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { examiner, school, exams, recentSyncBatches, conflicts, releaseInfo } = overview;
  const schoolThemeColor = school.themePrimary || "#141f52";

  const availableExams: ExaminerPortalExamSummary[] = exams.filter(
    (e: ExaminerPortalExamSummary) =>
      !e.gradingClosed &&
      !(e.status === "COMPLETED" && (e.rejectedSheetsCount || 0) === 0) &&
      (e.isAssignedToMe || e.isOpenCampusExam)
  );
  const assignedCount = availableExams.filter((e) => e.isAssignedToMe).length;
  const openCampusCount = availableExams.filter((e) => e.isOpenCampusExam).length;

  const sortedPriorityExams = [...availableExams]
    .sort((a, b) => {
      if (a.isAssignedToMe !== b.isAssignedToMe) return a.isAssignedToMe ? -1 : 1;
      const aComplete = a.enrolledCount > 0 && a.gradedSheetsCount >= a.enrolledCount ? 1 : 0;
      const bComplete = b.enrolledCount > 0 && b.gradedSheetsCount >= b.enrolledCount ? 1 : 0;
      if (aComplete !== bComplete) return aComplete - bComplete;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    })
    .slice(0, 6);

  const totalEnrolled = availableExams.reduce((acc, e) => acc + e.enrolledCount, 0);
  const totalGraded = availableExams.reduce((acc, e) => acc + e.gradedSheetsCount, 0);
  const overallGradingPct =
    totalEnrolled > 0 ? Math.min(100, Math.round((totalGraded / totalEnrolled) * 100)) : 0;
  const readyKeysCount = availableExams.filter((e) => e.keyReady).length;

  const openConflictsCount = conflicts.filter((c: any) => c.status === "OPEN").length;
  const totalFlaggedCount = availableExams.reduce((acc, e) => acc + e.flaggedSheetsCount, 0);
  const mySyncedBatches = recentSyncBatches.filter((b: any) => b.uploadedByMe).length;
  const readyInstallers = releaseInfo.artifacts.filter((a) => a.available);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Admin-Consistent Examiner Hero Header */}
      <div
        className="rounded-3xl bg-white shadow-sm p-6 md:p-8 transition-all"
        style={{
          border: `2px solid ${schoolThemeColor}`,
          outline: `2px solid ${schoolThemeColor}33`,
          outlineOffset: "2px",
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center p-1.5 shadow-xs overflow-hidden shrink-0">
              {school.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={school.logoUrl}
                  alt={school.name}
                  className="h-full w-full object-contain rounded-lg"
                />
              ) : (
                <ShieldCheck className="w-7 h-7" style={{ color: schoolThemeColor }} />
              )}
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold">
                  Examiner Dashboard
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-50 text-slate-600 border border-slate-200 text-xs font-semibold">
                  {school.name}
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-50 text-slate-700 border border-slate-200 text-xs font-mono font-bold">
                  ID: {examiner.examinerCode}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                Welcome back, {examiner.name}
              </h1>
              <p className="text-xs sm:text-sm font-medium text-slate-500 max-w-2xl">
                Monitor assigned &amp; open OMR examinations, check answer-key readiness, print
                bubble sheets, and track graded uploads from the mobile app.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              asChild
              className="text-white font-bold shadow-md hover:opacity-95 transition-all rounded-xl h-10 px-5"
              style={{ backgroundColor: schoolThemeColor }}
            >
              <Link href="/examiner/exams">
                <ScanLine className="w-4 h-4 mr-1.5" />
                Browse Exams
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="bg-white text-slate-700 hover:bg-slate-50 font-bold border-slate-200 rounded-xl h-10 px-4 shadow-xs"
            >
              <Link href="/examiner/sync">
                <UploadCloud className="w-4 h-4 mr-1.5" />
                Sync Tracker
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Prominent OMR Mobile App Download Initiative Card (Solid School Theme Color Only) */}
      <OmrAppDownloadBanner
        variant="banner"
        releaseInfo={releaseInfo}
        examinerCode={examiner.examinerCode}
        subdomain={school.subdomain}
        schoolName={school.name}
        themePrimary={school.themePrimary}
        themeSecondary={school.themeSecondary}
      />

      {/* 4 Admin-Aligned KPI Cards */}
      <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white group rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Available Exams
              </span>
              <div className="p-2 bg-sky-50 text-sky-600 rounded-xl">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900">
              {availableExams.length}
            </div>
            <p className="text-[11px] font-semibold text-slate-500 mt-2">
              <strong className="text-slate-800">{assignedCount}</strong> assigned &bull;{" "}
              <strong className="text-slate-800">{openCampusCount}</strong> open campus
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white group rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Grading Progress
              </span>
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                <ClipboardCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900">
              {overallGradingPct}%
            </div>
            <p className="text-[11px] font-semibold text-slate-500 mt-2">
              <strong className="text-slate-800">{totalGraded}</strong>/{totalEnrolled} scripts &bull;{" "}
              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                <KeyRound className="w-3 h-3" />
                {readyKeysCount}/{availableExams.length} keys ready
              </span>
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white group rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Uploaded Syncs
              </span>
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
                <UploadCloud className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900">
              {recentSyncBatches.length}
            </div>
            <p className="text-[11px] font-semibold text-slate-500 mt-2">
              <strong className="text-slate-800">{mySyncedBatches}</strong> uploaded by you &bull;{" "}
              <span
                className={
                  openConflictsCount > 0 || totalFlaggedCount > 0
                    ? "font-bold text-amber-700"
                    : "text-slate-500"
                }
              >
                {openConflictsCount} conflicts / {totalFlaggedCount} flagged
              </span>
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 shadow-xs hover:shadow-md transition-all bg-white group rounded-2xl">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 uppercase tracking-wider">
                Mobile OMR-App
              </span>
              <div className="p-2 bg-violet-50 text-violet-600 rounded-xl">
                <Smartphone className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900">
              v{releaseInfo.version}
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold mt-2">
              <span className="text-slate-500">
                {readyInstallers.length > 0 ? "Android & iOS ready" : "Android & iOS"}
              </span>
              <Link href="/examiner/app" className="font-bold text-primary hover:underline">
                Download &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Priority Assigned & Available Exams */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight text-slate-900">
              Assigned &amp; Available Examinations
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Review exam schedules, answer-key readiness, grading progress, and printable bubble sheets.
            </p>
          </div>
          <Link
            href="/examiner/exams"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-primary hover:underline"
          >
            <span>View All Exams ({exams.length})</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {sortedPriorityExams.length === 0 ? (
          <Card className="rounded-3xl border-dashed border-slate-300 bg-white shadow-xs">
            <CardContent className="p-10 text-center space-y-2">
              <FileSpreadsheet className="w-10 h-10 text-slate-400 mx-auto" />
              <h3 className="text-base font-black text-slate-800">
                No Assigned or Open OMR Examinations Yet
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Once a campus administrator assigns an OMR exam to you or opens one for campus
                examiners, it will appear here with sync and sheet tracking.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {sortedPriorityExams.map((exam) => (
              <ExaminerExamCard key={exam.id} exam={exam} themePrimary={schoolThemeColor} />
            ))}
          </div>
        )}
      </section>

      {/* Recent Sync Batches Summary */}
      <Card className="rounded-3xl border-slate-200 overflow-hidden bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base sm:text-lg font-black text-slate-900">
              Recent Uploaded Sync Batches
            </CardTitle>
            <CardDescription className="text-xs">
              Result uploads synced from the GenAlpha OMR mobile app to your campus portal.
            </CardDescription>
          </div>
          <Link
            href="/examiner/sync"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
          >
            <span>Open Full Sync Tracker</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="p-6">
          {recentSyncBatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              No result batches have been uploaded yet. Scan scripts using the GenAlpha OMR mobile
              app on Android or iOS, then sync to monitor progress here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 pr-4">Batch / Device</th>
                    <th className="py-2.5 pr-4">Examination</th>
                    <th className="py-2.5 pr-4">Uploader</th>
                    <th className="py-2.5 pr-4">Sheets / Flagged</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Synced At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentSyncBatches.slice(0, 8).map((batch: any) => (
                    <tr key={batch.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <div className="font-mono font-bold text-slate-900">{batch.batchId}</div>
                        <div className="text-[11px] text-slate-500">{batch.deviceId}</div>
                      </td>
                      <td className="py-3 pr-4">
                        <Link
                          href={`/examiner/exams/${batch.examId}`}
                          className="font-bold text-primary hover:underline"
                        >
                          {batch.examTitle}
                        </Link>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {batch.examCode} &bull; {batch.subjectName}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <span className="font-semibold text-slate-800">{batch.uploaderName}</span>
                        {batch.uploadedByMe && (
                          <span className="ml-1.5 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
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
    </div>
  );
}
