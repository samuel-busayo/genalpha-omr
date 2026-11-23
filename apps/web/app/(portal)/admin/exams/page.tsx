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
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    getOmrExams,
    createOmrExam,
    deleteOmrExam,
    toggleOmrExamPublishStatus,
} from "@/app/actions/omr";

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

    const [showCreateModal, setShowCreateModal] = useState(false);
    const [title, setTitle] = useState("");
    const [examCode, setExamCode] = useState("");
    const [sessionId, setSessionId] = useState("");
    const [termId, setTermId] = useState("");
    const [termName, setTermName] = useState("First Term");
    const [classId, setClassId] = useState("");
    const [classArmId, setClassArmId] = useState("");
    const [subjectId, setSubjectId] = useState("");
    const [examinerId, setExaminerId] = useState("");
    const [totalQuestions, setTotalQuestions] = useState(50);
    const [optionsCount, setOptionsCount] = useState(4);
    const [totalMarks, setTotalMarks] = useState(100);
    const [passingScore, setPassingScore] = useState(50);
    const [durationMinutes, setDurationMinutes] = useState(60);
    const [negativeMarkValue, setNegativeMarkValue] = useState(0);
    const [multipleBubbleRule, setMultipleBubbleRule] = useState("INVALIDATE");
    const [markingMode, setMarkingMode] = useState<"MANUAL" | "AUTOMATIC">("MANUAL");
    const [formError, setFormError] = useState<string | null>(null);
    const [toggleError, setToggleError] = useState<string | null>(null);

    const loadData = async () => {
        setLoading(true);
        const res = await getOmrExams();
        if (res.success) {
            setExams(res.exams || []);
            setClasses(res.classes || []);
            setSubjects(res.subjects || []);
            setExaminers(res.examiners || []);
            const loadedSessions = (res as any).sessions || [];
            setSessions(loadedSessions);
            if (res.role) setRole(res.role);
            if (res.classes?.[0] && !classId) {
                setClassId(res.classes[0].id);
            }
            const defaultSess =
                loadedSessions.find((s: any) => s.isActive) || loadedSessions[0] || null;
            if (defaultSess && !sessionId) {
                setSessionId(defaultSess.id);
                const defaultTerm =
                    defaultSess.terms?.find((t: any) => t.isActive) ||
                    defaultSess.terms?.[0] ||
                    null;
                if (defaultTerm) {
                    setTermId(defaultTerm.id);
                    setTermName(defaultTerm.name);
                }
            }
        }
        setLoading(false);
    };

    useEffect(() => {
        loadData();
    }, []);

    const selectedClassObj = classes.find((c) => c.id === classId);
    const availableArms = selectedClassObj?.arms || [];
    const availableSubjects = subjects.filter((s) => !classId || s.classId === classId);
    const selectedSessionObj = sessions.find((s) => s.id === sessionId) || null;
    const availableTerms = selectedSessionObj?.terms || [];

    useEffect(() => {
        if (availableSubjects.length > 0 && !availableSubjects.some((s) => s.id === subjectId)) {
            setSubjectId(availableSubjects[0].id);
        }
    }, [classId, subjects]);

    useEffect(() => {
        if (availableTerms.length > 0) {
            if (!availableTerms.some((t: any) => t.id === termId)) {
                const preferred =
                    availableTerms.find((t: any) => t.isActive) || availableTerms[0];
                setTermId(preferred.id);
                setTermName(preferred.name);
            }
        } else {
            setTermId("");
        }
    }, [sessionId, sessions]);

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);
        startTransition(async () => {
            const res = await createOmrExam({
                title,
                examCode,
                sessionId: sessionId || undefined,
                termId: termId || undefined,
                termName: termName || undefined,
                classId,
                classArmId: classArmId || undefined,
                subjectId,
                examinerId: examinerId || undefined,
                totalQuestions,
                optionsCount,
                totalMarks,
                passingScore,
                durationMinutes,
                negativeMarkValue,
                multipleBubbleRule,
                markingMode,
            });
            if (!res.success) {
                setFormError(res.error || "Failed to create OMR exam");
                return;
            }
            setShowCreateModal(false);
            if (res.examId) {
                router.push(`/admin/exams/${res.examId}`);
            } else {
                await loadData();
            }
        });
    };

    const handleDelete = (id: string, examTitle: string) => {
        if (!confirm(`Delete OMR exam "${examTitle}" and its packages?`)) return;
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
                            ? "Configure the full answer key before publishing."
                            : "Failed to unpublish exam.")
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
                        <ScanLine className="h-3 w-3" /> OMR Assessment Engine
                    </div>
                    <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                        OMR Examinations & Answer Keys
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        Create OMR exams, set answer keys and grading rules, print bubble sheets, and publish exams for examiners.
                    </p>
                </div>
                {role !== "EXAMINER" && (
                    <Button
                        onClick={() => setShowCreateModal(true)}
                        className="rounded-xl font-bold text-xs uppercase tracking-wider h-11 px-5 shrink-0"
                    >
                        <Plus className="h-4 w-4 mr-1.5" /> New OMR Examination
                    </Button>
                )}
            </div>

            {toggleError && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-center justify-between gap-2">
                    <span>{toggleError}</span>
                    <button type="button" onClick={() => setToggleError(null)}>✕</button>
                </div>
            )}

            {/* Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="relative max-w-md w-full">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                    <Input
                        placeholder="Search by exam title, code (e.g. OMR-2026), subject, or class..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-10 bg-white rounded-xl"
                    />
                </div>
                <div className="text-xs font-bold text-slate-500">
                    Total OMR Papers: <span className="text-slate-900">{filtered.length}</span>
                </div>
            </div>

            {/* Exam Cards Grid */}
            {loading ? (
                <div className="p-12 flex items-center justify-center text-slate-500 text-sm font-semibold bg-white rounded-3xl border border-slate-200">
                    <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading OMR examinations...
                </div>
            ) : filtered.length === 0 ? (
                <Card className="rounded-3xl border-slate-200 bg-white p-12 text-center space-y-3">
                    <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                        <ScanLine className="h-6 w-6" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">No OMR Examinations Found</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        Create an OMR exam to set up its answer key, print bubble sheets, and publish it for the OMR Examiner App.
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
                                                {exam.status}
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
                                                    ? "Automatic Marking"
                                                    : "Manual Marking"}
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
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(exam.id, exam.title)}
                                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                                            title="Delete Exam"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    )}
                                </div>
                            </CardHeader>
                            <CardContent className="p-6 space-y-4">
                                <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-3 rounded-2xl border border-slate-100">
                                    <div>
                                        <div className="text-[10px] font-bold uppercase text-slate-400">Questions</div>
                                        <div className="text-sm font-black text-slate-900">
                                            {exam.totalQuestions} ({exam.optionsCount} Opts)
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] font-bold uppercase text-slate-400">Total Marks</div>
                                        <div className="text-sm font-black text-slate-900">
                                            {exam.totalMarks} (Pass {exam.passingScore}%)
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-[10px] font-bold uppercase text-slate-400">Graded</div>
                                        <div className="text-sm font-black text-emerald-700">
                                            {exam.gradedSheetsCount} Sheets
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between text-xs text-slate-500">
                                    <div>
                                        Examiner:{" "}
                                        <strong className="text-slate-800">
                                            {exam.examiner ? `${exam.examiner.name} (${exam.examiner.examinerCode})` : "Any Campus Examiner"}
                                        </strong>
                                    </div>
                                    {exam.latestPackage && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                                            <PackageCheck className="h-3 w-3" /> v{exam.latestPackage.version}.omrpkg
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
                                        <Button variant="outline" size="sm" className="rounded-xl text-xs font-bold" asChild>
                                            <Link href={`/admin/results?examId=${exam.id}`}>
                                                <FileCheck2 className="h-3.5 w-3.5 mr-1" /> Results ({exam.gradedSheetsCount})
                                            </Link>
                                        </Button>
                                        <Button size="sm" className="rounded-xl text-xs font-bold" asChild>
                                            <Link href={`/admin/exams/${exam.id}`}>
                                                <Settings2 className="h-3.5 w-3.5 mr-1" /> Answer Key & Sheets
                                            </Link>
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            {/* Create OMR Exam Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
                    <div className="w-full max-w-xl max-h-[75vh] flex flex-col bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
                        <div className="p-5 sm:p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
                            <div>
                                <h2 className="text-lg font-black text-slate-900">Create OMR Examination</h2>
                                <p className="text-xs text-slate-500 font-medium">
                                    Set up the exam details, bubble sheet format, and grading rules.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowCreateModal(false)}
                                className="text-slate-400 hover:text-slate-700 text-sm font-bold p-1"
                            >
                                ✕
                            </button>
                        </div>

                        <form onSubmit={handleCreate} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4">
                            {formError && (
                                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                                    {formError}
                                </div>
                            )}

                            <div className="grid sm:grid-cols-3 gap-3">
                                <div className="sm:col-span-2 space-y-1">
                                    <Label className="text-xs font-bold">Examination Title *</Label>
                                    <Input
                                        required
                                        value={title}
                                        onChange={(e) => setTitle(e.target.value)}
                                        placeholder="e.g. First Term Mathematics Objective Paper"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Exam Code (Optional)</Label>
                                    <Input
                                        value={examCode}
                                        onChange={(e) => setExamCode(e.target.value)}
                                        placeholder="OMR-2026-XXXX"
                                        className="font-mono uppercase"
                                    />
                                </div>
                            </div>

                            <div className="grid sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Academic Session *</Label>
                                    {sessions.length > 0 ? (
                                        <select
                                            value={sessionId}
                                            onChange={(e) => setSessionId(e.target.value)}
                                            className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold"
                                        >
                                            {sessions.map((s: any) => (
                                                <option key={s.id} value={s.id}>
                                                    {s.name}
                                                    {s.isActive ? " (Active)" : ""}
                                                </option>
                                            ))}
                                        </select>
                                    ) : (
                                        <Input
                                            value="Active Campus Session"
                                            disabled
                                            className="bg-slate-50 text-xs font-semibold"
                                        />
                                    )}
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Academic Term *</Label>
                                    {availableTerms.length > 0 ? (
                                        <select
                                            value={termId}
                                            onChange={(e) => {
                                                const nextId = e.target.value;
                                                setTermId(nextId);
                                                const found = availableTerms.find((t: any) => t.id === nextId);
                                                if (found) setTermName(found.name);
                                            }}
                                            className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold"
                                        >
                                            {availableTerms.map((t: any) => (
                                                <option key={t.id} value={t.id}>
                                                    {t.name}
                                                    {t.isActive ? " (Active)" : ""}
                                                </option>
                                            ))}
                                        </select>
                                    ) : (
                                        <select
                                            value={termName}
                                            onChange={(e) => setTermName(e.target.value)}
                                            className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold"
                                        >
                                            <option value="First Term">First Term</option>
                                            <option value="Second Term">Second Term</option>
                                            <option value="Third Term">Third Term</option>
                                        </select>
                                    )}
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Time Allowed (Minutes) *</Label>
                                    <Input
                                        type="number"
                                        required
                                        min={1}
                                        max={600}
                                        value={durationMinutes}
                                        onChange={(e) => setDurationMinutes(Number(e.target.value))}
                                        placeholder="e.g. 60"
                                    />
                                </div>
                            </div>

                            <div className="grid sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Target Class *</Label>
                                    <select
                                        required
                                        value={classId}
                                        onChange={(e) => {
                                            setClassId(e.target.value);
                                            setClassArmId("");
                                        }}
                                        className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold"
                                    >
                                        <option value="">Select Class</option>
                                        {classes.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Class Arm (Optional)</Label>
                                    <select
                                        value={classArmId}
                                        onChange={(e) => setClassArmId(e.target.value)}
                                        className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold"
                                    >
                                        <option value="">All Arms</option>
                                        {availableArms.map((a: any) => (
                                            <option key={a.id} value={a.id}>
                                                {a.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Subject *</Label>
                                    <select
                                        required
                                        value={subjectId}
                                        onChange={(e) => setSubjectId(e.target.value)}
                                        className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold"
                                    >
                                        <option value="">Select Subject</option>
                                        {availableSubjects.map((s: any) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name} ({s.code || "SUB"})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Total Questions (Max 100)</Label>
                                    <Input
                                        type="number"
                                        min={5}
                                        max={100}
                                        value={totalQuestions}
                                        onChange={(e) => {
                                            const val = Number(e.target.value);
                                            setTotalQuestions(Number.isFinite(val) ? Math.min(100, val) : 50);
                                        }}
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Bubble Options</Label>
                                    <select
                                        value={optionsCount}
                                        onChange={(e) => setOptionsCount(Number(e.target.value))}
                                        className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold"
                                    >
                                        <option value={4}>4 Options (A - D)</option>
                                        <option value={5}>5 Options (A - E)</option>
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Total Marks</Label>
                                    <Input
                                        type="number"
                                        min={1}
                                        value={totalMarks}
                                        onChange={(e) => setTotalMarks(Number(e.target.value))}
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Pass Mark (%)</Label>
                                    <Input
                                        type="number"
                                        min={1}
                                        max={100}
                                        value={passingScore}
                                        onChange={(e) => setPassingScore(Number(e.target.value))}
                                    />
                                </div>
                            </div>

                            <div className="grid sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Assigned Examiner</Label>
                                    <select
                                        value={examinerId}
                                        onChange={(e) => setExaminerId(e.target.value)}
                                        className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold"
                                    >
                                        <option value="">Any Campus Examiner</option>
                                        {examiners.map((ex) => (
                                            <option key={ex.id} value={ex.id}>
                                                {ex.name} ({ex.examinerCode})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Multiple Bubble Rule</Label>
                                    <select
                                        value={multipleBubbleRule}
                                        onChange={(e) => setMultipleBubbleRule(e.target.value)}
                                        className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold"
                                    >
                                        <option value="INVALIDATE">Invalidate & Flag</option>
                                        <option value="PENALIZE">Penalize Wrong</option>
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs font-bold">Negative Mark / Wrong</Label>
                                    <Input
                                        type="number"
                                        step="0.25"
                                        min={0}
                                        value={negativeMarkValue}
                                        onChange={(e) => setNegativeMarkValue(Number(e.target.value))}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label className="text-xs font-bold">OMR Marking &amp; Sheet Mode</Label>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setMarkingMode("MANUAL")}
                                        className={`text-left p-3 rounded-2xl border-2 transition-all ${
                                            markingMode === "MANUAL"
                                                ? "border-slate-900 bg-slate-50 shadow-xs"
                                                : "border-slate-200 bg-white hover:border-slate-300"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-black text-slate-900">
                                                Manual Marking Mode
                                            </span>
                                            <span
                                                className={`h-4 w-4 rounded-full border-2 flex items-center justify-center ${
                                                    markingMode === "MANUAL"
                                                        ? "border-slate-900 bg-slate-900"
                                                        : "border-slate-300"
                                                }`}
                                            >
                                                {markingMode === "MANUAL" && (
                                                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                                )}
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                                            Generic OMR sheets where candidates fill Name/ID manually and the examiner picks the student to scan and mark.
                                        </p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setMarkingMode("AUTOMATIC")}
                                        className={`text-left p-3 rounded-2xl border-2 transition-all ${
                                            markingMode === "AUTOMATIC"
                                                ? "border-indigo-600 bg-indigo-50/70 shadow-xs"
                                                : "border-slate-200 bg-white hover:border-indigo-200"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-black text-indigo-950 inline-flex items-center gap-1.5">
                                                <QrCode className="h-3.5 w-3.5 text-indigo-600" />
                                                Automatic Marking Mode
                                            </span>
                                            <span
                                                className={`h-4 w-4 rounded-full border-2 flex items-center justify-center ${
                                                    markingMode === "AUTOMATIC"
                                                        ? "border-indigo-600 bg-indigo-600"
                                                        : "border-slate-300"
                                                }`}
                                            >
                                                {markingMode === "AUTOMATIC" && (
                                                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                                )}
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                                            Dedicated OMR sheets pre-printed with each student&apos;s Name, Admission/Exam ID &amp; unique barcode for auto-grading.
                                        </p>
                                    </button>
                                </div>
                            </div>
                            </div>

                            <div className="flex justify-end gap-2 px-5 sm:px-6 py-4 border-t border-slate-100 bg-white shrink-0">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setShowCreateModal(false)}
                                    className="rounded-xl text-xs font-bold"
                                >
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={isPending} className="rounded-xl text-xs font-bold">
                                    {isPending ? (
                                        <>
                                            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Creating...
                                        </>
                                    ) : (
                                        "Create & Set Answer Key"
                                    )}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

