"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
    Palette,
    Sparkles,
    Calendar,
    Layers,
    BookOpen,
    CheckCircle2,
    ChevronRight,
    ChevronLeft,
    Plus,
    Trash2,
    Loader2,
    ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { completeSchoolOnboarding } from "@/app/actions/onboarding";

interface SetupWizardProps {
    schoolName: string;
    campusName?: string | null;
    isMultiCampusChild?: boolean;
    initialPrimary?: string | null;
    initialSecondary?: string | null;
}

const PRESET_PRIMARY_COLORS = [
    { name: "Royal Navy", hex: "#1e3a8a" },
    { name: "Indigo Core", hex: "#3730a3" },
    { name: "Emerald Crest", hex: "#065f46" },
    { name: "Crimson Heritage", hex: "#991b1b" },
    { name: "Slate Executive", hex: "#0f172a" },
    { name: "Purple Monarch", hex: "#581c87" },
];

const PRESET_SECONDARY_COLORS = [
    { name: "Sky Blue", hex: "#0ea5e9" },
    { name: "Amber Gold", hex: "#f59e0b" },
    { name: "Emerald Mint", hex: "#10b981" },
    { name: "Rose Coral", hex: "#f43f5e" },
    { name: "Violet Glow", hex: "#8b5cf6" },
    { name: "Teal Breeze", hex: "#14b8a6" },
];

export function SetupWizard({
    schoolName,
    campusName,
    isMultiCampusChild = false,
    initialPrimary,
    initialSecondary,
}: SetupWizardProps) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();

    // If multi-campus child, skip Steps 1 & 2 (brand colors come from SchoolGroup)
    const initialStep = isMultiCampusChild ? 3 : 1;
    const [step, setStep] = useState<number>(initialStep);
    const [error, setError] = useState<string | null>(null);

    const [themePrimary, setThemePrimary] = useState(initialPrimary || "#1e3a8a");
    const [themeSecondary, setThemeSecondary] = useState(initialSecondary || "#0ea5e9");

    const [sessionName, setSessionName] = useState("2025/2026");
    const [sessionStart, setSessionStart] = useState(() => {
        const d = new Date();
        return d.toISOString().split("T")[0] || "2025-09-01";
    });
    const [sessionEnd, setSessionEnd] = useState(() => {
        const d = new Date(Date.now() + 270 * 24 * 60 * 60 * 1000);
        return d.toISOString().split("T")[0] || "2026-07-30";
    });
    const [termName, setTermName] = useState("First Term");
    const [hasMidTerm, setHasMidTerm] = useState(true);

    const [classes, setClasses] = useState<{ name: string; armsText: string }[]>([
        { name: "JSS 1", armsText: "A, B" },
        { name: "JSS 2", armsText: "A, B" },
        { name: "JSS 3", armsText: "A, B" },
        { name: "SS 1", armsText: "Science, Arts, Commercial" },
        { name: "SS 2", armsText: "Science, Arts, Commercial" },
        { name: "SS 3", armsText: "Science, Arts, Commercial" },
    ]);
    const [newClassName, setNewClassName] = useState("");
    const [newClassArms, setNewClassArms] = useState("A, B");

    const [subjects, setSubjects] = useState<{ name: string; code: string }[]>([
        { name: "Mathematics", code: "MTH" },
        { name: "English Language", code: "ENG" },
        { name: "Civic Education", code: "CIV" },
        { name: "Biology", code: "BIO" },
        { name: "Physics", code: "PHY" },
        { name: "Chemistry", code: "CHM" },
        { name: "Economics", code: "ECO" },
    ]);
    const [newSubjectName, setNewSubjectName] = useState("");
    const [newSubjectCode, setNewSubjectCode] = useState("");

    const addClass = () => {
        const trimmed = newClassName.trim();
        if (!trimmed) return;
        if (classes.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) return;
        setClasses([...classes, { name: trimmed, armsText: newClassArms.trim() }]);
        setNewClassName("");
        setNewClassArms("A, B");
    };

    const removeClass = (index: number) => {
        setClasses(classes.filter((_, i) => i !== index));
    };

    const addSubject = () => {
        const trimmed = newSubjectName.trim();
        if (!trimmed) return;
        if (subjects.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) return;
        const code = (newSubjectCode.trim() || trimmed.substring(0, 3)).toUpperCase();
        setSubjects([...subjects, { name: trimmed, code }]);
        setNewSubjectName("");
        setNewSubjectCode("");
    };

    const removeSubject = (index: number) => {
        setSubjects(subjects.filter((_, i) => i !== index));
    };

    const handleFinish = () => {
        setError(null);
        if (classes.length === 0) {
            setError("Please configure at least one class before completing setup.");
            setStep(4);
            return;
        }
        if (subjects.length === 0) {
            setError("Please add at least one subject for OMR examinations.");
            setStep(5);
            return;
        }

        startTransition(async () => {
            const res = await completeSchoolOnboarding({
                themePrimary,
                themeSecondary,
                sessionName,
                sessionStart,
                sessionEnd,
                termName,
                hasMidTerm,
                classes: classes.map((c) => ({
                    name: c.name,
                    arms: c.armsText
                        .split(",")
                        .map((a) => a.trim())
                        .filter(Boolean),
                })),
                subjects: subjects.map((s) => ({
                    name: s.name,
                    code: s.code,
                    applyToAllClasses: true,
                })),
            });

            if (!res.success) {
                setError(res.error || "Failed to complete onboarding");
                return;
            }

            router.refresh();
        });
    };

    const stepsList = [
        { id: 1, title: "Primary Brand", icon: Palette, hidden: isMultiCampusChild },
        { id: 2, title: "Accent Theme", icon: Sparkles, hidden: isMultiCampusChild },
        { id: 3, title: "Academic Calendar", icon: Calendar, hidden: false },
        { id: 4, title: "Classes & Arms", icon: Layers, hidden: false },
        { id: 5, title: "OMR Subjects", icon: BookOpen, hidden: false },
    ].filter((s) => !s.hidden);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4 overflow-y-auto">
            <div className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-300 my-8">
                {/* Header */}
                <div
                    className="p-6 sm:p-8 text-white relative overflow-hidden"
                    style={{
                        background: `linear-gradient(135deg, ${themePrimary} 0%, #0f172a 100%)`,
                    }}
                >
                    <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-white/15 text-white border border-white/20 mb-2">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                GenAlpha OMR Institutional Onboarding
                            </span>
                            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                                {campusName ? `${schoolName} — ${campusName}` : schoolName}
                            </h2>
                            <p className="text-xs sm:text-sm text-white/80 font-medium mt-1">
                                Complete your initial academic & OMR workspace configuration to unlock the portal.
                            </p>
                        </div>
                        <div className="flex items-center gap-1.5 self-start sm:self-center bg-black/25 px-3.5 py-2 rounded-2xl border border-white/10">
                            {stepsList.map((s, idx) => {
                                const active = step === s.id;
                                const done = step > s.id;
                                return (
                                    <div key={s.id} className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setStep(s.id)}
                                            className={`h-7 w-7 rounded-full text-xs font-black flex items-center justify-center transition-all ${
                                                active
                                                    ? "bg-white text-slate-900 scale-110 shadow"
                                                    : done
                                                    ? "bg-emerald-400 text-slate-950"
                                                    : "bg-white/15 text-white/70"
                                            }`}
                                            title={s.title}
                                        >
                                            {done ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Body */}
                <div className="p-6 sm:p-8 space-y-6 max-h-[68vh] overflow-y-auto">
                    {error && (
                        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-bold">
                            {error}
                        </div>
                    )}

                    {/* STEP 1: PRIMARY COLOR */}
                    {step === 1 && (
                        <div className="space-y-6">
                            <div>
                                <h3 className="text-lg font-black text-slate-900">
                                    Step 1: Choose Primary Institutional Brand Color
                                </h3>
                                <p className="text-xs text-slate-500 font-medium mt-1">
                                    Used for your dedicated portal sidebar, login header, and OMR examiner app branding.
                                </p>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                {PRESET_PRIMARY_COLORS.map((c) => (
                                    <button
                                        key={c.hex}
                                        type="button"
                                        onClick={() => setThemePrimary(c.hex)}
                                        className={`p-3.5 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                                            themePrimary.toLowerCase() === c.hex.toLowerCase()
                                                ? "border-slate-900 ring-2 ring-slate-900/20 bg-slate-50"
                                                : "border-slate-200 hover:border-slate-300"
                                        }`}
                                    >
                                        <span
                                            className="h-8 w-8 rounded-xl shrink-0 shadow-inner border border-black/10"
                                            style={{ backgroundColor: c.hex }}
                                        />
                                        <div className="min-w-0">
                                            <div className="text-xs font-bold text-slate-900 truncate">{c.name}</div>
                                            <div className="text-[10px] font-mono text-slate-500 uppercase">{c.hex}</div>
                                        </div>
                                    </button>
                                ))}
                            </div>

                            <div className="flex items-center gap-4 pt-2">
                                <Label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                    Custom Hex Color:
                                </Label>
                                <input
                                    type="color"
                                    value={themePrimary}
                                    onChange={(e) => setThemePrimary(e.target.value)}
                                    className="h-10 w-16 rounded-lg cursor-pointer border border-slate-200"
                                />
                                <Input
                                    value={themePrimary}
                                    onChange={(e) => setThemePrimary(e.target.value)}
                                    className="w-36 font-mono text-xs uppercase"
                                />
                            </div>
                        </div>
                    )}

                    {/* STEP 2: SECONDARY COLOR */}
                    {step === 2 && (
                        <div className="space-y-6">
                            <div>
                                <h3 className="text-lg font-black text-slate-900">
                                    Step 2: Choose Secondary Accent Color
                                </h3>
                                <p className="text-xs text-slate-500 font-medium mt-1">
                                    Used for highlights, active navigation pills, and call-to-action badges.
                                </p>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                {PRESET_SECONDARY_COLORS.map((c) => (
                                    <button
                                        key={c.hex}
                                        type="button"
                                        onClick={() => setThemeSecondary(c.hex)}
                                        className={`p-3.5 rounded-2xl border text-left transition-all flex items-center gap-3 ${
                                            themeSecondary.toLowerCase() === c.hex.toLowerCase()
                                                ? "border-slate-900 ring-2 ring-slate-900/20 bg-slate-50"
                                                : "border-slate-200 hover:border-slate-300"
                                        }`}
                                    >
                                        <span
                                            className="h-8 w-8 rounded-xl shrink-0 shadow-inner border border-black/10"
                                            style={{ backgroundColor: c.hex }}
                                        />
                                        <div className="min-w-0">
                                            <div className="text-xs font-bold text-slate-900 truncate">{c.name}</div>
                                            <div className="text-[10px] font-mono text-slate-500 uppercase">{c.hex}</div>
                                        </div>
                                    </button>
                                ))}
                            </div>

                            <div className="flex items-center gap-4 pt-2">
                                <Label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                    Custom Accent Hex:
                                </Label>
                                <input
                                    type="color"
                                    value={themeSecondary}
                                    onChange={(e) => setThemeSecondary(e.target.value)}
                                    className="h-10 w-16 rounded-lg cursor-pointer border border-slate-200"
                                />
                                <Input
                                    value={themeSecondary}
                                    onChange={(e) => setThemeSecondary(e.target.value)}
                                    className="w-36 font-mono text-xs uppercase"
                                />
                            </div>
                        </div>
                    )}

                    {/* STEP 3: ACADEMIC CALENDAR */}
                    {step === 3 && (
                        <div className="space-y-5">
                            <div>
                                <h3 className="text-lg font-black text-slate-900">
                                    {isMultiCampusChild ? "Step 1" : "Step 3"}: Active Academic Session & Term
                                </h3>
                                <p className="text-xs text-slate-500 font-medium mt-1">
                                    Set the current academic session and term under which OMR examinations will be organized.
                                </p>
                            </div>

                            <div className="grid sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-slate-700">Academic Session Name</Label>
                                    <Input
                                        value={sessionName}
                                        onChange={(e) => setSessionName(e.target.value)}
                                        placeholder="e.g. 2025/2026"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-slate-700">Active Term</Label>
                                    <select
                                        value={termName}
                                        onChange={(e) => setTermName(e.target.value)}
                                        className="w-full h-10 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800"
                                    >
                                        <option value="First Term">First Term</option>
                                        <option value="Second Term">Second Term</option>
                                        <option value="Third Term">Third Term</option>
                                    </select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-slate-700">Session Start Date</Label>
                                    <Input
                                        type="date"
                                        value={sessionStart}
                                        onChange={(e) => setSessionStart(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs font-bold text-slate-700">Session End Date</Label>
                                    <Input
                                        type="date"
                                        value={sessionEnd}
                                        onChange={(e) => setSessionEnd(e.target.value)}
                                    />
                                </div>
                            </div>

                            <label className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={hasMidTerm}
                                    onChange={(e) => setHasMidTerm(e.target.checked)}
                                    className="h-4 w-4 rounded border-slate-300 text-primary"
                                />
                                <div>
                                    <div className="text-xs font-bold text-slate-900">Enable Mid-Term OMR Assessments</div>
                                    <div className="text-[11px] text-slate-500">
                                        Allow examiners to schedule both Mid-Term CA and Termly Final OMR examinations.
                                    </div>
                                </div>
                            </label>
                        </div>
                    )}

                    {/* STEP 4: CLASSES & ARMS */}
                    {step === 4 && (
                        <div className="space-y-5">
                            <div>
                                <h3 className="text-lg font-black text-slate-900">
                                    {isMultiCampusChild ? "Step 2" : "Step 4"}: Classes & Class Arms
                                </h3>
                                <p className="text-xs text-slate-500 font-medium mt-1">
                                    Configure your class levels and comma-separated arms (e.g., A, B or Science, Arts).
                                </p>
                            </div>

                            <div className="grid sm:grid-cols-12 gap-2.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                                <div className="sm:col-span-5">
                                    <Input
                                        placeholder="Class Name (e.g. JSS 1, Grade 10)"
                                        value={newClassName}
                                        onChange={(e) => setNewClassName(e.target.value)}
                                        className="bg-white"
                                    />
                                </div>
                                <div className="sm:col-span-5">
                                    <Input
                                        placeholder="Arms comma-separated (e.g. A, B, C)"
                                        value={newClassArms}
                                        onChange={(e) => setNewClassArms(e.target.value)}
                                        className="bg-white"
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <Button type="button" onClick={addClass} className="w-full h-10 font-bold text-xs">
                                        <Plus className="h-4 w-4 mr-1" /> Add
                                    </Button>
                                </div>
                            </div>

                            <div className="grid sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                                {classes.map((cls, idx) => (
                                    <div
                                        key={`${cls.name}-${idx}`}
                                        className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-white"
                                    >
                                        <div className="min-w-0 pr-2">
                                            <div className="text-xs font-black text-slate-900">{cls.name}</div>
                                            <div className="text-[11px] text-slate-500 truncate">
                                                Arms: {cls.armsText || "Default"}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => removeClass(idx)}
                                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* STEP 5: SUBJECTS */}
                    {step === 5 && (
                        <div className="space-y-5">
                            <div>
                                <h3 className="text-lg font-black text-slate-900">
                                    {isMultiCampusChild ? "Step 3" : "Step 5"}: OMR Examination Subjects
                                </h3>
                                <p className="text-xs text-slate-500 font-medium mt-1">
                                    Add the core subjects tested via OMR bubble sheets across your classes. You can add more at any time.
                                </p>
                            </div>

                            <div className="grid sm:grid-cols-12 gap-2.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                                <div className="sm:col-span-7">
                                    <Input
                                        placeholder="Subject Name (e.g. Further Mathematics)"
                                        value={newSubjectName}
                                        onChange={(e) => setNewSubjectName(e.target.value)}
                                        className="bg-white"
                                    />
                                </div>
                                <div className="sm:col-span-3">
                                    <Input
                                        placeholder="Code (e.g. FMT)"
                                        value={newSubjectCode}
                                        onChange={(e) => setNewSubjectCode(e.target.value)}
                                        className="bg-white uppercase font-mono"
                                    />
                                </div>
                                <div className="sm:col-span-2">
                                    <Button type="button" onClick={addSubject} className="w-full h-10 font-bold text-xs">
                                        <Plus className="h-4 w-4 mr-1" /> Add
                                    </Button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
                                {subjects.map((subj, idx) => (
                                    <div
                                        key={`${subj.name}-${idx}`}
                                        className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-white"
                                    >
                                        <div className="min-w-0 pr-2">
                                            <div className="text-xs font-bold text-slate-900 truncate">{subj.name}</div>
                                            <div className="text-[10px] font-mono font-bold text-indigo-600 uppercase">
                                                {subj.code}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => removeSubject(idx)}
                                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors shrink-0"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Controls */}
                <div className="px-6 sm:px-8 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                    <div>
                        {step > initialStep && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setStep(step - 1)}
                                disabled={isPending}
                                className="rounded-xl font-bold text-xs"
                            >
                                <ChevronLeft className="h-4 w-4 mr-1" /> Previous
                            </Button>
                        )}
                    </div>

                    <div className="flex items-center gap-3">
                        {step < 5 ? (
                            <Button
                                type="button"
                                onClick={() => setStep(step + 1)}
                                className="rounded-xl font-bold text-xs px-6"
                                style={{ backgroundColor: themePrimary }}
                            >
                                Continue <ChevronRight className="h-4 w-4 ml-1" />
                            </Button>
                        ) : (
                            <Button
                                type="button"
                                onClick={handleFinish}
                                disabled={isPending}
                                className="rounded-xl font-black text-xs uppercase tracking-wider px-6 bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                                {isPending ? (
                                    <>
                                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                        Provisioning Workspace...
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle2 className="h-4 w-4 mr-1.5" />
                                        Complete Setup & Launch Portal
                                    </>
                                )}
                            </Button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

