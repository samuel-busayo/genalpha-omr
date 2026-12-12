"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ScanLine,
    Plus,
    Trash2,
    Settings2,
    CheckCircle2,
    Clock,
    PackageCheck,
    Loader2,
    Search,
    FileCheck2,
    QrCode,
    Copy,
    Pencil,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    getOmrExams,
    createOmrExam,
    duplicateOmrExam,
    updateOmrExamDetails,
    deleteOmrExam,
    toggleOmrExamPublishStatus,
} from "@/app/actions/omr";
import {
    OmrExamFormModal,
    type OmrExamEditableSource,
    type OmrExamFormSubmitPayload,
} from "@/components/omr/OmrExamFormModal";

export default function AdminOmrExamsPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [isPending, startTransition] = useTransition();

    const [exams, setExams] = useState<any[]>([]);
    const [classes, setClasses] = useState<any[]>([]);
    const [subjects, setSubjects] = useState<any[]>([]);
    const [examiners, setExaminers] = useState<any[]>([]);
    const [sessions, setSessions] = useState<any[]>([]);
    const [role, setRole] = useState("ADMIN");
    const [search, setSearch] = useState("");

    const [modalState, setModalState] = useState<{
        open: boolean;
        mode: "create" | "edit" | "duplicate";
        sourceExam?: OmrExamEditableSource | null;
    }>({ open: false, mode: "create", sourceExam: null });
    const [formError, setFormError] = useState<string | null>(null);
    const [toggleError, setToggleError] = useState<string | null>(null);
    const [actionNotice, setActionNotice] = useState<string | null>(null);

    const loadData = async () => {
        setLoading(true);
        const res = await getOmrExams();
        if (res.success) {
            setExams(res.exams || []);
            setClasses(res.classes || []);
            setSubjects(res.subjects || []);
            setExaminers(res.examiners || []);
            setSessions((res as any).sessions || []);
            if (res.role) setRole(res.role);
        }
        setLoading(false);
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleModalSubmit = (payload: OmrExamFormSubmitPayload) => {
        setFormError(null);
        setActionNotice(null);
        startTransition(async () => {
            if (payload.mode === "create") {
                if (!payload.subjectId) {
                    setFormError("Please select a subject for the selected class.");
                    return;
                }
                const res = await createOmrExam({
                    title: payload.title,
                    examCode: payload.examCode,
                    sessionId: payload.sessionId,
                    termId: payload.termId,
                    termName: payload.termName,
                    classId: payload.classId,
                    classArmId: payload.classArmId,
                    subjectId: payload.subjectId,
                    examinerId: payload.examinerId,
                    totalQuestions: payload.totalQuestions,
                    optionsCount: payload.optionsCount,
                    totalMarks: payload.totalMarks,
                    passingScore: payload.passingScore,
                    durationMinutes: payload.durationMinutes,
                    negativeMarkValue: payload.negativeMarkValue,
                    multipleBubbleRule: payload.multipleBubbleRule,
                    markingMode: payload.markingMode,
                });
                if (!res.success) {
                    setFormError(res.error || "Failed to create OMR exam.");
                    return;
                }
                setModalState({ open: false, mode: "create", sourceExam: null });
                if (res.examId) {
                    router.push(`/admin/exams/${res.examId}`);
                } else {
                    await loadData();
                }
                return;
            }

            if (payload.mode === "duplicate" && payload.sourceExamId) {
                const res = await duplicateOmrExam(payload.sourceExamId, {
                    title: payload.title,
                    examCode: payload.examCode,
                    sessionId: payload.sessionId,
                    termId: payload.termId,
                    termName: payload.termName,
                    classId: payload.classId,
                    classArmId: payload.classArmId,
                    subjectId: payload.subjectId,
                    autoCreateSubject: payload.autoCreateSubject,
                    examinerId: payload.examinerId,
                    totalQuestions: payload.totalQuestions,
                    optionsCount: payload.optionsCount,
                    totalMarks: payload.totalMarks,
                    passingScore: payload.passingScore,
                    durationMinutes: payload.durationMinutes,
                    negativeMarkValue: payload.negativeMarkValue,
                    multipleBubbleRule: payload.multipleBubbleRule,
                    markingMode: payload.markingMode,
                    copyAnswerKey: payload.copyAnswerKey,
                    publishImmediately: payload.publishImmediately,
                });
                if (!res.success) {
                    setFormError(res.error || "Failed to duplicate OMR exam.");
                    return;
                }
                setModalState({ open: false, mode: "create", sourceExam: null });
                if (res.examId) {
                    router.push(`/admin/exams/${res.examId}?tab=sheet-preview`);
                } else {
                    await loadData();
                }
                return;
            }

            if (payload.mode === "edit" && payload.sourceExamId) {
                const res = await updateOmrExamDetails(payload.sourceExamId, {
                    title: payload.title,
                    examCode: payload.examCode,
                    sessionId: payload.sessionId,
                    termId: payload.termId,
                    termName: payload.termName,
                    classId: payload.classId,
                    classArmId: payload.classArmId || null,
                    subjectId: payload.subjectId,
                    autoCreateSubject: payload.autoCreateSubject,
                    examinerId: payload.examinerId || null,
                    totalQuestions: payload.totalQuestions,
                    optionsCount: payload.optionsCount,
                    totalMarks: payload.totalMarks,
                    passingScore: payload.passingScore,
                    durationMinutes: payload.durationMinutes,
                    negativeMarkValue: payload.negativeMarkValue,
                    multipleBubbleRule: payload.multipleBubbleRule,
                    markingMode: payload.markingMode,
                });
                if (!res.success) {
                    setFormError(res.error || "Failed to update exam details.");
                    return;
                }
                setModalState({ open: false, mode: "create", sourceExam: null });
                setActionNotice(
                    res.reprintRecommended
                        ? "Exam info updated & package refreshed. Remember to print updated OMR sheets for the revised class/code."
                        : "Exam details updated cleanly."
                );
                await loadData();
            }
        });
    };

    const handleDelete = (id: string, examTitle: string) => {
        if (!confirm(`Delete "${examTitle}"? This cannot be undone.`)) return;
        startTransition(async () => {
            await deleteOmrExam(id);
            await loadData();
        });
    };

    const handleTogglePublish = (exam: any) => {
        setToggleError(null);
        const nextPublish = exam.status !== "PUBLISHED";
        startTransition(async () => {
            const res = await toggleOmrExamPublishStatus(exam.id, nextPublish);
            if (!res.success) {
                setToggleError(
                    res.error ||
                        (nextPublish
                            ? "Please set all correct answers before publishing this exam."
                            : "Could not unpublish this exam.")
                );
                return;
            }
            await loadData();
        });
    };

    const filtered = exams.filter((e) => {
        const q = search.toLowerCase();
        return (
            e.title.toLowerCase().includes(q) ||
            e.examCode.toLowerCase().includes(q) ||
            (e.subject?.name || "").toLowerCase().includes(q) ||
            (e.class?.name || "").toLowerCase().includes(q)
        );
    });

    return (
        <div className="space-y-6 pb-12">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                        <ScanLine className="h-3 w-3" /> OMR Exams
                    </div>
                    <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                        OMR Examinations
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        Create or duplicate exams across classes/batches, configure answer keys, print answer sheets, and publish for examiners.
                    </p>
                </div>
                {role !== "EXAMINER" && (
                    <Button
                        onClick={() => {
                            setFormError(null);
                            setModalState({ open: true, mode: "create", sourceExam: null });
                        }}
                        className="rounded-xl font-bold text-xs uppercase tracking-wider h-11 px-5 shrink-0"
                    >
                        <Plus className="h-4 w-4 mr-1.5" /> New OMR Exam
                    </Button>
                )}
            </div>

            {actionNotice && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
                    <span>{actionNotice}</span>
                    <button type="button" onClick={() => setActionNotice(null)}>
                        ✕
                    </button>
                </div>
            )}

            {toggleError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-center justify-between gap-2">
                    <span>{toggleError}</span>
                    <button type="button" onClick={() => setToggleError(null)}>
                        ✕
                    </button>
                </div>
            )}

            {/* Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="relative max-w-md w-full">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                    <Input
                        placeholder="Search by exam title, code, subject, or class..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-10 bg-white rounded-xl"
                    />
                </div>
                <div className="text-xs font-bold text-slate-500">
                    Total Exams: <span className="text-slate-900">{filtered.length}</span>
                </div>
            </div>

            {/* Exam Cards Grid */}
            {loading ? (
                <div className="p-12 flex items-center justify-center text-slate-500 text-sm font-semibold bg-white rounded-3xl border border-slate-200">
                    <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading exams...
                </div>
            ) : filtered.length === 0 ? (
                <Card className="rounded-3xl border-slate-200 bg-white p-12 text-center space-y-3">
                    <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                        <ScanLine className="h-6 w-6" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">No Exams Found</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        Create an exam to set its correct answers, print answer sheets, and publish it for the mobile app.
                    </p>
                </Card>
            ) : (
                <div className="grid md:grid-cols-2 gap-4">
                    {filtered.map((exam) => (
                        <Card
                            key={exam.id}
                            className="rounded-3xl border-slate-200 bg-white shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
                        >
                            <CardHeader className="border-b border-slate-100 bg-slate-50/50 px-6 py-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                {exam.examCode}
                                            </span>
                                            <span
                                                className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                                    exam.status === "PUBLISHED"
                                                        ? "bg-emerald-100 text-emerald-800"
                                                        : "bg-amber-100 text-amber-800"
                                                }`}
                                            >
                                                {exam.status === "PUBLISHED" ? (
                                                    <CheckCircle2 className="h-3 w-3" />
                                                ) : (
                                                    <Clock className="h-3 w-3" />
                                                )}
                                                {exam.status === "PUBLISHED" ? "Published" : "Draft"}
                                            </span>
                                            <span
                                                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                                    exam.markingMode === "AUTOMATIC"
                                                        ? "bg-blue-100 text-blue-800 border border-blue-200"
                                                        : "bg-slate-100 text-slate-700 border border-slate-200"
                                                }`}
                                            >
                                                <QrCode className="h-2.5 w-2.5" />
                                                {exam.markingMode === "AUTOMATIC"
                                                    ? "Automatic Mode"
                                                    : "Manual Mode"}
                                            </span>
                                        </div>
                                        <CardTitle className="text-base font-black text-slate-900 mt-1.5">
                                            {exam.title}
                                        </CardTitle>
                                        <CardDescription className="text-xs font-medium text-slate-500 mt-0.5">
                                            {exam.subject?.name || "Subject"} • {exam.class?.name || "Class"}
                                            {exam.classArm?.name ? ` (${exam.classArm.name})` : ""}
                                        </CardDescription>
                                        <div className="text-[11px] font-semibold text-slate-500 mt-1 flex flex-wrap gap-x-2">
                                            <span>{exam.sessionName || "Active Session"}</span>
                                            <span>&bull;</span>
                                            <span>{exam.termName || "First Term"}</span>
                                            <span>&bull;</span>
                                            <span>{exam.durationMinutes || 60} mins allowed</span>
                                        </div>
                                    </div>
                                    {role !== "EXAMINER" && (
                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setFormError(null);
                                                    setModalState({
                                                        open: true,
                                                        mode: "duplicate",
                                                        sourceExam: exam,
                                                    });
                                                }}
                                                className="p-1.5 text-slate-500 hover:text-indigo-700 rounded-lg hover:bg-indigo-50"
                                                title="Duplicate Exam for Another Class / Batch"
                                            >
                                                <Copy className="h-4 w-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setFormError(null);
                                                    setModalState({
                                                        open: true,
                                                        mode: "edit",
                                                        sourceExam: exam,
                                                    });
                                                }}
                                                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70"
                                                title="Edit Exam Info & Class"
                                            >
                                                <Pencil className="h-4 w-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(exam.id, exam.title)}
                                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                                                title="Delete Exam"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </CardHeader>
                            <CardContent className="p-6 space-y-4">
                                <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-3 rounded-2xl border border-slate-100">
                                    <div>
                                        <div className="text-[10px] font-bold uppercase text-slate-400">
                                            Questions
                                        </div>
                                        <div className="text-sm font-black text-slate-900">
                                            {exam.totalQuestions} ({exam.optionsCount} Choices)
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] font-bold uppercase text-slate-400">
                                            Total Marks
                                        </div>
                                        <div className="text-sm font-black text-slate-900">
                                            {exam.totalMarks} (Pass {exam.passingScore}%)
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] font-bold uppercase text-slate-400">
                                            Marked
                                        </div>
                                        <div className="text-sm font-black text-emerald-700">
                                            {exam.gradedSheetsCount} Sheets
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between text-xs text-slate-500">
                                    <div>
                                        Examiner:{" "}
                                        <strong className="text-slate-800">
                                            {exam.examiner
                                                ? `${exam.examiner.name} (${exam.examiner.examinerCode})`
                                                : "Any School Examiner"}
                                        </strong>
                                    </div>
                                    {exam.latestPackage && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                                            <PackageCheck className="h-3 w-3" /> Pack v
                                            {exam.latestPackage.version}
                                        </span>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                    {role !== "EXAMINER" && (
                                        <button
                                            type="button"
                                            disabled={isPending}
                                            onClick={() => handleTogglePublish(exam)}
                                            className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px] font-black uppercase border transition-all disabled:opacity-50 ${
                                                exam.status === "PUBLISHED"
                                                    ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-amber-50 hover:text-amber-800 hover:border-amber-200"
                                                    : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200"
                                            }`}
                                            title={
                                                exam.status === "PUBLISHED"
                                                    ? "Click to unpublish and hide from examiners"
                                                    : "Click to publish for examiners"
                                            }
                                        >
                                            <span
                                                className={`h-2 w-2 rounded-full ${
                                                    exam.status === "PUBLISHED"
                                                        ? "bg-emerald-600"
                                                        : "bg-slate-400"
                                                }`}
                                            />
                                            {exam.status === "PUBLISHED"
                                                ? "Published • Unpublish"
                                                : "Unpublished • Publish"}
                                        </button>
                                    )}
                                    <div className="flex items-center gap-2 ml-auto">
                                        {role !== "EXAMINER" && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setFormError(null);
                                                    setModalState({
                                                        open: true,
                                                        mode: "duplicate",
                                                        sourceExam: exam,
                                                    });
                                                }}
                                                className="rounded-xl text-xs font-bold"
                                            >
                                                <Copy className="h-3.5 w-3.5 mr-1" /> Duplicate
                                            </Button>
                                        )}
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="rounded-xl text-xs font-bold"
                                            asChild
                                        >
                                            <Link href={`/admin/results?examId=${exam.id}`}>
                                                <FileCheck2 className="h-3.5 w-3.5 mr-1" /> Results (
                                                {exam.gradedSheetsCount})
                                            </Link>
                                        </Button>
                                        <Button
                                            size="sm"
                                            className="rounded-xl text-xs font-bold"
                                            asChild
                                        >
                                            <Link href={`/admin/exams/${exam.id}`}>
                                                <Settings2 className="h-3.5 w-3.5 mr-1" /> Answer Key &amp; Sheets
                                            </Link>
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            <OmrExamFormModal
                open={modalState.open}
                mode={modalState.mode}
                sourceExam={modalState.sourceExam}
                lookups={{ classes, subjects, examiners, sessions }}
                submitting={isPending}
                error={formError}
                onClose={() => {
                    setFormError(null);
                    setModalState((p) => ({ ...p, open: false }));
                }}
                onSwitchToDuplicate={() => {
                    setFormError(null);
                    setModalState((p) => ({ ...p, mode: "duplicate" }));
                }}
                onSubmit={handleModalSubmit}
            />
        </div>
    );
}
