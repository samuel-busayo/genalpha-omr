"use client";

import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
    createSession,
    toggleSessionStatus,
    deleteSession,
    updateSession,
    createTerm,
    toggleTermStatus,
    deleteTerm,
    createMock,
    toggleMockStatus,
    deleteMock,
    createClass,
    toggleClassStatus,
    updateClass,
    createClassArm,
    updateClassArm,
    createSubjects,
    deleteClass,
    deleteClassArm,
    deleteSubjectGroup,
    toggleSubjectGroupStatus,
    syncSubjectGroup,
} from "@/app/actions/admin-academics";

function ConfirmDeleteDialog({ open, onOpenChange, onConfirm, title, description }: any) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[420px] rounded-2xl border border-slate-200 p-6 bg-white shadow-lg">
                <DialogHeader>
                    <DialogTitle className="text-lg font-bold text-slate-900">
                        {title || "Confirm Deletion"}
                    </DialogTitle>
                    <DialogDescription className="text-xs sm:text-sm text-slate-500 pt-1">
                        {description ||
                            "Are you sure you want to proceed? This action is permanent and cannot be undone."}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="mt-4 flex gap-2">
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        className="h-9 px-4 rounded-lg border-slate-200 text-xs font-semibold"
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={() => {
                            onConfirm();
                            onOpenChange(false);
                        }}
                        className="h-9 px-4 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
                    >
                        Delete Permanently
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function AcademicsTabs({
    sessions,
    classes,
    subjects,
    gradingSystems,
    themePrimary = "#1d4ed8",
}: any) {
    const [activeTab, setActiveTab] = useState<"sessions" | "classes" | "subjects">("sessions");

    const uniqueSubjectCount = useMemo(
        () =>
            new Set((subjects || []).map((s: any) => String(s.name || "").toLowerCase().trim()))
                .size,
        [subjects]
    );

    const tabs = [
        { id: "sessions" as const, label: "Sessions & Terms", count: sessions?.length || 0 },
        { id: "classes" as const, label: "Classes & Arms", count: classes?.length || 0 },
        { id: "subjects" as const, label: "Subjects", count: uniqueSubjectCount },
    ];

    return (
        <div className="space-y-5">
            {/* Clean Segmented Sub-Section Switcher */}
            <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-xl border border-slate-200 gap-1">
                {tabs.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={cn(
                                "px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2",
                                isActive
                                    ? "bg-white text-slate-900 shadow-xs"
                                    : "text-slate-600 hover:text-slate-900"
                            )}
                        >
                            <span>{tab.label}</span>
                            <span
                                className={cn(
                                    "px-1.5 py-0.5 rounded text-[11px] font-semibold tabular-nums",
                                    isActive
                                        ? "bg-slate-100 text-slate-800"
                                        : "bg-slate-200/70 text-slate-600"
                                )}
                            >
                                {tab.count}
                            </span>
                        </button>
                    );
                })}
            </div>

            <div>
                {activeTab === "sessions" && (
                    <SessionsTab
                        sessions={sessions}
                        gradingSystems={gradingSystems}
                        themePrimary={themePrimary}
                    />
                )}
                {activeTab === "classes" && (
                    <ClassesTab classes={classes} themePrimary={themePrimary} />
                )}
                {activeTab === "subjects" && (
                    <SubjectsTab
                        subjects={subjects}
                        classes={classes}
                        themePrimary={themePrimary}
                    />
                )}
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════
   SUB-SECTION 1: SESSIONS & TERMS
   ═══════════════════════════════════════════════════════════════════════════ */

function SessionsTab({ sessions, gradingSystems, themePrimary }: any) {
    const [open, setOpen] = useState(false);
    const [name, setName] = useState("");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [isActive, setIsActive] = useState(false);
    const [loading, setLoading] = useState(false);

    const handleCreate = async () => {
        if (!name.trim() || !startDate || !endDate) return;
        setLoading(true);
        const res: any = await createSession(
            name.trim(),
            new Date(startDate),
            new Date(endDate),
            isActive
        );
        setLoading(false);
        if (res?.error) {
            toast.error(res.error);
            return;
        }
        toast.success("Academic session created.");
        setName("");
        setStartDate("");
        setEndDate("");
        setIsActive(false);
        setOpen(false);
    };

    return (
        <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-base font-bold text-slate-900">
                        Academic Sessions &amp; Terms
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Manage institutional school years, active academic terms, and mock examination windows.
                    </p>
                </div>
                <Button
                    onClick={() => setOpen(true)}
                    className="h-10 px-4 rounded-lg text-sm font-semibold text-white self-start sm:self-center"
                    style={{ backgroundColor: themePrimary }}
                >
                    New Session
                </Button>
            </div>

            {sessions.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl py-16 px-6 text-center">
                    <p className="text-sm font-semibold text-slate-700">
                        No academic sessions configured
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                        Create your first academic session (e.g. 2026/2027) to begin mapping terms.
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {sessions.map((session: any) => (
                        <SessionCard
                            key={session.id}
                            session={session}
                            gradingSystems={gradingSystems}
                            themePrimary={themePrimary}
                        />
                    ))}
                </div>
            )}

            {/* Create Session Modal */}
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-md rounded-2xl border border-slate-200 p-6 bg-white shadow-lg">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-bold text-slate-900">
                            Create Academic Session
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 pt-0.5">
                            Define the academic calendar year and start/end dates.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">
                                Session Name <span className="text-rose-600">*</span>
                            </Label>
                            <Input
                                placeholder="e.g. 2026/2027"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="h-10 rounded-lg border-slate-200"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-slate-700">
                                    Start Date <span className="text-rose-600">*</span>
                                </Label>
                                <Input
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="h-10 rounded-lg border-slate-200"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-slate-700">
                                    End Date <span className="text-rose-600">*</span>
                                </Label>
                                <Input
                                    type="date"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    className="h-10 rounded-lg border-slate-200"
                                />
                            </div>
                        </div>
                        <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                            <div>
                                <p className="text-xs font-semibold text-slate-800">
                                    Set as Active Session
                                </p>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    Only one session can be active across the school at a time.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsActive((v) => !v)}
                                className={cn(
                                    "relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shrink-0",
                                    isActive ? "bg-emerald-600" : "bg-slate-300"
                                )}
                            >
                                <span
                                    className={cn(
                                        "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                                        isActive ? "translate-x-6" : "translate-x-1"
                                    )}
                                />
                            </button>
                        </div>
                        {isActive && (
                            <p className="text-xs text-amber-800 font-medium bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                Activating this session will automatically deactivate the current active session.
                            </p>
                        )}
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            onClick={() => setOpen(false)}
                            className="h-9 px-4 rounded-lg border-slate-200 text-xs font-semibold"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleCreate}
                            disabled={loading || !name.trim() || !startDate || !endDate}
                            className="h-9 px-4 rounded-lg text-xs font-semibold text-white"
                            style={{ backgroundColor: themePrimary }}
                        >
                            {loading ? "Creating..." : "Create Session"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

const TERM_LABELS: Record<string, string> = {
    FIRST: "First Term",
    SECOND: "Second Term",
    THIRD: "Third Term",
};

function SessionCard({
    session,
    gradingSystems,
    themePrimary,
}: {
    session: any;
    gradingSystems: any[];
    themePrimary: string;
}) {
    const [openEdit, setOpenEdit] = useState(false);
    const [openAddTerm, setOpenAddTerm] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);

    const [editName, setEditName] = useState(session.name);
    const [editStart, setEditStart] = useState<string>(
        session.startDate ? new Date(session.startDate).toISOString().split("T")[0] || "" : ""
    );
    const [editEnd, setEditEnd] = useState<string>(
        session.endDate ? new Date(session.endDate).toISOString().split("T")[0] || "" : ""
    );
    const [loadingEdit, setLoadingEdit] = useState(false);

    // Add Term modal state
    const [termLabel, setTermLabel] = useState("");
    const [subType, setSubType] = useState<"" | "MID" | "MAIN" | "BOTH">("");
    const [termStart, setTermStart] = useState("");
    const [termEnd, setTermEnd] = useState("");
    const [loadingTerm, setLoadingTerm] = useState(false);

    const handleUpdateSession = async () => {
        if (!editName.trim() || !editStart || !editEnd) return;
        setLoadingEdit(true);
        const res: any = await updateSession(
            session.id,
            editName.trim(),
            new Date(editStart),
            new Date(editEnd)
        );
        setLoadingEdit(false);
        if (res?.error) {
            toast.error(res.error);
            return;
        }
        toast.success("Session updated.");
        setOpenEdit(false);
    };

    const handleAddTerm = async () => {
        if (!termLabel || !subType || !termStart || !termEnd) return;
        setLoadingTerm(true);
        const res: any = await createTerm(
            TERM_LABELS[termLabel] ?? termLabel,
            session.id,
            new Date(termStart),
            new Date(termEnd),
            subType
        );
        setLoadingTerm(false);
        if (res?.error) {
            toast.error(res.error);
            return;
        }
        toast.success("Academic term added.");
        setTermLabel("");
        setSubType("");
        setTermStart("");
        setTermEnd("");
        setOpenAddTerm(false);
    };

    const terms: any[] = session.terms || [];

    return (
        <div
            className={cn(
                "bg-white border rounded-xl overflow-hidden",
                session.isActive ? "border-emerald-300" : "border-slate-200"
            )}
        >
            {/* Session Header Bar */}
            <div className="px-6 py-4 bg-slate-50/70 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-base font-bold text-slate-900">{session.name}</h3>
                    {session.isActive ? (
                        <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            Active Session
                        </span>
                    ) : (
                        <span className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                            Inactive
                        </span>
                    )}
                    <span className="text-xs text-slate-500">
                        {session.startDate
                            ? new Date(session.startDate).toLocaleDateString("en-GB", {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                              })
                            : "—"}{" "}
                        –{" "}
                        {session.endDate
                            ? new Date(session.endDate).toLocaleDateString("en-GB", {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                              })
                            : "—"}
                    </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {!session.isActive && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => toggleSessionStatus(session.id, true)}
                            className="h-8 px-3 rounded-lg border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-semibold"
                        >
                            Set Active
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setOpenAddTerm(true)}
                        className="h-8 px-3 rounded-lg border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                    >
                        Add Term
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setOpenEdit(true)}
                        className="h-8 px-3 rounded-lg border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold"
                    >
                        Edit
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDeleteOpen(true)}
                        className="h-8 px-3 rounded-lg border-rose-200 bg-white text-rose-600 hover:bg-rose-50 text-xs font-semibold"
                    >
                        Delete
                    </Button>
                </div>
            </div>

            {/* Terms Grid / List */}
            <div className="p-6">
                {terms.length === 0 ? (
                    <div className="py-6 text-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50">
                        <p className="text-xs font-semibold text-slate-600">
                            No terms mapped to {session.name} yet.
                        </p>
                        <button
                            type="button"
                            onClick={() => setOpenAddTerm(true)}
                            className="text-xs font-semibold text-primary hover:underline mt-1"
                        >
                            + Add First Term
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {terms.map((term: any) => (
                            <TermCard
                                key={term.id}
                                term={term}
                                sessionId={session.id}
                                gradingSystems={gradingSystems}
                            />
                        ))}
                    </div>
                )}
            </div>

            <ConfirmDeleteDialog
                open={deleteOpen}
                onOpenChange={setDeleteOpen}
                onConfirm={() => deleteSession(session.id)}
                title="Delete Academic Session"
                description={`Delete "${session.name}"? All associated terms and structural records under this session will be removed.`}
            />

            {/* Edit Session Dialog */}
            <Dialog open={openEdit} onOpenChange={setOpenEdit}>
                <DialogContent className="sm:max-w-md rounded-2xl border border-slate-200 p-6 bg-white shadow-lg">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-bold text-slate-900">
                            Edit Academic Session
                        </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">
                                Session Name
                            </Label>
                            <Input
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="h-10 rounded-lg border-slate-200"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-slate-700">
                                    Start Date
                                </Label>
                                <Input
                                    type="date"
                                    value={editStart}
                                    onChange={(e) => setEditStart(e.target.value)}
                                    className="h-10 rounded-lg border-slate-200"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-slate-700">
                                    End Date
                                </Label>
                                <Input
                                    type="date"
                                    value={editEnd}
                                    onChange={(e) => setEditEnd(e.target.value)}
                                    className="h-10 rounded-lg border-slate-200"
                                />
                            </div>
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            onClick={() => setOpenEdit(false)}
                            className="h-9 px-4 rounded-lg border-slate-200 text-xs font-semibold"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleUpdateSession}
                            disabled={loadingEdit || !editName.trim() || !editStart || !editEnd}
                            className="h-9 px-4 rounded-lg text-xs font-semibold text-white"
                            style={{ backgroundColor: themePrimary }}
                        >
                            {loadingEdit ? "Saving..." : "Save Changes"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Add Term Dialog */}
            <Dialog open={openAddTerm} onOpenChange={setOpenAddTerm}>
                <DialogContent className="sm:max-w-md rounded-2xl border border-slate-200 p-6 bg-white shadow-lg">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-bold text-slate-900">
                            Add Term to {session.name}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 pt-0.5">
                            Choose the academic term, report cycle type, and term dates.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">
                                Academic Term <span className="text-rose-600">*</span>
                            </Label>
                            <select
                                value={termLabel}
                                onChange={(e) => {
                                    setTermLabel(e.target.value);
                                    if (!subType) setSubType("MAIN");
                                }}
                                className="h-10 w-full text-sm font-medium px-3 rounded-lg border border-slate-200 bg-white text-slate-800"
                            >
                                <option value="">Select term...</option>
                                <option value="FIRST">First Term</option>
                                <option value="SECOND">Second Term</option>
                                <option value="THIRD">Third Term</option>
                            </select>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">
                                Assessment Cycle <span className="text-rose-600">*</span>
                            </Label>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { key: "MID" as const, label: "Mid-Term" },
                                    { key: "MAIN" as const, label: "Main Term" },
                                    { key: "BOTH" as const, label: "Create Both" },
                                ].map((opt) => (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => setSubType(opt.key)}
                                        className={cn(
                                            "h-9 rounded-lg border text-xs font-semibold transition-colors",
                                            subType === opt.key
                                                ? "bg-slate-900 text-white border-slate-900"
                                                : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                                        )}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-slate-700">
                                    Start Date <span className="text-rose-600">*</span>
                                </Label>
                                <Input
                                    type="date"
                                    value={termStart}
                                    onChange={(e) => setTermStart(e.target.value)}
                                    className="h-10 rounded-lg border-slate-200"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-slate-700">
                                    End Date <span className="text-rose-600">*</span>
                                </Label>
                                <Input
                                    type="date"
                                    value={termEnd}
                                    onChange={(e) => setTermEnd(e.target.value)}
                                    className="h-10 rounded-lg border-slate-200"
                                />
                            </div>
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            onClick={() => setOpenAddTerm(false)}
                            className="h-9 px-4 rounded-lg border-slate-200 text-xs font-semibold"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleAddTerm}
                            disabled={loadingTerm || !termLabel || !subType || !termStart || !termEnd}
                            className="h-9 px-4 rounded-lg text-xs font-semibold text-white"
                            style={{ backgroundColor: themePrimary }}
                        >
                            {loadingTerm
                                ? "Saving..."
                                : subType === "BOTH"
                                ? "Create Both Terms"
                                : "Save Term"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function TermCard({
    term,
    sessionId,
}: {
    term: any;
    sessionId: string;
    gradingSystems: any[];
}) {
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [addingMock, setAddingMock] = useState(false);
    const [mockToDelete, setMockToDelete] = useState<any | null>(null);

    const mocks: any[] = term.mockExams || [];
    const canAddMock = mocks.length < 4;

    const handleAddMock = async () => {
        setAddingMock(true);
        const res: any = await createMock(term.id, sessionId);
        setAddingMock(false);
        if (res?.error) {
            toast.error(res.error);
        } else {
            toast.success("Mock window added.");
        }
    };

    return (
        <div
            className={cn(
                "rounded-xl border p-4 flex flex-col justify-between gap-4",
                term.isActive
                    ? "bg-emerald-50/40 border-emerald-200"
                    : "bg-slate-50/50 border-slate-200"
            )}
        >
            <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-slate-900">{term.name}</h4>
                            {term.isActive && (
                                <span className="inline-flex items-center rounded bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    Active
                                </span>
                            )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                            {term.startDate
                                ? new Date(term.startDate).toLocaleDateString("en-GB", {
                                      day: "2-digit",
                                      month: "short",
                                      year: "numeric",
                                  })
                                : "—"}{" "}
                            –{" "}
                            {term.endDate
                                ? new Date(term.endDate).toLocaleDateString("en-GB", {
                                      day: "2-digit",
                                      month: "short",
                                      year: "numeric",
                                  })
                                : "—"}
                        </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                        {!term.isActive && (
                            <button
                                type="button"
                                onClick={() => toggleTermStatus(term.id, true)}
                                className="px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:border-slate-300 text-[11px] font-semibold text-slate-700 hover:text-slate-900"
                            >
                                Activate
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setDeleteOpen(true)}
                            className="px-2 py-1 rounded-md bg-white border border-rose-200 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                        >
                            Remove
                        </button>
                    </div>
                </div>

                {/* Mock Exams Sub-Section */}
                <div className="pt-3 border-t border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-600">
                            Mock Exams ({mocks.length}/4)
                        </span>
                        {canAddMock && (
                            <button
                                type="button"
                                onClick={handleAddMock}
                                disabled={addingMock}
                                className="text-[11px] font-semibold text-primary hover:underline disabled:opacity-50"
                            >
                                {addingMock ? "Adding..." : "+ Add Mock"}
                            </button>
                        )}
                    </div>

                    {mocks.length === 0 ? (
                        <p className="text-[11px] text-slate-400">No mock windows configured.</p>
                    ) : (
                        <div className="space-y-1.5">
                            {mocks.map((mock: any) => (
                                <div
                                    key={mock.id}
                                    className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                                >
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className="text-xs font-semibold text-slate-800 truncate">
                                            {mock.name}
                                        </span>
                                        {mock.isActive && (
                                            <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.2 rounded">
                                                Active
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => toggleMockStatus(mock.id, !mock.isActive)}
                                            className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200"
                                        >
                                            {mock.isActive ? "Deactivate" : "Activate"}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setMockToDelete(mock)}
                                            className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 px-1.5 py-0.5"
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <ConfirmDeleteDialog
                open={deleteOpen}
                onOpenChange={setDeleteOpen}
                onConfirm={() => deleteTerm(term.id)}
                title="Delete Term"
                description={`Delete "${term.name}"? This action cannot be undone.`}
            />

            <ConfirmDeleteDialog
                open={Boolean(mockToDelete)}
                onOpenChange={(open: boolean) => {
                    if (!open) setMockToDelete(null);
                }}
                onConfirm={() => {
                    if (mockToDelete) deleteMock(mockToDelete.id);
                    setMockToDelete(null);
                }}
                title="Delete Mock Exam"
                description={`Delete "${mockToDelete?.name}"? Recorded scores for this mock will be permanently removed.`}
            />
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════
   SUB-SECTION 2: CLASSES & ARMS
   ═══════════════════════════════════════════════════════════════════════════ */

function ClassesTab({ classes, themePrimary }: any) {
    const [open, setOpen] = useState(false);
    const [className, setClassName] = useState("");
    const [numArms, setNumArms] = useState<number | "">("");
    const [arms, setArms] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "DISABLED">("ALL");

    const handleNumArmsChange = (val: string) => {
        const count = parseInt(val);
        if (isNaN(count) || count < 0) {
            setNumArms("");
            setArms([]);
            return;
        }
        setNumArms(count);
        setArms((prev) => {
            const next = [...prev];
            if (count > next.length) {
                while (next.length < count) next.push("");
            } else if (count < next.length) {
                next.length = count;
            }
            return next;
        });
    };

    const handleArmNameChange = (index: number, val: string) => {
        setArms((prev) => {
            const next = [...prev];
            next[index] = val;
            return next;
        });
    };

    const handleCreate = async () => {
        if (!className.trim()) return;
        setLoading(true);
        setError(null);
        const validArms = arms.filter((a) => a.trim() !== "");
        const res = await createClass(className.trim(), validArms);
        setLoading(false);
        if (res?.error) {
            setError(res.error);
            return;
        }
        toast.success(`Class "${className.trim()}" created.`);
        setClassName("");
        setNumArms("");
        setArms([]);
        setOpen(false);
    };

    const filteredClasses = useMemo(() => {
        return (classes || []).filter((cls: any) => {
            if (statusFilter !== "ALL" && cls.status !== statusFilter) return false;
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const matchName = cls.name.toLowerCase().includes(q);
                const matchArm = (cls.arms || []).some((a: any) =>
                    a.name.toLowerCase().includes(q)
                );
                if (!matchName && !matchArm) return false;
            }
            return true;
        });
    }, [classes, searchQuery, statusFilter]);

    return (
        <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-base font-bold text-slate-900">Classes &amp; Arms</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Configure grade levels and class arm subdivisions across your school.
                        </p>
                    </div>
                    <Button
                        onClick={() => setOpen(true)}
                        className="h-10 px-4 rounded-lg text-sm font-semibold text-white self-start sm:self-center"
                        style={{ backgroundColor: themePrimary }}
                    >
                        Add Class
                    </Button>
                </div>

                {/* Filter Bar */}
                <div className="px-6 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <Input
                        placeholder="Search classes or arms..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="h-9 sm:max-w-xs rounded-lg bg-white border-slate-200 text-xs font-medium"
                    />
                    <div className="inline-flex items-center rounded-lg bg-slate-200/70 p-0.5 self-start sm:self-auto">
                        {(["ALL", "ACTIVE", "DISABLED"] as const).map((st) => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                className={cn(
                                    "px-3 py-1 rounded-md text-xs font-semibold transition-colors",
                                    statusFilter === st
                                        ? "bg-white text-slate-900 shadow-xs"
                                        : "text-slate-600 hover:text-slate-900"
                                )}
                            >
                                {st === "ALL" ? "All" : st === "ACTIVE" ? "Active" : "Disabled"}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Classes Table */}
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50 hover:bg-slate-50 border-b border-slate-200">
                                <TableHead className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                    Class Level
                                </TableHead>
                                <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                    Configured Arms
                                </TableHead>
                                <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                    Students
                                </TableHead>
                                <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                    Status
                                </TableHead>
                                <TableHead className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 text-right">
                                    Actions
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-slate-100 bg-white">
                            {filteredClasses.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="py-14 text-center">
                                        <p className="text-sm font-semibold text-slate-700">
                                            {classes.length === 0
                                                ? "No classes configured yet"
                                                : "No classes match your filter"}
                                        </p>
                                        <p className="text-xs text-slate-500 mt-1">
                                            {classes.length === 0
                                                ? "Click Add Class above to create levels such as JSS 1 or Primary 1."
                                                : "Try clearing your search query or status filter."}
                                        </p>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredClasses.map((cls: any) => (
                                    <ClassRow
                                        key={cls.id}
                                        cls={cls}
                                        themePrimary={themePrimary}
                                    />
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>

            {/* Add Class Dialog */}
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 p-6 bg-white shadow-lg">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-bold text-slate-900">
                            Add New Class
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 pt-0.5">
                            Create a class level and optionally define its arms (e.g. Gold, Green, Science).
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        {error && (
                            <div className="p-3 text-xs font-semibold bg-rose-50 text-rose-700 rounded-lg border border-rose-200">
                                {error}
                            </div>
                        )}
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">
                                Class Name <span className="text-rose-600">*</span>
                            </Label>
                            <Input
                                placeholder="e.g. JSS 1"
                                value={className}
                                onChange={(e) => setClassName(e.target.value)}
                                className="h-10 rounded-lg border-slate-200"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">
                                Number of Arms <span className="text-slate-400 font-normal">(0 if unstreamed)</span>
                            </Label>
                            <Input
                                type="number"
                                min="0"
                                placeholder="e.g. 3"
                                value={numArms}
                                onChange={(e) => handleNumArmsChange(e.target.value)}
                                className="h-10 rounded-lg border-slate-200"
                            />
                        </div>
                        {arms.length > 0 && (
                            <div className="space-y-2.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                                <Label className="text-xs font-semibold text-slate-700 block">
                                    Arm Names
                                </Label>
                                {arms.map((armName, idx) => (
                                    <div key={idx} className="flex items-center gap-2.5">
                                        <span className="text-xs font-semibold text-slate-500 w-5 text-right tabular-nums">
                                            {idx + 1}.
                                        </span>
                                        <Input
                                            placeholder={`Arm ${idx + 1} (e.g. Science)`}
                                            value={armName}
                                            onChange={(e) => handleArmNameChange(idx, e.target.value)}
                                            className="h-9 flex-1 bg-white rounded-lg border-slate-200 text-sm"
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            onClick={() => setOpen(false)}
                            className="h-9 px-4 rounded-lg border-slate-200 text-xs font-semibold"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleCreate}
                            disabled={loading || !className.trim()}
                            className="h-9 px-4 rounded-lg text-xs font-semibold text-white"
                            style={{ backgroundColor: themePrimary }}
                        >
                            {loading ? "Saving..." : "Save Class"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function ClassRow({ cls, themePrimary }: any) {
    const [openEdit, setOpenEdit] = useState(false);
    const [deleteClassOpen, setDeleteClassOpen] = useState(false);
    const [armToDelete, setArmToDelete] = useState<string | null>(null);
    const [editName, setEditName] = useState(cls.name);
    const [armEdits, setArmEdits] = useState<Record<string, string>>({});
    const [newArmName, setNewArmName] = useState("");
    const [addingArm, setAddingArm] = useState(false);
    const [updateError, setUpdateError] = useState<string | null>(null);

    const handleUpdateClass = async () => {
        if (!editName.trim()) return;
        setUpdateError(null);
        const res = await updateClass(cls.id, editName.trim());
        if (res?.error) {
            setUpdateError(res.error);
            return;
        }
        toast.success("Class updated.");
        setOpenEdit(false);
    };

    const handleUpdateArmName = async (armId: string) => {
        const newName = armEdits[armId];
        if (!newName || !newName.trim()) return;
        await updateClassArm(armId, newName.trim());
        toast.success("Arm name updated.");
    };

    const handleAddArm = async () => {
        if (!newArmName.trim()) return;
        setAddingArm(true);
        await createClassArm(newArmName.trim(), cls.id);
        setNewArmName("");
        setAddingArm(false);
        toast.success("Arm added.");
    };

    const arms = cls.arms || [];
    const studentCount = cls._count?.students ?? 0;

    return (
        <TableRow className="hover:bg-slate-50/70 transition-colors">
            <TableCell className="px-6 py-3.5">
                <span className="text-sm font-bold text-slate-900">{cls.name}</span>
                <span className="block text-[11px] text-slate-500">
                    {arms.length} {arms.length === 1 ? "arm" : "arms"}
                </span>
            </TableCell>

            <TableCell className="px-4 py-3.5">
                {arms.length === 0 ? (
                    <span className="text-xs text-slate-400">No arms configured</span>
                ) : (
                    <div className="flex flex-wrap gap-1.5">
                        {arms.map((arm: any) => (
                            <span
                                key={arm.id}
                                className="inline-flex items-center rounded-md bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700"
                            >
                                {arm.name}
                            </span>
                        ))}
                    </div>
                )}
            </TableCell>

            <TableCell className="px-4 py-3.5 text-xs font-semibold text-slate-700 tabular-nums">
                {studentCount} enrolled
            </TableCell>

            <TableCell className="px-4 py-3.5">
                <button
                    type="button"
                    onClick={() =>
                        toggleClassStatus(cls.id, cls.status === "ACTIVE" ? "DISABLED" : "ACTIVE")
                    }
                    className={cn(
                        "inline-flex items-center rounded-md border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                        cls.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                            : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200"
                    )}
                    title="Click to toggle status"
                >
                    {cls.status === "ACTIVE" ? "Active" : "Disabled"}
                </button>
            </TableCell>

            <TableCell className="px-6 py-3.5 text-right">
                <div className="inline-flex items-center gap-2">
                    <Button
                        onClick={() => setOpenEdit(true)}
                        variant="outline"
                        size="sm"
                        className="h-8 px-3 rounded-lg border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        Manage
                    </Button>
                    <Button
                        onClick={() => setDeleteClassOpen(true)}
                        variant="outline"
                        size="sm"
                        className="h-8 px-3 rounded-lg border-rose-200 bg-white text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                        Delete
                    </Button>
                </div>
            </TableCell>

            <ConfirmDeleteDialog
                open={deleteClassOpen}
                onOpenChange={setDeleteClassOpen}
                onConfirm={() => deleteClass(cls.id)}
                title="Delete Class Structure"
                description={`Delete "${cls.name}"? All arms under this class will also be permanently removed.`}
            />

            <ConfirmDeleteDialog
                open={Boolean(armToDelete)}
                onOpenChange={(v: boolean) => {
                    if (!v) setArmToDelete(null);
                }}
                onConfirm={() => {
                    if (armToDelete) deleteClassArm(armToDelete);
                    setArmToDelete(null);
                }}
                title="Delete Class Arm"
                description="Delete this specific class arm? Bound records will be permanently removed."
            />

            <Dialog open={openEdit} onOpenChange={setOpenEdit}>
                <DialogContent className="sm:max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 p-6 bg-white shadow-lg">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-bold text-slate-900">
                            Manage Class &amp; Arms
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 pt-0.5">
                            Rename {cls.name} or add/remove class arms.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        {updateError && (
                            <div className="p-3 text-xs font-semibold bg-rose-50 text-rose-700 rounded-lg border border-rose-200">
                                {updateError}
                            </div>
                        )}
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">
                                Class Name
                            </Label>
                            <Input
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="h-10 rounded-lg border-slate-200"
                            />
                        </div>
                        <div className="space-y-2.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                            <Label className="text-xs font-semibold text-slate-700 block">
                                Configured Arms
                            </Label>
                            {arms.map((arm: any) => (
                                <div key={arm.id} className="flex items-center gap-2">
                                    <Input
                                        value={
                                            armEdits[arm.id] !== undefined
                                                ? armEdits[arm.id]
                                                : arm.name
                                        }
                                        onChange={(e) =>
                                            setArmEdits({ ...armEdits, [arm.id]: e.target.value })
                                        }
                                        className="h-9 flex-1 text-xs bg-white rounded-lg border-slate-200"
                                    />
                                    {armEdits[arm.id] !== undefined &&
                                        armEdits[arm.id] !== arm.name && (
                                            <Button
                                                size="sm"
                                                onClick={() => handleUpdateArmName(arm.id)}
                                                className="h-9 px-3 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                                            >
                                                Save
                                            </Button>
                                        )}
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setArmToDelete(arm.id)}
                                        className="h-9 px-2.5 text-xs font-semibold rounded-lg border-rose-200 text-rose-600 hover:bg-rose-50 bg-white"
                                    >
                                        Remove
                                    </Button>
                                </div>
                            ))}
                            {arms.length === 0 && (
                                <p className="text-xs text-slate-400">No arms configured yet.</p>
                            )}

                            <div className="flex items-center gap-2 pt-3 border-t border-slate-200">
                                <Input
                                    placeholder="New arm name (e.g. Science)"
                                    value={newArmName}
                                    onChange={(e) => setNewArmName(e.target.value)}
                                    className="h-9 text-xs flex-1 bg-white rounded-lg border-slate-200"
                                />
                                <Button
                                    size="sm"
                                    onClick={handleAddArm}
                                    disabled={addingArm || !newArmName.trim()}
                                    className="h-9 px-3 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white"
                                >
                                    Add Arm
                                </Button>
                            </div>
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            onClick={() => setOpenEdit(false)}
                            className="h-9 px-4 rounded-lg border-slate-200 text-xs font-semibold"
                        >
                            Close
                        </Button>
                        <Button
                            onClick={handleUpdateClass}
                            disabled={!editName.trim()}
                            className="h-9 px-4 rounded-lg text-xs font-semibold text-white"
                            style={{ backgroundColor: themePrimary }}
                        >
                            Save Class Name
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </TableRow>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════
   SUB-SECTION 3: SUBJECTS
   ═══════════════════════════════════════════════════════════════════════════ */

function SubjectsTab({ subjects, classes, themePrimary }: any) {
    const [open, setOpen] = useState(false);
    const [selectedTargets, setSelectedTargets] = useState<
        Record<string, { allArms: boolean; specificArms: string[] }>
    >({});
    const [numSubjects, setNumSubjects] = useState<number | "">("");
    const [subjectNames, setSubjectNames] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [classFilter, setClassFilter] = useState("ALL");
    const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "DISABLED">("ALL");
    const [formError, setFormError] = useState<string | null>(null);

    const handleClassToggle = (classId: string, checked: boolean) => {
        setSelectedTargets((prev) => {
            const next = { ...prev };
            if (checked) {
                next[classId] = { allArms: true, specificArms: [] };
            } else {
                delete next[classId];
            }
            return next;
        });
    };

    const handleArmToggle = (classId: string, armId: string, checked: boolean) => {
        setSelectedTargets((prev) => {
            const clsTarget = prev[classId] || { allArms: false, specificArms: [] };
            let newSpecificArms = [...clsTarget.specificArms];
            if (checked) {
                if (!newSpecificArms.includes(armId)) newSpecificArms.push(armId);
            } else {
                newSpecificArms = newSpecificArms.filter((id) => id !== armId);
            }
            return {
                ...prev,
                [classId]: {
                    ...clsTarget,
                    allArms: false,
                    specificArms: newSpecificArms,
                },
            };
        });
    };

    const handleAllArmsToggle = (classId: string, checked: boolean) => {
        setSelectedTargets((prev) => ({
            ...prev,
            [classId]: {
                allArms: checked,
                specificArms: [],
            },
        }));
    };

    const handleNumSubjectsChange = (val: string) => {
        const count = parseInt(val);
        if (isNaN(count) || count < 0) {
            setNumSubjects("");
            setSubjectNames([]);
            return;
        }
        setNumSubjects(count);
        setSubjectNames((prev) => {
            const next = [...prev];
            if (count > next.length) {
                while (next.length < count) next.push("");
            } else if (count < next.length) {
                next.length = count;
            }
            return next;
        });
    };

    const handleSubjectNameChange = (index: number, val: string) => {
        setSubjectNames((prev) => {
            const next = [...prev];
            next[index] = val;
            return next;
        });
    };

    const handleCreate = async () => {
        setLoading(true);
        setFormError(null);
        const validNames = subjectNames.filter((a) => a.trim() !== "");

        const payload: { name: string; classId: string; classArmId: string | null }[] = [];
        for (const name of validNames) {
            for (const classId in selectedTargets) {
                const target = selectedTargets[classId];
                if (!target) continue;
                if (target.allArms) {
                    payload.push({ name: name.trim(), classId, classArmId: null });
                } else if (target.specificArms.length > 0) {
                    for (const armId of target.specificArms) {
                        payload.push({ name: name.trim(), classId, classArmId: armId });
                    }
                } else {
                    payload.push({ name: name.trim(), classId, classArmId: null });
                }
            }
        }

        if (payload.length > 0) {
            const res = await createSubjects(payload);
            if (res?.error) {
                setFormError(res.error);
                setLoading(false);
                return;
            }
        }

        toast.success("Subjects added to curriculum.");
        setNumSubjects("");
        setSubjectNames([]);
        setSelectedTargets({});
        setLoading(false);
        setOpen(false);
    };

    const groupedSubjects = useMemo(() => {
        const map = (subjects || []).reduce((acc: any, sub: any) => {
            const key = sub.name.toLowerCase().trim();
            if (!acc[key]) acc[key] = { name: sub.name, instances: [], status: sub.status };
            acc[key].instances.push(sub);
            return acc;
        }, {});
        return Object.values(map) as any[];
    }, [subjects]);

    const filteredGroups = useMemo(() => {
        return groupedSubjects.filter((g: any) => {
            if (statusFilter !== "ALL" && g.status !== statusFilter) return false;
            if (searchTerm.trim() && !g.name.toLowerCase().includes(searchTerm.toLowerCase().trim())) {
                return false;
            }
            if (classFilter !== "ALL") {
                const hasClass = g.instances.some((sub: any) => sub.classId === classFilter);
                if (!hasClass) return false;
            }
            return true;
        });
    }, [groupedSubjects, searchTerm, classFilter, statusFilter]);

    return (
        <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-base font-bold text-slate-900">Curriculum Subjects</h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Manage subjects and synchronize which classes and arms offer each subject.
                        </p>
                    </div>
                    <Button
                        onClick={() => setOpen(true)}
                        className="h-10 px-4 rounded-lg text-sm font-semibold text-white self-start sm:self-center"
                        style={{ backgroundColor: themePrimary }}
                    >
                        Add Subjects
                    </Button>
                </div>

                {/* Filter Bar */}
                <div className="px-6 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 flex-1">
                        <Input
                            placeholder="Search subjects by name..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-9 sm:max-w-xs rounded-lg bg-white border-slate-200 text-xs font-medium"
                        />
                        <select
                            value={classFilter}
                            onChange={(e) => setClassFilter(e.target.value)}
                            className="h-9 rounded-lg bg-white border border-slate-200 text-xs font-semibold px-3 text-slate-700"
                        >
                            <option value="ALL">All Classes</option>
                            {classes.map((c: any) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                        {(searchTerm || classFilter !== "ALL" || statusFilter !== "ALL") && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchTerm("");
                                    setClassFilter("ALL");
                                    setStatusFilter("ALL");
                                }}
                                className="text-xs font-semibold text-rose-600 hover:text-rose-700 px-2"
                            >
                                Reset
                            </button>
                        )}
                    </div>

                    <div className="inline-flex items-center rounded-lg bg-slate-200/70 p-0.5 self-start md:self-auto">
                        {(["ALL", "ACTIVE", "DISABLED"] as const).map((st) => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                className={cn(
                                    "px-3 py-1 rounded-md text-xs font-semibold transition-colors",
                                    statusFilter === st
                                        ? "bg-white text-slate-900 shadow-xs"
                                        : "text-slate-600 hover:text-slate-900"
                                )}
                            >
                                {st === "ALL" ? "All" : st === "ACTIVE" ? "Active" : "Disabled"}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Subjects Table */}
                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50 hover:bg-slate-50 border-b border-slate-200">
                                <TableHead className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                    Subject Name
                                </TableHead>
                                <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                    Assigned Classes &amp; Arms
                                </TableHead>
                                <TableHead className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                    Status
                                </TableHead>
                                <TableHead className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 text-right">
                                    Actions
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-slate-100 bg-white">
                            {filteredGroups.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={4} className="py-14 text-center">
                                        <p className="text-sm font-semibold text-slate-700">
                                            {groupedSubjects.length === 0
                                                ? "No curriculum subjects configured"
                                                : "No subjects match your active filters"}
                                        </p>
                                        <p className="text-xs text-slate-500 mt-1">
                                            {groupedSubjects.length === 0
                                                ? "Add subjects and bind them to one or more classes."
                                                : "Try resetting your search or class filter."}
                                        </p>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredGroups.map((group: any) => (
                                    <GroupedSubjectRow
                                        key={group.name}
                                        group={group}
                                        classes={classes}
                                        themePrimary={themePrimary}
                                    />
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>

            {/* Add Subjects Dialog */}
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 p-6 bg-white shadow-lg">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-bold text-slate-900">
                            Add Curriculum Subjects
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 pt-0.5">
                            Select target classes/arms, then specify the subject names to allocate.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-5 py-2">
                        {formError && (
                            <div className="p-3 text-xs font-semibold bg-rose-50 text-rose-700 rounded-lg border border-rose-200">
                                {formError}
                            </div>
                        )}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label className="text-xs font-semibold text-slate-700">
                                    1. Select Target Classes &amp; Arms
                                </Label>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (Object.keys(selectedTargets).length === classes.length) {
                                            setSelectedTargets({});
                                        } else {
                                            const all: Record<
                                                string,
                                                { allArms: boolean; specificArms: string[] }
                                            > = {};
                                            classes.forEach((c: any) => {
                                                all[c.id] = { allArms: true, specificArms: [] };
                                            });
                                            setSelectedTargets(all);
                                        }
                                    }}
                                    className="text-xs font-semibold text-primary hover:underline"
                                >
                                    {Object.keys(selectedTargets).length === classes.length
                                        ? "Deselect All"
                                        : "Select All Classes"}
                                </button>
                            </div>
                            <div className="border border-slate-200 rounded-xl max-h-[240px] overflow-y-auto bg-slate-50 p-3 space-y-2">
                                {classes.map((cls: any) => {
                                    const isClassSelected = Boolean(selectedTargets[cls.id]);
                                    const targetState = selectedTargets[cls.id] || {
                                        allArms: false,
                                        specificArms: [],
                                    };

                                    return (
                                        <div
                                            key={cls.id}
                                            className="bg-white p-3 rounded-lg border border-slate-200"
                                        >
                                            <label className="flex items-center gap-2.5 font-semibold text-sm text-slate-800 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={isClassSelected}
                                                    onChange={(e) =>
                                                        handleClassToggle(cls.id, e.target.checked)
                                                    }
                                                    className="w-4 h-4 rounded accent-primary"
                                                />
                                                <span>{cls.name}</span>
                                            </label>

                                            {isClassSelected && cls.arms && cls.arms.length > 0 && (
                                                <div className="ml-6 mt-2.5 space-y-2 border-l-2 border-slate-200 pl-3.5">
                                                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                                        <input
                                                            type="checkbox"
                                                            checked={targetState.allArms}
                                                            onChange={(e) =>
                                                                handleAllArmsToggle(
                                                                    cls.id,
                                                                    e.target.checked
                                                                )
                                                            }
                                                            className="w-3.5 h-3.5 rounded accent-primary"
                                                        />
                                                        <span>Bind to All Arms</span>
                                                    </label>

                                                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1">
                                                        {cls.arms.map((arm: any) => (
                                                            <label
                                                                key={arm.id}
                                                                className="flex items-center gap-1.5 text-xs cursor-pointer"
                                                            >
                                                                <input
                                                                    type="checkbox"
                                                                    disabled={targetState.allArms}
                                                                    checked={targetState.specificArms.includes(
                                                                        arm.id
                                                                    )}
                                                                    onChange={(e) =>
                                                                        handleArmToggle(
                                                                            cls.id,
                                                                            arm.id,
                                                                            e.target.checked
                                                                        )
                                                                    }
                                                                    className="w-3.5 h-3.5 rounded accent-slate-800 disabled:opacity-40"
                                                                />
                                                                <span
                                                                    className={
                                                                        targetState.allArms
                                                                            ? "text-slate-400"
                                                                            : "text-slate-700"
                                                                    }
                                                                >
                                                                    {arm.name}
                                                                </span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">
                                2. Number of Subjects to Add
                            </Label>
                            <Input
                                type="number"
                                min="1"
                                placeholder="e.g. 5"
                                value={numSubjects}
                                onChange={(e) => handleNumSubjectsChange(e.target.value)}
                                className="h-10 rounded-lg border-slate-200"
                            />
                        </div>

                        {subjectNames.length > 0 && (
                            <div className="space-y-2.5 p-3.5 bg-slate-50 rounded-xl border border-slate-200 max-h-[240px] overflow-y-auto">
                                <Label className="text-xs font-semibold text-slate-700 block">
                                    3. Subject Names
                                </Label>
                                {subjectNames.map((name, idx) => (
                                    <div key={idx} className="flex items-center gap-2.5">
                                        <span className="text-xs font-semibold text-slate-500 w-5 text-right tabular-nums">
                                            {idx + 1}.
                                        </span>
                                        <Input
                                            placeholder={`Subject ${idx + 1} (e.g. Mathematics)`}
                                            value={name}
                                            onChange={(e) =>
                                                handleSubjectNameChange(idx, e.target.value)
                                            }
                                            className="h-9 flex-1 bg-white rounded-lg border-slate-200 text-sm"
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            onClick={() => setOpen(false)}
                            className="h-9 px-4 rounded-lg border-slate-200 text-xs font-semibold"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleCreate}
                            disabled={
                                loading ||
                                Object.keys(selectedTargets).length === 0 ||
                                subjectNames.filter((n) => n.trim()).length === 0
                            }
                            className="h-9 px-4 rounded-lg text-xs font-semibold text-white"
                            style={{ backgroundColor: themePrimary }}
                        >
                            {loading ? (
                                <>
                                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> Saving...
                                </>
                            ) : (
                                "Save Subjects"
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function GroupedSubjectRow({ group, classes, themePrimary }: any) {
    const [openEdit, setOpenEdit] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [editName, setEditName] = useState(group.name);
    const [loading, setLoading] = useState(false);

    const getInitialTargets = () => {
        const initialTargets: Record<string, { allArms: boolean; specificArms: string[] }> = {};
        group.instances.forEach((sub: any) => {
            if (!initialTargets[sub.classId]) {
                initialTargets[sub.classId] = { allArms: false, specificArms: [] };
            }
            const target = initialTargets[sub.classId];
            if (target) {
                if (sub.classArmId === null) {
                    target.allArms = true;
                } else if (!target.specificArms.includes(sub.classArmId)) {
                    target.specificArms.push(sub.classArmId);
                }
            }
        });
        return initialTargets;
    };

    const [selectedTargets, setSelectedTargets] = useState<
        Record<string, { allArms: boolean; specificArms: string[] }>
    >(getInitialTargets());

    const handleOpenEdit = (open: boolean) => {
        setOpenEdit(open);
        if (open) {
            setEditName(group.name);
            setSelectedTargets(getInitialTargets());
        }
    };

    const handleClassToggle = (classId: string, checked: boolean) => {
        setSelectedTargets((prev) => {
            const next = { ...prev };
            if (checked) {
                next[classId] = { allArms: true, specificArms: [] };
            } else {
                delete next[classId];
            }
            return next;
        });
    };

    const handleArmToggle = (classId: string, armId: string, checked: boolean) => {
        setSelectedTargets((prev) => {
            const clsTarget = prev[classId] || { allArms: false, specificArms: [] };
            let newSpecificArms = [...clsTarget.specificArms];
            if (checked) {
                if (!newSpecificArms.includes(armId)) newSpecificArms.push(armId);
            } else {
                newSpecificArms = newSpecificArms.filter((id) => id !== armId);
            }
            return {
                ...prev,
                [classId]: {
                    ...clsTarget,
                    allArms: false,
                    specificArms: newSpecificArms,
                },
            };
        });
    };

    const handleAllArmsToggle = (classId: string, checked: boolean) => {
        setSelectedTargets((prev) => ({
            ...prev,
            [classId]: {
                allArms: checked,
                specificArms: [],
            },
        }));
    };

    const handleUpdate = async () => {
        if (!editName.trim()) return;
        setLoading(true);
        const payload: { classId: string; classArmId: string | null }[] = [];

        for (const classId in selectedTargets) {
            const target = selectedTargets[classId];
            if (!target) continue;
            if (target.allArms) {
                payload.push({ classId, classArmId: null });
            } else if (target.specificArms.length > 0) {
                for (const armId of target.specificArms) {
                    payload.push({ classId, classArmId: armId });
                }
            } else {
                payload.push({ classId, classArmId: null });
            }
        }

        const res = await syncSubjectGroup(group.name, editName.trim(), payload);
        setLoading(false);
        if (res?.error) {
            toast.error(res.error);
            return;
        }
        toast.success("Subject allocations updated.");
        setOpenEdit(false);
    };

    const classGroups = Object.values(
        group.instances.reduce((acc: any, sub: any) => {
            if (!acc[sub.classId]) acc[sub.classId] = { class: sub.class, allArms: false, arms: [] };
            if (sub.classArmId === null) acc[sub.classId].allArms = true;
            else if (sub.classArm) acc[sub.classId].arms.push(sub.classArm.name);
            return acc;
        }, {})
    ) as any[];

    return (
        <TableRow className="hover:bg-slate-50/70 transition-colors">
            <TableCell className="px-6 py-3.5">
                <span className="text-sm font-bold text-slate-900">{group.name}</span>
                <span className="block text-[11px] text-slate-500">
                    {classGroups.length} class{classGroups.length === 1 ? "" : "es"}
                </span>
            </TableCell>

            <TableCell className="px-4 py-3.5">
                <div className="flex flex-wrap gap-1.5">
                    {classGroups.map((cg: any) => (
                        <span
                            key={cg.class?.id || cg.class?.name}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-50 border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700"
                        >
                            <span className="font-semibold text-slate-900">
                                {cg.class?.name || "Unknown"}
                            </span>
                            <span className="text-slate-400">•</span>
                            <span className="text-[11px] text-slate-500">
                                {cg.allArms ? "All Arms" : cg.arms.join(", ")}
                            </span>
                        </span>
                    ))}
                </div>
            </TableCell>

            <TableCell className="px-4 py-3.5">
                <button
                    type="button"
                    onClick={() =>
                        toggleSubjectGroupStatus(
                            group.name,
                            group.status === "ACTIVE" ? "DISABLED" : "ACTIVE"
                        )
                    }
                    className={cn(
                        "inline-flex items-center rounded-md border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
                        group.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                            : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200"
                    )}
                >
                    {group.status === "ACTIVE" ? "Active" : "Disabled"}
                </button>
            </TableCell>

            <TableCell className="px-6 py-3.5 text-right">
                <div className="inline-flex items-center gap-2">
                    <Button
                        onClick={() => handleOpenEdit(true)}
                        variant="outline"
                        size="sm"
                        className="h-8 px-3 rounded-lg border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        Edit Allocations
                    </Button>
                    <Button
                        onClick={() => setDeleteOpen(true)}
                        variant="outline"
                        size="sm"
                        className="h-8 px-3 rounded-lg border-rose-200 bg-white text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                        Delete
                    </Button>
                </div>
            </TableCell>

            <ConfirmDeleteDialog
                open={deleteOpen}
                onOpenChange={setDeleteOpen}
                onConfirm={() => deleteSubjectGroup(group.name)}
                title="Delete Subject Group"
                description={`Delete "${group.name}" across all assigned classes and arms?`}
            />

            <Dialog open={openEdit} onOpenChange={handleOpenEdit}>
                <DialogContent className="sm:max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 p-6 bg-white shadow-lg">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-bold text-slate-900">
                            Edit Subject &amp; Class Allocations
                        </DialogTitle>
                        <DialogDescription className="text-xs text-slate-500 pt-0.5">
                            Rename the subject or synchronize which classes and arms take it.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-5 py-2">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">
                                Subject Name
                            </Label>
                            <Input
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="h-10 rounded-lg border-slate-200"
                            />
                        </div>

                        <div className="space-y-2">
                            <Label className="text-xs font-semibold text-slate-700">
                                Target Classes &amp; Arms
                            </Label>
                            <div className="border border-slate-200 rounded-xl max-h-[260px] overflow-y-auto bg-slate-50 p-3 space-y-2">
                                {classes.map((cls: any) => {
                                    const isClassSelected = Boolean(selectedTargets[cls.id]);
                                    const targetState = selectedTargets[cls.id] || {
                                        allArms: false,
                                        specificArms: [],
                                    };

                                    return (
                                        <div
                                            key={cls.id}
                                            className="bg-white p-3 rounded-lg border border-slate-200"
                                        >
                                            <label className="flex items-center gap-2.5 font-semibold text-sm text-slate-800 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={isClassSelected}
                                                    onChange={(e) =>
                                                        handleClassToggle(cls.id, e.target.checked)
                                                    }
                                                    className="w-4 h-4 rounded accent-primary"
                                                />
                                                <span>{cls.name}</span>
                                            </label>

                                            {isClassSelected && cls.arms && cls.arms.length > 0 && (
                                                <div className="ml-6 mt-2.5 space-y-2 border-l-2 border-slate-200 pl-3.5">
                                                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                                        <input
                                                            type="checkbox"
                                                            checked={targetState.allArms}
                                                            onChange={(e) =>
                                                                handleAllArmsToggle(
                                                                    cls.id,
                                                                    e.target.checked
                                                                )
                                                            }
                                                            className="w-3.5 h-3.5 rounded accent-primary"
                                                        />
                                                        <span>Bind to All Arms</span>
                                                    </label>

                                                    <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1">
                                                        {cls.arms.map((arm: any) => (
                                                            <label
                                                                key={arm.id}
                                                                className="flex items-center gap-1.5 text-xs cursor-pointer"
                                                            >
                                                                <input
                                                                    type="checkbox"
                                                                    disabled={targetState.allArms}
                                                                    checked={targetState.specificArms.includes(
                                                                        arm.id
                                                                    )}
                                                                    onChange={(e) =>
                                                                        handleArmToggle(
                                                                            cls.id,
                                                                            arm.id,
                                                                            e.target.checked
                                                                        )
                                                                    }
                                                                    className="w-3.5 h-3.5 rounded accent-slate-800 disabled:opacity-40"
                                                                />
                                                                <span
                                                                    className={
                                                                        targetState.allArms
                                                                            ? "text-slate-400"
                                                                            : "text-slate-700"
                                                                    }
                                                                >
                                                                    {arm.name}
                                                                </span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button
                            variant="outline"
                            onClick={() => handleOpenEdit(false)}
                            className="h-9 px-4 rounded-lg border-slate-200 text-xs font-semibold"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleUpdate}
                            disabled={
                                loading ||
                                !editName.trim() ||
                                Object.keys(selectedTargets).length === 0
                            }
                            className="h-9 px-4 rounded-lg text-xs font-semibold text-white"
                            style={{ backgroundColor: themePrimary }}
                        >
                            {loading ? "Syncing..." : "Sync Allocations"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </TableRow>
    );
}
