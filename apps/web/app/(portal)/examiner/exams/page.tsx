import { getExaminerPortalOverview } from "@/app/actions/omr";
import { Card, CardContent } from "@/components/ui/card";
import { ExaminerExamsClient } from "./examiner-exams-client";

export const dynamic = "force-dynamic";

export default async function ExaminerExamsPage() {
  const overview = await getExaminerPortalOverview();

  if (!overview.success || !overview.examiner || !overview.school) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <Card className="border-rose-200 bg-rose-50 rounded-2xl">
          <CardContent className="p-6 space-y-2">
            <h1 className="text-lg font-black text-rose-900">Unable to Load Examinations</h1>
            <p className="text-sm text-rose-700">
              {overview.error || "Please sign in with an authorized Examiner account."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <ExaminerExamsClient
      school={{
        id: overview.school.id,
        name: overview.school.name,
        subdomain: overview.school.subdomain,
        themePrimary: overview.school.themePrimary,
        themeSecondary: overview.school.themeSecondary,
      }}
      exams={overview.exams}
    />
  );
}
