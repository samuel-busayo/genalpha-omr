"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  ExaminerExamCard,
  type ExaminerPortalExamSummary,
} from "@/components/examiner/ExaminerExamCard";
import { ArrowLeft, FileSpreadsheet, Search } from "lucide-react";

type FilterTab =
  | "AVAILABLE"
  | "ASSIGNED_TO_ME"
  | "OPEN_CAMPUS"
  | "PENDING_KEY"
  | "INCOMPLETE"
  | "ATTENTION"
  | "COMPLETED"
  | "ALL";

interface ExaminerExamsClientProps {
  school: {
    id: string;
    name: string;
    subdomain: string;
    themePrimary?: string;
    themeSecondary?: string;
  };
  exams: ExaminerPortalExamSummary[];
}

export function ExaminerExamsClient({ school, exams }: ExaminerExamsClientProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>("AVAILABLE");
  const [query, setQuery] = useState("");
  const schoolThemeColor = school.themePrimary || "#141f52";

  const counts = useMemo(() => {
    const isClosed = (e: ExaminerPortalExamSummary) =>
      Boolean(e.gradingClosed) ||
      (e.status === "COMPLETED" && (e.rejectedSheetsCount || 0) === 0);
    const active = exams.filter((e) => !isClosed(e));
    const available = active.filter((e) => e.isAssignedToMe || e.isOpenCampusExam);
    return {
      AVAILABLE: available.length,
      ASSIGNED_TO_ME: active.filter((e) => e.isAssignedToMe).length,
      OPEN_CAMPUS: active.filter((e) => e.isOpenCampusExam).length,
      PENDING_KEY: available.filter((e) => !e.keyReady || !e.latestPackage).length,
      INCOMPLETE: available.filter(
        (e) =>
          (e.rejectedSheetsCount || 0) > 0 ||
          e.enrolledCount === 0 ||
          e.gradedSheetsCount < e.enrolledCount
      ).length,
      ATTENTION: available.filter(
        (e) =>
          (e.rejectedSheetsCount || 0) > 0 ||
          e.openConflictsCount > 0 ||
          e.flaggedSheetsCount > 0
      ).length,
      COMPLETED: exams.filter((e) => isClosed(e)).length,
      ALL: exams.length,
    };
  }, [exams]);

  const filteredExams = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isClosed = (e: ExaminerPortalExamSummary) =>
      Boolean(e.gradingClosed) ||
      (e.status === "COMPLETED" && (e.rejectedSheetsCount || 0) === 0);
    return exams.filter((exam) => {
      const closed = isClosed(exam);
      if (activeTab === "COMPLETED" && !closed) return false;
      if (activeTab === "AVAILABLE" && (closed || (!exam.isAssignedToMe && !exam.isOpenCampusExam))) {
        return false;
      }
      if (activeTab === "ASSIGNED_TO_ME" && (closed || !exam.isAssignedToMe)) return false;
      if (activeTab === "OPEN_CAMPUS" && (closed || !exam.isOpenCampusExam)) return false;
      if (
        activeTab === "PENDING_KEY" &&
        (closed ||
          (!exam.isAssignedToMe && !exam.isOpenCampusExam) ||
          (exam.keyReady && Boolean(exam.latestPackage)))
      ) {
        return false;
      }
      if (
        activeTab === "INCOMPLETE" &&
        (closed ||
          (!exam.isAssignedToMe && !exam.isOpenCampusExam) ||
          ((exam.rejectedSheetsCount || 0) === 0 &&
            exam.enrolledCount > 0 &&
            exam.gradedSheetsCount >= exam.enrolledCount))
      ) {
        return false;
      }
      if (
        activeTab === "ATTENTION" &&
        (closed ||
          (!exam.isAssignedToMe && !exam.isOpenCampusExam) ||
          ((exam.rejectedSheetsCount || 0) === 0 &&
            exam.openConflictsCount === 0 &&
            exam.flaggedSheetsCount === 0))
      ) {
        return false;
      }

      if (!q) return true;
      const haystack = [
        exam.title,
        exam.examCode,
        exam.subject?.name,
        exam.subject?.code,
        exam.class?.name,
        exam.classArm?.name,
        exam.sessionName,
        exam.termName,
        exam.assignedExaminer?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [exams, activeTab, query]);

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: "AVAILABLE", label: "Active Available (Assigned + Open)", count: counts.AVAILABLE },
    { id: "ASSIGNED_TO_ME", label: "Assigned to Me", count: counts.ASSIGNED_TO_ME },
    { id: "OPEN_CAMPUS", label: "Open Campus", count: counts.OPEN_CAMPUS },
    { id: "PENDING_KEY", label: "Pending Setup / Key", count: counts.PENDING_KEY },
    { id: "INCOMPLETE", label: "Grading Incomplete", count: counts.INCOMPLETE },
    { id: "ATTENTION", label: "Rejected / Flagged", count: counts.ATTENTION },
    { id: "COMPLETED", label: "Completed Exam Grading", count: counts.COMPLETED },
    { id: "ALL", label: "All Campus Exams", count: counts.ALL },
  ];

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
          className="rounded-3xl bg-white shadow-sm p-6 md:p-7"
          style={{
            border: `2px solid ${schoolThemeColor}`,
            outline: `2px solid ${schoolThemeColor}33`,
            outlineOffset: "2px",
          }}
        >
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-bold uppercase tracking-wider mb-2">
            OMR Examinations &bull; {school.name}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
            Assigned &amp; Available Examinations
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Monitor answer-key readiness, grading completion, offline exam packages, and
            uploaded result batches for {school.name}.
          </p>
        </div>
      </div>

      {/* Search & Filter Tabs */}
      <div className="space-y-3">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by exam title, code, subject, class, term..."
            className="pl-10 bg-white rounded-xl"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition border ${
                  active
                    ? "text-white shadow-sm"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
                style={
                  active
                    ? { backgroundColor: schoolThemeColor, borderColor: schoolThemeColor }
                    : undefined
                }
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Exams Grid */}
      {filteredExams.length === 0 ? (
        <Card className="rounded-3xl border-dashed border-slate-300 bg-white shadow-xs">
          <CardContent className="p-10 text-center space-y-2">
            <FileSpreadsheet className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-black text-slate-800">
              No Examinations Match This Filter
            </h3>
            <p className="text-sm text-slate-500">
              Try switching filter tabs or clearing your search query.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredExams.map((exam) => (
            <ExaminerExamCard key={exam.id} exam={exam} themePrimary={schoolThemeColor} />
          ))}
        </div>
      )}
    </div>
  );
}
