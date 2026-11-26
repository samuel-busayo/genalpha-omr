import Link from "next/link";
import { getExaminerPortalOverview } from "@/app/actions/omr";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { OmrAppDownloadBanner } from "@/components/examiner/OmrAppDownloadBanner";
import { ArrowLeft, CheckCircle2, KeyRound, Smartphone } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ExaminerOmrAppDownloadPage() {
  const overview = await getExaminerPortalOverview();

  if (!overview.success || !overview.examiner || !overview.school || !overview.releaseInfo) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <Card className="border-rose-200 bg-rose-50 rounded-2xl">
          <CardContent className="p-6 space-y-2">
            <h1 className="text-lg font-black text-rose-900">Unable to Load OMR-App Release Info</h1>
            <p className="text-sm text-rose-700">
              {overview.error || "Please sign in with an authorized Examiner account."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { examiner, school, releaseInfo } = overview;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/examiner"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-primary transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </Link>

        <Link
          href="/examiner/exams"
          className="text-xs font-bold text-primary hover:underline"
        >
          View Assigned &amp; Available Exams &rarr;
        </Link>
      </div>

      {/* Download OMR-App Experience (Android, Windows .EXE/.MSI & iOS, Solid School Theme) */}
      <OmrAppDownloadBanner
        variant="full"
        releaseInfo={releaseInfo}
        examinerCode={examiner.examinerCode}
        subdomain={school.subdomain}
        schoolName={school.name}
        themePrimary={school.themePrimary}
        themeSecondary={school.themeSecondary}
      />

      {/* Sign-In Reference & Scanning Guidelines */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="rounded-3xl border-slate-200 overflow-hidden bg-white shadow-xs">
          <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
            <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-primary" />
              Examiner App Sign-In Summary
            </CardTitle>
            <CardDescription className="text-xs">
              Enter these campus details inside GenAlpha OMR on Android or Windows Desktop to sign in and sync exams.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="text-slate-500 font-medium">Examiner Name</span>
              <span className="font-bold text-slate-900">{examiner.name}</span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="text-slate-500 font-medium">Account Email</span>
              <span className="font-mono text-xs font-semibold text-slate-800">
                {examiner.email || "Linked Account"}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="text-slate-500 font-medium">Examiner ID</span>
              <span className="font-mono font-bold text-slate-900">{examiner.examinerCode}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">School Subdomain</span>
              <span className="font-mono font-bold text-primary">
                {school.subdomain || "Campus Configured"}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 overflow-hidden bg-white shadow-xs">
          <CardHeader className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
            <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-primary" />
              Device &amp; Scanning Guidelines
            </CardTitle>
            <CardDescription className="text-xs">
              Quick recommendations for smooth camera scanning and image file grading on Android and Windows Desktop.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 space-y-3 text-xs sm:text-sm text-slate-600">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900">Mobile &amp; Desktop:</strong> Supported on
                Android (8.0+), Windows 10/11 Desktop (.exe or .msi) with USB/wireless cameras and image file uploads, and iOS (coming soon).
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900">Clear Lighting:</strong> Scan answer sheets on a
                flat, well-lit surface with all four black corner alignment squares inside the frame.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-900">Sync Any Time:</strong> Download exams before
                heading into an exam hall, scan scripts offline, and upload once reconnected.
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
