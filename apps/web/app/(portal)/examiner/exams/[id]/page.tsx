import { getExaminerExamDetail } from "@/app/actions/omr";
import { Card, CardContent } from "@/components/ui/card";
import { ExaminerExamDetailClient } from "./examiner-exam-detail-client";

export const dynamic = "force-dynamic";

export default async function ExaminerExamDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const resolvedQuery = searchParams ? await searchParams : {};
  const detail = await getExaminerExamDetail(id);

  if (!detail.success || !detail.exam || !detail.schoolInfo) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <Card className="border-rose-200 bg-rose-50 rounded-2xl">
          <CardContent className="p-6 space-y-2">
            <h1 className="text-lg font-black text-rose-900">Unable to Load Examination</h1>
            <p className="text-sm text-rose-700">
              {detail.error || "Examination not found or access denied."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const initialTab =
    resolvedQuery?.tab === "sheets" || resolvedQuery?.tab === "sync"
      ? resolvedQuery.tab
      : "roster";

  return (
    <ExaminerExamDetailClient
      exam={detail.exam}
      students={detail.students}
      studentSheets={detail.studentSheets}
      syncBatches={detail.syncBatches}
      conflicts={detail.conflicts}
      schoolName={detail.schoolName}
      schoolInfo={detail.schoolInfo}
      initialTab={initialTab}
    />
  );
}
