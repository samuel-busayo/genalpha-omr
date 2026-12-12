"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Copy, Loader2, Pencil, Plus, QrCode, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface OmrExamFormLookups {
    classes: Array<{ id: string; name: string; arms?: Array<{ id: string; name: string }> }>;
    subjects: Array<{
        id: string;
        name: string;
        code?: string | null;
        classId: string;
        classArmId?: string | null;
    }>;
    examiners: Array<{ id: string; examinerCode?: string | null; name: string }>;
    sessions: Array<{
        id: string;
        name: string;
        isActive?: boolean;
        terms?: Array<{ id: string; name: string; isActive?: boolean }>;
    }>;
}

export interface OmrExamEditableSource {
    id: string;
    title: string;
    examCode: string;
    status?: string;
    markingMode?: string;
    sessionId?: string | null;
    termId?: string | null;
    termName?: string | null;
    classId?: string | null;
    class?: { id: string; name: string } | null;
    classArmId?: string | null;
    classArm?: { id: string; name: string } | null;
    subjectId?: string | null;
    subject?: { id: string; name: string; code?: string | null } | null;
    examinerId?: string | null;
    examiner?: { id: string; examinerCode?: string | null; name?: string } | null;
    totalQuestions?: number;
    optionsCount?: number;
    totalMarks?: number;
    passingScore?: number;
    durationMinutes?: number;
    negativeMarkValue?: number;
    multipleBubbleRule?: string;
    answerKey?: Record<string, string[]>;
    answerKeyConfiguredCount?: number;
    gradedSheetsCount?: number;
    resultsCount?: number;
    issuedSheetsCount?: number;
}

export interface OmrExamFormSubmitPayload {
    mode: "create" | "edit" | "duplicate";
    sourceExamId?: string;
    title: string;
    examCode?: string;
    sessionId?: string;
    termId?: string;
    termName?: string;
    classId: string;
    classArmId?: string;
    subjectId?: string;
    autoCreateSubject: boolean;
    examinerId?: string;
    totalQuestions: number;
    optionsCount: number;
    totalMarks: number;
    passingScore: number;
    durationMinutes: number;
    negativeMarkValue: number;
    multipleBubbleRule: string;
    markingMode: "MANUAL" | "AUTOMATIC";
    copyAnswerKey: boolean;
    publishImmediately: boolean;
}

interface OmrExamFormModalProps {
    open: boolean;
    mode: "create" | "edit" | "duplicate";
    sourceExam?: OmrExamEditableSource | null;
    lookups: OmrExamFormLookups;
    submitting: boolean;
    error: string | null;
    onClose: () => void;
    onSwitchToDuplicate?: () => void;
    onSubmit: (payload: OmrExamFormSubmitPayload) => Promise<void> | void;
}

function suggestDuplicateTitle(rawTitle: string): string {
    const clean = (rawTitle || "").trim() || "OMR Examination";
    if (/\(Batch\s*\d+\)$/i.test(clean)) {
        return clean.replace(/\(Batch\s*(\d+)\)$/i, (_, n) => `(Batch ${Number(n) + 1})`);
    }
    if (/\(Copy(?:\s*\d+)?\)$/i.test(clean)) {
        return clean.replace(/\(Copy(?:\s*(\d+))?\)$/i, (_, n) =>
            n ? `(Copy ${Number(n) + 1})` : "(Copy 2)"
        );
    }
    return `${clean} (Batch 2)`;
}

function suggestDuplicateCode(rawCode: string): string {
    const cleaned = (rawCode || "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, "")
        .replace(/-B\d+$/i, "");
    const base = cleaned ? cleaned.slice(0, 20) : `OMR-${new Date().getFullYear()}`;
    return `${base}-B2`;
}

function countConfiguredAnswers(exam?: OmrExamEditableSource | null): number {
    if (!exam) return 0;
    if (typeof exam.answerKeyConfiguredCount === "number") return exam.answerKeyConfiguredCount;
    const key = exam.answerKey || {};
    return Object.values(key).filter((v) => Array.isArray(v) && v.length > 0).length;
}

export function OmrExamFormModal({
    open,
    mode,
    sourceExam,
    lookups,
    submitting,
    error,
    onClose,
    onSwitchToDuplicate,
    onSubmit,
}: OmrExamFormModalProps) {
    const { classes, subjects, examiners, sessions } = lookups;

    const [title, setTitle] = useState("");
    const [examCode, setExamCode] = useState("");
    const [sessionId, setSessionId] = useState("");
    const [termId, setTermId] = useState("");
    const [termName, setTermName] = useState("First Term");
    const [classId, setClassId] = useState("");
    const [classArmId, setClassArmId] = useState("");
    const [subjectId, setSubjectId] = useState("");
    const [autoCreateSubject, setAutoCreateSubject] = useState(true);
    const [examinerId, setExaminerId] = useState("");
    const [totalQuestions, setTotalQuestions] = useState(50);
    const [optionsCount, setOptionsCount] = useState(4);
    const [totalMarks, setTotalMarks] = useState(100);
    const [passingScore, setPassingScore] = useState(50);
    const [durationMinutes, setDurationMinutes] = useState(60);
    const [negativeMarkValue, setNegativeMarkValue] = useState(0);
    const [multipleBubbleRule, setMultipleBubbleRule] = useState("INVALIDATE");
    const [markingMode, setMarkingMode] = useState<"MANUAL" | "AUTOMATIC">("MANUAL");
    const [copyAnswerKey, setCopyAnswerKey] = useState(true);
    const [publishImmediately, setPublishImmediately] = useState(false);

    const resultsCount = sourceExam?.gradedSheetsCount ?? sourceExam?.resultsCount ?? 0;
    const isStructuralLocked = mode === "edit" && resultsCount > 0;
    const sourceSubjectName = sourceExam?.subject?.name || "";
    const configuredKeyCount = countConfiguredAnswers(sourceExam);
    const keyIsComplete =
        sourceExam && configuredKeyCount >= Math.max(1, Number(totalQuestions) || 50);

    // Initialize fields cleanly whenever modal opens or mode/sourceExam changes
    useEffect(() => {
        if (!open) return;
        const defaultSess = sessions.find((s) => s.isActive) || sessions[0] || null;
        const defaultTerm =
            defaultSess?.terms?.find((t) => t.isActive) || defaultSess?.terms?.[0] || null;
        const fallbackClassId = classes[0]?.id || "";

        if (mode === "create" || !sourceExam) {
            const firstSubs = subjects.filter((s) => !fallbackClassId || s.classId === fallbackClassId);
            setTitle("");
            setExamCode("");
            setSessionId(defaultSess?.id || "");
            setTermId(defaultTerm?.id || "");
            setTermName(defaultTerm?.name || "First Term");
            setClassId(fallbackClassId);
            setClassArmId("");
            setSubjectId(firstSubs[0]?.id || "");
            setAutoCreateSubject(true);
            setExaminerId("");
            setTotalQuestions(50);
            setOptionsCount(4);
            setTotalMarks(100);
            setPassingScore(50);
            setDurationMinutes(60);
            setNegativeMarkValue(0);
            setMultipleBubbleRule("INVALIDATE");
            setMarkingMode("MANUAL");
            setCopyAnswerKey(true);
            setPublishImmediately(false);
            return;
        }

        const srcClassId = sourceExam.classId || sourceExam.class?.id || fallbackClassId;
        const srcSubId = sourceExam.subjectId || sourceExam.subject?.id || "";
        const srcArmId = sourceExam.classArmId || sourceExam.classArm?.id || "";
        const srcExaminerId = sourceExam.examinerId || sourceExam.examiner?.id || "";
        const srcSessId = sourceExam.sessionId || defaultSess?.id || "";
        const matchedSess = sessions.find((s) => s.id === srcSessId) || defaultSess;
        const srcTermId =
            sourceExam.termId ||
            matchedSess?.terms?.find(
                (t) =>
                    sourceExam.termName &&
                    t.name.trim().toLowerCase() === sourceExam.termName.trim().toLowerCase()
            )?.id ||
            matchedSess?.terms?.find((t) => t.isActive)?.id ||
            "";

        setTitle(mode === "duplicate" ? suggestDuplicateTitle(sourceExam.title) : sourceExam.title);
        setExamCode(
            mode === "duplicate" ? suggestDuplicateCode(sourceExam.examCode) : sourceExam.examCode
        );
        setSessionId(srcSessId);
        setTermId(srcTermId);
        setTermName(sourceExam.termName || defaultTerm?.name || "First Term");
        setClassId(srcClassId);
        setClassArmId(srcArmId);
        setSubjectId(srcSubId);
        setAutoCreateSubject(true);
        setExaminerId(srcExaminerId);
        setTotalQuestions(Number(sourceExam.totalQuestions) || 50);
        setOptionsCount(Number(sourceExam.optionsCount) === 5 ? 5 : 4);
        setTotalMarks(Number(sourceExam.totalMarks) || 100);
        setPassingScore(Number(sourceExam.passingScore) || 50);
        setDurationMinutes(Number(sourceExam.durationMinutes) || 60);
        setNegativeMarkValue(Number(sourceExam.negativeMarkValue) || 0);
        setMultipleBubbleRule(sourceExam.multipleBubbleRule || "INVALIDATE");
        setMarkingMode(
            String(sourceExam.markingMode || "").toUpperCase() === "AUTOMATIC"
                ? "AUTOMATIC"
                : "MANUAL"
        );
        setCopyAnswerKey(true);
        setPublishImmediately(false);
    }, [open, mode, sourceExam, classes, subjects, sessions]);

    const selectedClassObj = useMemo(
        () => classes.find((c) => c.id === classId),
        [classes, classId]
    );
    const availableArms = selectedClassObj?.arms || [];
    const availableSubjects = useMemo(
        () => subjects.filter((s) => !classId || s.classId === classId),
        [subjects, classId]
    );
    const selectedSessionObj = useMemo(
        () => sessions.find((s) => s.id === sessionId) || null,
        [sessions, sessionId]
    );
    const availableTerms = selectedSessionObj?.terms || [];

    // Smart subject sync when changing Target Class in any mode
    useEffect(() => {
        if (!open || !classId) return;
        if (availableSubjects.some((s) => s.id === subjectId)) return;
        const matched = sourceSubjectName
            ? availableSubjects.find(
                  (s) => s.name.trim().toLowerCase() === sourceSubjectName.trim().toLowerCase()
              ) || availableSubjects[0]
            : availableSubjects[0];
        setSubjectId(matched?.id || "");
    }, [open, classId, availableSubjects, subjectId, sourceSubjectName]);

    // Sync terms when session changes
    useEffect(() => {
        if (!open) return;
        if (availableTerms.length > 0) {
            if (!availableTerms.some((t) => t.id === termId)) {
                const preferred = availableTerms.find((t) => t.isActive) || availableTerms[0];
                if (preferred) {
                    setTermId(preferred.id);
                    setTermName(preferred.name);
                }
            }
        } else {
            setTermId("");
        }
    }, [open, sessionId, availableTerms, termId]);

    if (!open) return null;

    const needsAutoSubject =
        (mode === "duplicate" || mode === "edit") &&
        availableSubjects.length === 0 &&
        Boolean(sourceSubjectName);

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await onSubmit({
            mode,
            sourceExamId: sourceExam?.id,
            title: title.trim(),
            examCode: examCode.trim() || undefined,
            sessionId: sessionId || undefined,
            termId: termId || undefined,
            termName: termName || undefined,
            classId,
            classArmId: classArmId || undefined,
            subjectId: subjectId || undefined,
            autoCreateSubject,
            examinerId: examinerId || undefined,
            totalQuestions,
            optionsCount,
            totalMarks,
            passingScore,
            durationMinutes,
            negativeMarkValue,
            multipleBubbleRule,
            markingMode,
            copyAnswerKey,
            publishImmediately: Boolean(
                mode === "duplicate" && publishImmediately && copyAnswerKey && keyIsComplete
            ),
        });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="w-full max-w-xl max-h-[82vh] flex flex-col bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
                    <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 mt-0.5">
                            {mode === "duplicate" ? (
                                <Copy className="h-4 w-4" />
                            ) : mode === "edit" ? (
                                <Pencil className="h-4 w-4" />
                            ) : (
                                <Plus className="h-4 w-4" />
                            )}
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-slate-900">
                                {mode === "duplicate"
                                    ? "Duplicate OMR Exam for New Class / Batch"
                                    : mode === "edit"
                                      ? "Edit Exam Info & Settings"
                                      : "Create OMR Exam"}
                            </h2>
                            <p className="text-xs text-slate-500 font-medium">
                                {mode === "duplicate"
                                    ? `Cloning "${sourceExam?.title}" (${sourceExam?.examCode}) with its answer key into a fresh exam you can print immediately.`
                                    : mode === "edit"
                                      ? "Update class assignment, exam title, duration, or marking thresholds."
                                      : "Set up exam details, answer sheet layout, and marking rules."}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
                        aria-label="Close modal"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <form
                    onSubmit={handleFormSubmit}
                    className="flex flex-col flex-1 min-h-0 overflow-hidden"
                >
                    <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4">
                        {error && (
                            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                                {error}
                            </div>
                        )}

                        {isStructuralLocked && (
                            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2">
                                <div className="flex items-start gap-2 font-bold">
                                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                                    <span>
                                        {resultsCount} script(s) are already graded under this exam. Class, Exam Code, Question count, and Answer Choices are locked so existing scores &amp; QR barcodes remain valid.
                                    </span>
                                </div>
                                {onSwitchToDuplicate && (
                                    <button
                                        type="button"
                                        onClick={onSwitchToDuplicate}
                                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-900 text-white px-3 py-1.5 text-[11px] font-black hover:bg-amber-800"
                                    >
                                        <Copy className="h-3 w-3" /> Duplicate This Exam for Class 2 Instead
                                    </button>
                                )}
                            </div>
                        )}

                        {mode === "edit" && !isStructuralLocked && sourceExam?.status === "PUBLISHED" && (
                            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-[11px] font-semibold">
                                Saving updates on this Published exam will automatically refresh the signed Examiner Package; reprint OMR sheets if you change Class, Exam Code, Questions, or Mode.
                            </div>
                        )}

                        <div className="grid sm:grid-cols-3 gap-3">
                            <div className="sm:col-span-2 space-y-1">
                                <Label className="text-xs font-bold">Examination Title *</Label>
                                <Input
                                    required
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="e.g. Entrance Examination — Mathematics (Batch 2)"
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs font-bold">
                                    {mode === "create" ? "Exam Code (Optional)" : "Exam Code *"}
                                </Label>
                                <Input
                                    required={mode !== "create"}
                                    disabled={isStructuralLocked}
                                    value={examCode}
                                    onChange={(e) => setExamCode(e.target.value)}
                                    placeholder="OMR-2026-XXXX"
                                    className="font-mono uppercase disabled:bg-slate-100 disabled:text-slate-500"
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
                                        {sessions.map((s) => (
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
                                            const found = availableTerms.find((t) => t.id === nextId);
                                            if (found) setTermName(found.name);
                                        }}
                                        className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold"
                                    >
                                        {availableTerms.map((t) => (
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
                                    disabled={isStructuralLocked}
                                    value={classId}
                                    onChange={(e) => {
                                        setClassId(e.target.value);
                                        setClassArmId("");
                                    }}
                                    className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-500"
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
                                    disabled={isStructuralLocked}
                                    value={classArmId}
                                    onChange={(e) => setClassArmId(e.target.value)}
                                    className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-500"
                                >
                                    <option value="">All Arms</option>
                                    {availableArms.map((a) => (
                                        <option key={a.id} value={a.id}>
                                            {a.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs font-bold">
                                    Subject {needsAutoSubject ? "(Auto-Match)" : "*"}
                                </Label>
                                {needsAutoSubject ? (
                                    <div className="h-10 rounded-md border border-emerald-200 bg-emerald-50 px-3 flex items-center text-[11px] font-bold text-emerald-800 truncate">
                                        {sourceSubjectName} (Auto-create)
                                    </div>
                                ) : (
                                    <select
                                        required={!needsAutoSubject}
                                        disabled={isStructuralLocked && classId === sourceExam?.classId}
                                        value={subjectId}
                                        onChange={(e) => setSubjectId(e.target.value)}
                                        className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-500"
                                    >
                                        <option value="">Select Subject</option>
                                        {availableSubjects.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name} ({s.code || "SUB"})
                                            </option>
                                        ))}
                                    </select>
                                )}
                            </div>
                        </div>

                        {needsAutoSubject && (
                            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-950 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={autoCreateSubject}
                                    onChange={(e) => setAutoCreateSubject(e.target.checked)}
                                    className="mt-0.5 rounded border-emerald-400"
                                />
                                <span>
                                    <strong className="font-black inline-flex items-center gap-1">
                                        <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                                        Auto-create &ldquo;{sourceSubjectName}&rdquo; inside {selectedClassObj?.name || "target class"}
                                    </strong>
                                    <span className="block text-[11px] text-emerald-800 mt-0.5">
                                        No subjects have been added under {selectedClassObj?.name || "this class"} yet. Keeping this checked creates the matching subject automatically.
                                    </span>
                                </span>
                            </label>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Questions (Max 100)</Label>
                                <Input
                                    type="number"
                                    disabled={isStructuralLocked}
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
                                <Label className="text-xs font-bold">Answer Choices</Label>
                                <select
                                    disabled={isStructuralLocked}
                                    value={optionsCount}
                                    onChange={(e) => setOptionsCount(Number(e.target.value))}
                                    className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-500"
                                >
                                    <option value={4}>4 Choices (A - D)</option>
                                    <option value={5}>5 Choices (A - E)</option>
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
                                <Label className="text-xs font-bold">If Student Shades Two</Label>
                                <select
                                    value={multipleBubbleRule}
                                    onChange={(e) => setMultipleBubbleRule(e.target.value)}
                                    className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-xs font-bold"
                                >
                                    <option value="INVALIDATE">Mark Invalid &amp; Flag for Check</option>
                                    <option value="PENALIZE">Count as Wrong Answer</option>
                                </select>
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs font-bold">Marks Deducted / Wrong</Label>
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
                            <Label className="text-xs font-bold">Answer Sheet Mode</Label>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <button
                                    type="button"
                                    disabled={isStructuralLocked}
                                    onClick={() => setMarkingMode("MANUAL")}
                                    className={`text-left p-3 rounded-2xl border-2 transition-all disabled:opacity-60 ${
                                        markingMode === "MANUAL"
                                            ? "border-slate-900 bg-slate-50 shadow-xs"
                                            : "border-slate-200 bg-white hover:border-slate-300"
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-black text-slate-900">
                                            Manual Mode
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
                                        Blank answer sheets where candidates write their name/number and the examiner assigns them at scan time.
                                    </p>
                                </button>
                                <button
                                    type="button"
                                    disabled={isStructuralLocked}
                                    onClick={() => setMarkingMode("AUTOMATIC")}
                                    className={`text-left p-3 rounded-2xl border-2 transition-all disabled:opacity-60 ${
                                        markingMode === "AUTOMATIC"
                                            ? "border-indigo-600 bg-indigo-50/70 shadow-xs"
                                            : "border-slate-200 bg-white hover:border-indigo-200"
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-black text-indigo-950 inline-flex items-center gap-1.5">
                                            <QrCode className="h-3.5 w-3.5 text-indigo-600" />
                                            Automatic Mode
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
                                        Personalized QR sheets printed for every student enrolled in the target class.
                                    </p>
                                </button>
                            </div>
                        </div>

                        {mode === "duplicate" && (
                            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-2.5">
                                <label className="flex items-start gap-2.5 text-xs text-slate-900 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={copyAnswerKey}
                                        onChange={(e) => setCopyAnswerKey(e.target.checked)}
                                        className="mt-0.5 rounded border-indigo-400"
                                    />
                                    <span>
                                        <strong className="font-black">
                                            Copy Answer Key ({configuredKeyCount}/{sourceExam?.totalQuestions || totalQuestions} answers set)
                                        </strong>
                                        <span className="block text-[11px] text-slate-600">
                                            Creates an independent copy so editing Batch 2 never alters Batch 1&apos;s graded answers.
                                        </span>
                                    </span>
                                </label>

                                {copyAnswerKey && keyIsComplete && (
                                    <label className="flex items-start gap-2.5 text-xs text-slate-900 cursor-pointer pt-1 border-t border-indigo-200/70">
                                        <input
                                            type="checkbox"
                                            checked={publishImmediately}
                                            onChange={(e) => setPublishImmediately(e.target.checked)}
                                            className="mt-0.5 rounded border-indigo-400"
                                        />
                                        <span>
                                            <strong className="font-black text-indigo-950">
                                                Publish immediately for examiners
                                            </strong>
                                            <span className="block text-[11px] text-slate-600">
                                                Leave unchecked (recommended) to review &amp; print updated sheets in Draft first.
                                            </span>
                                        </span>
                                    </label>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="flex justify-end gap-2 px-5 sm:px-6 py-4 border-t border-slate-100 bg-white shrink-0">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                            className="rounded-xl text-xs font-bold"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={submitting || (needsAutoSubject && !autoCreateSubject)}
                            className="rounded-xl text-xs font-bold"
                        >
                            {submitting ? (
                                <>
                                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                                    {mode === "duplicate"
                                        ? "Duplicating..."
                                        : mode === "edit"
                                          ? "Saving Changes..."
                                          : "Creating..."}
                                </>
                            ) : mode === "duplicate" ? (
                                "Duplicate & Preview Sheet"
                            ) : mode === "edit" ? (
                                "Save Exam Updates"
                            ) : (
                                "Create & Set Answer Key"
                            )}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}
