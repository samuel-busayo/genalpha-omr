import React, { useMemo, useState } from "react";
import {
    AlertTriangle,
    BookOpen,
    CheckCircle2,
    Edit3,
    Loader2,
    Plus,
    Search,
    Trash2,
    X,
} from "lucide-react";
import { portalFetch } from "../../lib/portalApi";

export interface CurriculumSubjectItem {
    id: string;
    name: string;
    code?: string | null;
    category?: string | null;
    status: string;
    classId: string;
    className: string;
    classArmId?: string | null;
    classArmName?: string | null;
}

export interface AcademicClassItem {
    id: string;
    name: string;
    arms: Array<{ id: string; name: string }>;
}

interface TargetAllocationState {
    allArms: boolean;
    specificArms: string[];
}

interface CurriculumSubjectsPanelProps {
    subjects: CurriculumSubjectItem[];
    classes: AcademicClassItem[];
    token: string;
    campusId: string;
    onRefreshAcademics: () => Promise<void>;
    onBanner: (banner: { text: string; tone: "info" | "success" | "warn" | "error" }) => void;
}

function buildTargetAllocationList(
    targets: Record<string, TargetAllocationState>
): Array<{ classId: string; classArmId: string | null }> {
    const out: Array<{ classId: string; classArmId: string | null }> = [];
    for (const classId of Object.keys(targets)) {
        const target = targets[classId];
        if (!target) continue;
        if (target.allArms || target.specificArms.length === 0) {
            out.push({ classId, classArmId: null });
        } else {
            for (const armId of target.specificArms) {
                out.push({ classId, classArmId: armId });
            }
        }
    }
    return out;
}

export function CurriculumSubjectsPanel({
    subjects,
    classes,
    token,
    campusId,
    onRefreshAcademics,
    onBanner,
}: CurriculumSubjectsPanelProps) {
    const [searchTerm, setSearchTerm] = useState("");
    const [classFilter, setClassFilter] = useState("ALL");
    const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "DISABLED">("ALL");

    // Multi-Subject Creation Modal
    const [showAddModal, setShowAddModal] = useState(false);
    const [addTargets, setAddTargets] = useState<Record<string, TargetAllocationState>>({});
    const [subjectRows, setSubjectRows] = useState<Array<{ name: string; code: string }>>([
        { name: "", code: "" },
    ]);
    const [savingCreate, setSavingCreate] = useState(false);
    const [createError, setCreateError] = useState<string | null>(null);

    // Edit / Manage Subject Group Modal
    const [editGroup, setEditGroup] = useState<{
        oldName: string;
        newName: string;
        code: string;
        targets: Record<string, TargetAllocationState>;
    } | null>(null);
    const [savingEdit, setSavingEdit] = useState(false);
    const [editError, setEditError] = useState<string | null>(null);

    // Delete Confirmation
    const [deleteTargetName, setDeleteTargetName] = useState<string | null>(null);
    const [busyRowName, setBusyRowName] = useState<string | null>(null);

    const groupedSubjects = useMemo(() => {
        const map = new Map<
            string,
            {
                name: string;
                code: string | null;
                status: string;
                instances: CurriculumSubjectItem[];
            }
        >();
        for (const sub of subjects || []) {
            const key = String(sub.name || "").trim().toLowerCase();
            if (!key) continue;
            const existing = map.get(key);
            if (!existing) {
                map.set(key, {
                    name: sub.name,
                    code: sub.code || null,
                    status: sub.status || "ACTIVE",
                    instances: [sub],
                });
            } else {
                existing.instances.push(sub);
                if (!existing.code && sub.code) existing.code = sub.code;
                if (sub.status === "ACTIVE") existing.status = "ACTIVE";
            }
        }
        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [subjects]);

    const filteredGroups = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return groupedSubjects.filter((g) => {
            if (statusFilter !== "ALL" && g.status !== statusFilter) return false;
            if (
                q &&
                !g.name.toLowerCase().includes(q) &&
                !(g.code || "").toLowerCase().includes(q)
            ) {
                return false;
            }
            if (classFilter !== "ALL" && !g.instances.some((i) => i.classId === classFilter)) {
                return false;
            }
            return true;
        });
    }, [groupedSubjects, searchTerm, classFilter, statusFilter]);

    const toggleClassInMap = (
        setter: React.Dispatch<React.SetStateAction<Record<string, TargetAllocationState>>>,
        classId: string,
        checked: boolean
    ) => {
        setter((prev) => {
            const next = { ...prev };
            if (checked) next[classId] = { allArms: true, specificArms: [] };
            else delete next[classId];
            return next;
        });
    };

    const toggleAllArmsInMap = (
        setter: React.Dispatch<React.SetStateAction<Record<string, TargetAllocationState>>>,
        classId: string,
        allArms: boolean
    ) => {
        setter((prev) => ({
            ...prev,
            [classId]: { allArms, specificArms: [] },
        }));
    };

    const toggleArmInMap = (
        setter: React.Dispatch<React.SetStateAction<Record<string, TargetAllocationState>>>,
        classId: string,
        armId: string,
        checked: boolean
    ) => {
        setter((prev) => {
            const current = prev[classId] || { allArms: false, specificArms: [] };
            const specificArms = checked
                ? Array.from(new Set([...current.specificArms, armId]))
                : current.specificArms.filter((id) => id !== armId);
            return {
                ...prev,
                [classId]: { allArms: false, specificArms },
            };
        });
    };

    const handleSubjectCountInput = (raw: string) => {
        const count = parseInt(raw, 10);
        if (isNaN(count) || count < 1) return;
        const clamped = Math.min(40, count);
        setSubjectRows((prev) => {
            const next = [...prev];
            while (next.length < clamped) next.push({ name: "", code: "" });
            if (next.length > clamped) next.length = clamped;
            return next;
        });
    };

    const handleCreateMultipleSubjects = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreateError(null);
        const allocations = buildTargetAllocationList(addTargets);
        const validSubjects = subjectRows
            .map((r) => ({ name: r.name.trim(), code: r.code.trim() }))
            .filter((r) => r.name.length > 0);

        if (allocations.length === 0) {
            setCreateError("Select at least one target class & arm.");
            return;
        }
        if (validSubjects.length === 0) {
            setCreateError("Enter at least one subject name.");
            return;
        }

        const batchPayload: Array<{
            name: string;
            code?: string;
            classId: string;
            classArmId: string | null;
        }> = [];
        for (const sub of validSubjects) {
            for (const target of allocations) {
                batchPayload.push({
                    name: sub.name,
                    ...(sub.code ? { code: sub.code } : {}),
                    classId: target.classId,
                    classArmId: target.classArmId,
                });
            }
        }

        setSavingCreate(true);
        try {
            await portalFetch("/admin/academics", {
                method: "POST",
                token,
                campusId,
                body: {
                    action: "create_subjects",
                    subjects: batchPayload,
                },
            });
            setShowAddModal(false);
            setAddTargets({});
            setSubjectRows([{ name: "", code: "" }]);
            onBanner({
                text: `Added ${validSubjects.length} subject${
                    validSubjects.length === 1 ? "" : "s"
                } across ${Object.keys(addTargets).length} class(es).`,
                tone: "success",
            });
            await onRefreshAcademics();
        } catch (err: any) {
            setCreateError(err?.message || "Failed to add curriculum subjects.");
        } finally {
            setSavingCreate(false);
        }
    };

    const openEditSubjectModal = (group: {
        name: string;
        code: string | null;
        instances: CurriculumSubjectItem[];
    }) => {
        const targets: Record<string, TargetAllocationState> = {};
        for (const inst of group.instances) {
            if (!targets[inst.classId]) {
                targets[inst.classId] = { allArms: false, specificArms: [] };
            }
            const t = targets[inst.classId]!;
            if (!inst.classArmId) {
                t.allArms = true;
            } else if (!t.specificArms.includes(inst.classArmId)) {
                t.specificArms.push(inst.classArmId);
            }
        }
        setEditError(null);
        setEditGroup({
            oldName: group.name,
            newName: group.name,
            code: group.code || "",
            targets,
        });
    };

    const handleSaveEditGroup = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editGroup) return;
        const cleanName = editGroup.newName.trim();
        const allocations = buildTargetAllocationList(editGroup.targets);
        if (!cleanName) {
            setEditError("Subject name is required.");
            return;
        }
        if (allocations.length === 0) {
            setEditError("Keep at least one target class selected.");
            return;
        }

        setSavingEdit(true);
        setEditError(null);
        try {
            await portalFetch("/admin/academics", {
                method: "POST",
                token,
                campusId,
                body: {
                    action: "sync_subject_group",
                    oldName: editGroup.oldName,
                    newName: cleanName,
                    code: editGroup.code.trim() || null,
                    targets: allocations,
                },
            });
            setEditGroup(null);
            onBanner({ text: `Updated "${cleanName}" curriculum allocations.`, tone: "success" });
            await onRefreshAcademics();
        } catch (err: any) {
            setEditError(err?.message || "Could not update subject allocations.");
        } finally {
            setSavingEdit(false);
        }
    };

    const handleToggleGroupStatus = async (name: string, nextStatus: "ACTIVE" | "DISABLED") => {
        setBusyRowName(name);
        try {
            await portalFetch("/admin/academics", {
                method: "POST",
                token,
                campusId,
                body: { action: "toggle_subject_status", name, status: nextStatus },
            });
            onBanner({
                text: `"${name}" marked ${nextStatus === "ACTIVE" ? "Active" : "Disabled"}.`,
                tone: "success",
            });
            await onRefreshAcademics();
        } catch (err: any) {
            onBanner({ text: err?.message || "Failed to update subject status.", tone: "error" });
        } finally {
            setBusyRowName(null);
        }
    };

    const handleDeleteGroup = async () => {
        if (!deleteTargetName) return;
        setBusyRowName(deleteTargetName);
        try {
            await portalFetch("/admin/academics", {
                method: "POST",
                token,
                campusId,
                body: { action: "delete_subject_group", name: deleteTargetName },
            });
            setDeleteTargetName(null);
            onBanner({ text: `Deleted "${deleteTargetName}" from curriculum.`, tone: "success" });
            await onRefreshAcademics();
        } catch (err: any) {
            onBanner({ text: err?.message || "Failed to delete subject.", tone: "error" });
        } finally {
            setBusyRowName(null);
        }
    };

    const renderTargetsChecklist = (
        targets: Record<string, TargetAllocationState>,
        setter: React.Dispatch<React.SetStateAction<Record<string, TargetAllocationState>>>
    ) => (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                    Target Classes &amp; Arms
                </span>
                <button
                    type="button"
                    onClick={() => {
                        if (Object.keys(targets).length === classes.length) {
                            setter({});
                        } else {
                            const all: Record<string, TargetAllocationState> = {};
                            for (const c of classes) {
                                all[c.id] = { allArms: true, specificArms: [] };
                            }
                            setter(all);
                        }
                    }}
                    className="text-xs font-bold text-primary hover:underline"
                >
                    {Object.keys(targets).length === classes.length
                        ? "Deselect All"
                        : "Select All Classes"}
                </button>
            </div>
            <div className="border border-slate-200 rounded-xl max-h-56 overflow-y-auto bg-slate-50 p-3 space-y-2">
                {classes.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-3">
                        No active classes yet. Create classes first before adding subjects.
                    </p>
                ) : (
                    classes.map((cls) => {
                        const checked = Boolean(targets[cls.id]);
                        const state = targets[cls.id] || { allArms: false, specificArms: [] };
                        return (
                            <div
                                key={cls.id}
                                className="bg-white p-2.5 rounded-lg border border-slate-200"
                            >
                                <label className="flex items-center gap-2.5 font-bold text-xs text-slate-800 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) =>
                                            toggleClassInMap(setter, cls.id, e.target.checked)
                                        }
                                        className="w-4 h-4 rounded accent-primary"
                                    />
                                    <span>{cls.name}</span>
                                </label>
                                {checked && cls.arms && cls.arms.length > 0 && (
                                    <div className="ml-6 mt-2 space-y-1.5 border-l-2 border-slate-200 pl-3">
                                        <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={state.allArms}
                                                onChange={(e) =>
                                                    toggleAllArmsInMap(
                                                        setter,
                                                        cls.id,
                                                        e.target.checked
                                                    )
                                                }
                                                className="w-3.5 h-3.5 rounded accent-primary"
                                            />
                                            <span>Bind to All Arms</span>
                                        </label>
                                        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
                                            {cls.arms.map((arm) => (
                                                <label
                                                    key={arm.id}
                                                    className="flex items-center gap-1.5 text-[11px] cursor-pointer"
                                                >
                                                    <input
                                                        type="checkbox"
                                                        disabled={state.allArms}
                                                        checked={state.specificArms.includes(arm.id)}
                                                        onChange={(e) =>
                                                            toggleArmInMap(
                                                                setter,
                                                                cls.id,
                                                                arm.id,
                                                                e.target.checked
                                                            )
                                                        }
                                                        className="w-3.5 h-3.5 rounded accent-slate-800 disabled:opacity-40"
                                                    />
                                                    <span
                                                        className={
                                                            state.allArms
                                                                ? "text-slate-400"
                                                                : "text-slate-700"
                                                        }
                                                    >
                                                        Arm {arm.name}
                                                    </span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );

    return (
        <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
                {/* Web-matched Header Bar */}
                <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h3 className="text-base font-black text-slate-900">
                            Curriculum Subjects ({groupedSubjects.length})
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Add multiple subjects at once and manage class &amp; arm allocations cleanly.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setCreateError(null);
                            if (classes.length === 1 && Object.keys(addTargets).length === 0) {
                                setAddTargets({
                                    [classes[0]!.id]: { allArms: true, specificArms: [] },
                                });
                            }
                            setShowAddModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-black text-white shadow-xs self-start sm:self-center"
                    >
                        <Plus className="h-3.5 w-3.5" /> Add Multiple Subjects
                    </button>
                </div>

                {/* Filter Bar */}
                <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                        <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
                            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Search subjects by name or code..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full h-9 pl-8 pr-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold"
                            />
                        </div>
                        <select
                            value={classFilter}
                            onChange={(e) => setClassFilter(e.target.value)}
                            className="h-9 rounded-xl bg-white border border-slate-200 text-xs font-bold px-3 text-slate-700"
                        >
                            <option value="ALL">All Classes</option>
                            {classes.map((c) => (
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
                                className="text-xs font-bold text-rose-600 hover:underline px-2"
                            >
                                Reset
                            </button>
                        )}
                    </div>

                    <div className="inline-flex items-center rounded-xl bg-slate-200/70 p-0.5 self-start md:self-auto">
                        {(["ALL", "ACTIVE", "DISABLED"] as const).map((st) => (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                                    statusFilter === st
                                        ? "bg-white text-slate-900 shadow-xs"
                                        : "text-slate-600 hover:text-slate-900"
                                }`}
                            >
                                {st === "ALL" ? "All" : st === "ACTIVE" ? "Active" : "Disabled"}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Responsive Grouped Subjects Table */}
                {filteredGroups.length === 0 ? (
                    <div className="py-12 px-4 text-center space-y-2">
                        <div className="h-11 w-11 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                            <BookOpen className="h-5 w-5" />
                        </div>
                        <p className="text-sm font-bold text-slate-800">
                            {groupedSubjects.length === 0
                                ? "No Curriculum Subjects Configured"
                                : "No Subjects Match Filters"}
                        </p>
                        <p className="text-xs text-slate-500 max-w-sm mx-auto">
                            {groupedSubjects.length === 0
                                ? "Click Add Multiple Subjects above to configure subjects across one or more classes at once."
                                : "Try clearing your search or switching class/status filters."}
                        </p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {filteredGroups.map((group) => {
                            const classBuckets = new Map<
                                string,
                                { className: string; allArms: boolean; armNames: string[] }
                            >();
                            for (const inst of group.instances) {
                                const b = classBuckets.get(inst.classId) || {
                                    className: inst.className || "Class",
                                    allArms: false,
                                    armNames: [],
                                };
                                if (!inst.classArmId) b.allArms = true;
                                else if (inst.classArmName) b.armNames.push(inst.classArmName);
                                classBuckets.set(inst.classId, b);
                            }

                            return (
                                <div
                                    key={group.name}
                                    className="px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                                >
                                    <div className="space-y-1.5 min-w-0 flex-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-sm font-black text-slate-900">
                                                {group.name}
                                            </span>
                                            {group.code && (
                                                <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                                                    {group.code}
                                                </span>
                                            )}
                                            <span className="text-[11px] font-semibold text-slate-500">
                                                {classBuckets.size} class
                                                {classBuckets.size === 1 ? "" : "es"}
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {Array.from(classBuckets.entries()).map(([cid, info]) => (
                                                <span
                                                    key={cid}
                                                    className="inline-flex items-center gap-1 rounded-lg bg-slate-50 border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                                                >
                                                    <span className="font-bold text-slate-900">
                                                        {info.className}
                                                    </span>
                                                    <span className="text-slate-400">•</span>
                                                    <span className="text-slate-500">
                                                        {info.allArms
                                                            ? "All Arms"
                                                            : info.armNames.join(", ")}
                                                    </span>
                                                </span>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <button
                                            type="button"
                                            disabled={busyRowName === group.name}
                                            onClick={() =>
                                                handleToggleGroupStatus(
                                                    group.name,
                                                    group.status === "ACTIVE" ? "DISABLED" : "ACTIVE"
                                                )
                                            }
                                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                                                group.status === "ACTIVE"
                                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                                    : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                                            }`}
                                        >
                                            {group.status === "ACTIVE" ? "Active" : "Disabled"}
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => openEditSubjectModal(group)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
                                        >
                                            <Edit3 className="h-3.5 w-3.5 text-primary" /> Manage / Edit
                                        </button>

                                        <button
                                            type="button"
                                            disabled={busyRowName === group.name}
                                            onClick={() => setDeleteTargetName(group.name)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-600"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" /> Delete
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Modal: Add Multiple Subjects at Once */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
                    <form
                        onSubmit={handleCreateMultipleSubjects}
                        className="bg-white rounded-3xl max-w-xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
                    >
                        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-black text-slate-900">
                                    Add Multiple Subjects
                                </h3>
                                <p className="text-xs text-slate-500">
                                    Select classes &amp; arms once and batch-create multiple curriculum subjects.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowAddModal(false)}
                                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="p-6 overflow-y-auto space-y-4">
                            {createError && (
                                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                                    {createError}
                                </div>
                            )}

                            {renderTargetsChecklist(addTargets, setAddTargets)}

                            <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="text-xs font-bold text-slate-700">
                                        Subjects to Create ({subjectRows.length})
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[11px] font-semibold text-slate-500">
                                            Count:
                                        </span>
                                        <input
                                            type="number"
                                            min={1}
                                            max={40}
                                            value={subjectRows.length}
                                            onChange={(e) => handleSubjectCountInput(e.target.value)}
                                            className="w-16 h-8 rounded-lg border border-slate-200 px-2 text-xs font-bold text-center"
                                        />
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setSubjectRows((prev) => [
                                                    ...prev,
                                                    { name: "", code: "" },
                                                ])
                                            }
                                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700"
                                        >
                                            <Plus className="h-3 w-3" /> Add Row
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200 max-h-56 overflow-y-auto">
                                    {subjectRows.map((row, idx) => (
                                        <div key={idx} className="flex items-center gap-2">
                                            <span className="text-xs font-mono font-bold text-slate-400 w-5 text-right">
                                                {idx + 1}.
                                            </span>
                                            <input
                                                type="text"
                                                placeholder={`Subject ${idx + 1} (e.g. Mathematics)`}
                                                value={row.name}
                                                onChange={(e) =>
                                                    setSubjectRows((prev) =>
                                                        prev.map((r, i) =>
                                                            i === idx
                                                                ? { ...r, name: e.target.value }
                                                                : r
                                                        )
                                                    )
                                                }
                                                className="flex-1 h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold"
                                            />
                                            <input
                                                type="text"
                                                placeholder="Code (opt.)"
                                                value={row.code}
                                                onChange={(e) =>
                                                    setSubjectRows((prev) =>
                                                        prev.map((r, i) =>
                                                            i === idx
                                                                ? { ...r, code: e.target.value }
                                                                : r
                                                        )
                                                    )
                                                }
                                                className="w-24 h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-mono font-semibold uppercase"
                                            />
                                            {subjectRows.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setSubjectRows((prev) =>
                                                            prev.filter((_, i) => i !== idx)
                                                        )
                                                    }
                                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                                                    aria-label="Remove row"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setShowAddModal(false)}
                                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingCreate}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2 text-xs font-black text-white disabled:opacity-60"
                            >
                                {savingCreate ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                )}
                                Save {subjectRows.filter((r) => r.name.trim()).length || ""} Subject
                                {subjectRows.filter((r) => r.name.trim()).length === 1 ? "" : "s"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Modal: Manage / Edit Subject & Allocations */}
            {editGroup && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
                    <form
                        onSubmit={handleSaveEditGroup}
                        className="bg-white rounded-3xl max-w-xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
                    >
                        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-black text-slate-900">
                                    Manage Subject &amp; Class Allocations
                                </h3>
                                <p className="text-xs text-slate-500">
                                    Rename, update subject code, or synchronize which classes &amp; arms take this subject.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditGroup(null)}
                                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="p-6 overflow-y-auto space-y-4">
                            {editError && (
                                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                                    {editError}
                                </div>
                            )}
                            <div className="grid sm:grid-cols-3 gap-3">
                                <div className="sm:col-span-2">
                                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                        Subject Name
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={editGroup.newName}
                                        onChange={(e) =>
                                            setEditGroup((prev) =>
                                                prev ? { ...prev, newName: e.target.value } : prev
                                            )
                                        }
                                        className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-semibold"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                                        Subject Code
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="Optional"
                                        value={editGroup.code}
                                        onChange={(e) =>
                                            setEditGroup((prev) =>
                                                prev ? { ...prev, code: e.target.value } : prev
                                            )
                                        }
                                        className="w-full h-10 rounded-xl border border-slate-200 px-3 text-xs font-mono font-semibold uppercase"
                                    />
                                </div>
                            </div>

                            {renderTargetsChecklist(editGroup.targets, (updater) => {
                                setEditGroup((prev) => {
                                    if (!prev) return prev;
                                    const nextTargets =
                                        typeof updater === "function"
                                            ? updater(prev.targets)
                                            : updater;
                                    return { ...prev, targets: nextTargets };
                                });
                            })}
                        </div>

                        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setEditGroup(null)}
                                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingEdit}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2 text-xs font-black text-white disabled:opacity-60"
                            >
                                {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                Update &amp; Sync Allocations
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Confirm Delete Modal */}
            {deleteTargetName && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-slate-200">
                        <div className="flex items-start gap-3">
                            <div className="h-9 w-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                                <AlertTriangle className="h-5 w-5" />
                            </div>
                            <div>
                                <h4 className="text-sm font-black text-slate-900">
                                    Delete &ldquo;{deleteTargetName}&rdquo;?
                                </h4>
                                <p className="text-xs text-slate-500 mt-1">
                                    Removes all class allocations for this subject (blocked if existing OMR exams depend on it).
                                </p>
                            </div>
                        </div>
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setDeleteTargetName(null)}
                                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={busyRowName === deleteTargetName}
                                onClick={handleDeleteGroup}
                                className="rounded-xl bg-rose-600 text-white px-4 py-2 text-xs font-black disabled:opacity-60"
                            >
                                Confirm Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

