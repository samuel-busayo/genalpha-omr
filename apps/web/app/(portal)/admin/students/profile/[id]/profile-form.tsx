"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateStudent } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type ClassOption = { id: string; name: string };
type ArmOption = { id: string; name: string; classId: string };

interface StudentFormProps {
    student: any;
    classes: ClassOption[];
    allArms: ArmOption[];
    themePrimary?: string;
}

export function StudentProfileForm({
    student,
    classes,
    allArms,
    themePrimary = "#1d4ed8",
}: StudentFormProps) {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(
        null
    );

    const [selectedClassId, setSelectedClassId] = useState(student.classId);
    const [selectedArmId, setSelectedArmId] = useState(student.classArmId || "NONE");

    const filteredArms = allArms.filter((arm) => arm.classId === selectedClassId);

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setLoading(true);
        setError(null);
        setMessage(null);

        const formData = new FormData(e.currentTarget);

        try {
            const res = await updateStudent(student.id, formData);
            if (res?.error) {
                setError(res.error);
            } else if (res?.success) {
                setMessage({ type: "success", text: "Candidate profile record saved." });
                toast.success("Candidate profile updated.");
                router.refresh();
            }
        } catch {
            setError("An unexpected error occurred while saving the candidate record.");
        } finally {
            setLoading(false);
        }
    }

    const copyText = (value: string, label: string) => {
        navigator.clipboard.writeText(value);
        toast.success(`${label} copied to clipboard.`);
    };

    const nameParts = String(student.fullName || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    const initials =
        nameParts.length >= 2
            ? `${nameParts[0]?.[0] || ""}${nameParts[nameParts.length - 1]?.[0] || ""}`.toUpperCase()
            : (nameParts[0]?.slice(0, 2) || "C").toUpperCase();

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Sidebar: Candidate Identity Summary */}
            <div className="lg:col-span-4 space-y-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                    <div className="flex items-center gap-4">
                        <div className="h-16 w-16 rounded-xl border border-primary/20 bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <span className="text-xl font-black">{initials}</span>
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                OMR Candidate
                            </p>
                            <p className="text-sm font-black text-slate-900 truncate">
                                {student.fullName}
                            </p>
                            <p className="text-xs font-medium text-slate-500">
                                Exam-taking profile (no portal login)
                            </p>
                        </div>
                    </div>

                    <div className="border-t border-slate-100 pt-4 space-y-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Candidate ID</span>
                            <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-slate-900">
                                    {student.admissionNumber}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => copyText(student.admissionNumber, "Candidate ID")}
                                    className="text-[11px] font-semibold text-primary hover:underline"
                                >
                                    Copy
                                </button>
                            </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Sex</span>
                            <span className="font-semibold text-slate-800">{student.sex || "—"}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Enrollment Date</span>
                            <span className="font-semibold text-slate-800">
                                {student.enrollmentDate
                                    ? new Date(student.enrollmentDate).toLocaleDateString()
                                    : "—"}
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500">Date Added</span>
                            <span className="font-medium text-slate-700">
                                {student.createdAt
                                    ? new Date(student.createdAt).toLocaleDateString()
                                    : "—"}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Right Main Column: Editable Candidate Record Form */}
            <div className="lg:col-span-8">
                <form onSubmit={handleSubmit} className="space-y-6">
                    {message && (
                        <div
                            className={cn(
                                "rounded-xl border px-4 py-3 text-sm font-medium",
                                message.type === "success"
                                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                    : "bg-rose-50 border-rose-200 text-rose-800"
                            )}
                        >
                            {message.text}
                        </div>
                    )}

                    {error && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
                            {error}
                        </div>
                    )}

                    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
                        {/* Section 1: Candidate Biodata */}
                        <div className="p-6 space-y-5">
                            <div>
                                <h2 className="text-sm font-bold text-slate-900">
                                    Candidate Biodata
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Required OMR examination biodata: full name, sex, enrollment date, and status.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="sm:col-span-2 space-y-1.5">
                                    <Label className="text-xs font-semibold text-slate-700">
                                        Full Name <span className="text-rose-500">*</span>
                                    </Label>
                                    <Input
                                        name="fullName"
                                        defaultValue={student.fullName}
                                        required
                                        className="h-10 bg-white border-slate-200 rounded-lg text-sm"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-slate-700">
                                        Sex <span className="text-rose-500">*</span>
                                    </Label>
                                    <select
                                        name="sex"
                                        defaultValue={student.sex}
                                        className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                    >
                                        <option value="Male">Male</option>
                                        <option value="Female">Female</option>
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-slate-700">
                                        Enrollment Status <span className="text-rose-500">*</span>
                                    </Label>
                                    <select
                                        name="status"
                                        defaultValue={student.status}
                                        className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                    >
                                        <option value="ACTIVE">Active</option>
                                        <option value="INACTIVE">Inactive</option>
                                        <option value="EXPELLED">Expelled</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        {/* Section 2: Class & Exam Placement */}
                        <div className="p-6 space-y-5">
                            <div>
                                <h2 className="text-sm font-bold text-slate-900">
                                    Class &amp; Exam Placement
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Assigned class level, class arm, enrollment date, and Candidate ID.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-xs font-semibold text-slate-700">
                                            Candidate / Exam ID
                                        </Label>
                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                            Read-only
                                        </span>
                                    </div>
                                    <Input
                                        value={student.admissionNumber}
                                        disabled
                                        className="h-10 bg-slate-50 border-slate-200 rounded-lg text-slate-500 font-mono text-sm"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-slate-700">
                                        Enrollment Date
                                    </Label>
                                    <Input
                                        name="enrollmentDate"
                                        type="date"
                                        defaultValue={
                                            student.enrollmentDate
                                                ? new Date(student.enrollmentDate)
                                                      .toISOString()
                                                      .split("T")[0]
                                                : ""
                                        }
                                        className="h-10 bg-white border-slate-200 rounded-lg text-sm"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-slate-700">
                                        Class Level <span className="text-rose-500">*</span>
                                    </Label>
                                    <select
                                        name="classId"
                                        value={selectedClassId}
                                        onChange={(e) => {
                                            setSelectedClassId(e.target.value);
                                            setSelectedArmId("NONE");
                                        }}
                                        className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                    >
                                        {classes.map((cls) => (
                                            <option key={cls.id} value={cls.id}>
                                                {cls.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-slate-700">
                                        Class Arm
                                    </Label>
                                    <select
                                        name="classArmId"
                                        value={selectedArmId}
                                        onChange={(e) => setSelectedArmId(e.target.value)}
                                        className="w-full h-10 px-3 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                    >
                                        <option value="NONE">General / None</option>
                                        {filteredArms.map((arm) => (
                                            <option key={arm.id} value={arm.id}>
                                                {arm.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>

                        {/* Form Footer */}
                        <div className="px-6 py-4 bg-slate-50/70 flex items-center justify-end gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => router.push("/admin/students")}
                                className="h-10 px-4 rounded-lg text-xs font-semibold border-slate-200 bg-white text-slate-700"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={loading}
                                className="h-10 px-6 rounded-lg text-xs font-semibold text-white shadow-xs"
                                style={{ backgroundColor: themePrimary }}
                            >
                                {loading ? "Saving..." : "Save Record"}
                            </Button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
