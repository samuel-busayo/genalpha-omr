import { getExaminerPortalOverview } from "@/app/actions/omr";
import { Card, CardContent } from "@/components/ui/card";
import { ExaminerSyncClient } from "./examiner-sync-client";

export const dynamic = "force-dynamic";

export default async function ExaminerSyncPage({
  searchParams,
}: {
  searchParams?: Promise<{ examId?: string; filter?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const overview = await getExaminerPortalOverview();

  if (!overview.success || !overview.examiner || !overview.school) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <Card className="border-rose-200 bg-rose-50 rounded-2xl">
          <CardContent className="p-6 space-y-2">
            <h1 className="text-lg font-black text-rose-900">Unable to Load Sync Tracker</h1>
            <p className="text-sm text-rose-700">
              {overview.error || "Please sign in with an authorized Examiner account."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <ExaminerSyncClient
      school={{
        id: overview.school.id,
        name: overview.school.name,
        subdomain: overview.school.subdomain,
        themePrimary: overview.school.themePrimary,
        themeSecondary: overview.school.themeSecondary,
      }}
      exams={overview.exams}
      recentSyncBatches={overview.recentSyncBatches}
      recentSyncedItems={overview.recentSyncedItems}
      conflicts={overview.conflicts}
      initialExamId={resolvedParams?.examId || ""}
      initialRejectedOnly={resolvedParams?.filter === "REJECTED"}
    />
  );
}
