"use client";

import { useState, useTransition } from "react";
import { bulkRemoveStudents } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface BulkRemoveButtonProps {
    classes: { id: string; name: string }[];
    arms: { id: string; name: string; classId: string }[];
}

export function BulkRemoveButton({ classes, arms }: BulkRemoveButtonProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [selectedClassId, setSelectedClassId] = useState("");
    const [selectedArmId, setSelectedArmId] = useState("");
    const [confirmed, setConfirmed] = useState(false);
    const [result, setResult] = useState<{ success: boolean; count?: number; error?: string } | null>(null);
    const [isPending, startTransition] = useTransition();

    const filteredArms = arms.filter((a) => a.classId === selectedClassId);
    const selectedClassName = classes.find((c) => c.id === selectedClassId)?.name ?? "";
    const selectedArmName = arms.find((a) => a.id === selectedArmId)?.name ?? "";

    const handleReset = () => {
        setSelectedClassId("");
        setSelectedArmId("");
        setConfirmed(false);
        setResult(null);
    };

    const handleClose = (open: boolean) => {
        if (!open) handleReset();
        setIsOpen(open);
    };

    const handleRemove = () => {
        if (!selectedClassId) return;
        startTransition(async () => {
            const res = await bulkRemoveStudents(selectedClassId, selectedArmId || null);
            setResult(res as any);
            setConfirmed(false);
        });
    };

    const targetLabel = selectedArmName
        ? `${selectedClassName} - ${selectedArmName}`
        : selectedClassName;

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogTrigger asChild>
                <Button
                    variant="outline"
                    className="h-10 sm:h-11 px-4 rounded-xl border border-rose-300 bg-rose-50/70 text-rose-700 hover:bg-rose-100 hover:border-rose-400 text-sm font-bold"
                >
                    Bulk Remove
                </Button>
            </DialogTrigger>

            <DialogContent className="sm:max-w-[480px] rounded-2xl p-6 border-2 border-primary/20 shadow-xl bg-white">
                <DialogHeader>
                    <DialogTitle className="text-lg md:text-xl font-black tracking-tight text-slate-900">
                        Bulk Remove Students
                    </DialogTitle>
                    <DialogDescription className="text-slate-700 text-sm font-medium pt-1">
                        Permanently remove all candidate profiles and recorded exam data in a selected class or arm.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 mt-4">
                    {result ? (
                        <div className="space-y-4">
                            <div
                                className={cn(
                                    "p-5 rounded-xl border text-center",
                                    result.success
                                        ? "bg-emerald-50 border-emerald-200"
                                        : "bg-rose-50 border-rose-200"
                                )}
                            >
                                {result.success ? (
                                    <>
                                        <h4 className="text-base font-black text-slate-900">
                                            {result.count === 0 ? "No Students Found" : "Removal Complete"}
                                        </h4>
                                        {(result.count ?? 0) > 0 ? (
                                            <p className="text-slate-700 text-sm font-medium mt-1">
                                                <span className="font-black text-rose-700">{result.count}</span>{" "}
                                                student{result.count !== 1 ? "s" : ""} removed permanently.
                                            </p>
                                        ) : (
                                            <p className="text-slate-700 text-sm font-medium mt-1">
                                                No students matched the selected class filter.
                                            </p>
                                        )}
                                    </>
                                ) : (
                                    <>
                                        <h4 className="text-base font-black text-slate-900">Removal Failed</h4>
                                        <p className="text-rose-800 text-sm mt-1 font-semibold">{result.error}</p>
                                    </>
                                )}
                            </div>
                            <Button
                                onClick={() => {
                                    setIsOpen(false);
                                    handleReset();
                                }}
                                className="w-full bg-primary hover:bg-primary/90 text-white font-bold h-11 rounded-xl text-sm shadow-sm"
                            >
                                Close
                            </Button>
                        </div>
                    ) : !confirmed ? (
                        <div className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-sm font-bold text-slate-800 block">
                                    Select Class <span className="text-rose-600">*</span>
                                </label>
                                <select
                                    value={selectedClassId}
                                    onChange={(e) => {
                                        setSelectedClassId(e.target.value);
                                        setSelectedArmId("");
                                    }}
                                    className="w-full h-11 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 px-3.5 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                >
                                    <option value="">Choose a class...</option>
                                    {classes.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {filteredArms.length > 0 && (
                                <div className="space-y-1.5">
                                    <label className="text-sm font-bold text-slate-800 block">
                                        Class Arm <span className="text-slate-600 font-semibold">(optional)</span>
                                    </label>
                                    <select
                                        value={selectedArmId}
                                        onChange={(e) => setSelectedArmId(e.target.value)}
                                        className="w-full h-11 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 px-3.5 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                    >
                                        <option value="">All Arms in {selectedClassName}</option>
                                        {filteredArms.map((a) => (
                                            <option key={a.id} value={a.id}>
                                                {a.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
                                <p className="text-xs sm:text-sm font-medium text-amber-900 leading-relaxed">
                                    <strong className="font-bold">Warning:</strong> This permanently deletes all candidate profiles in the selected class or arm. This action cannot be undone.
                                </p>
                            </div>

                            <Button
                                onClick={() => setConfirmed(true)}
                                disabled={!selectedClassId}
                                className="w-full h-11 bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm rounded-xl shadow-sm disabled:opacity-50"
                            >
                                Continue to Confirm
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-center space-y-1.5">
                                <p className="text-sm font-semibold text-slate-800">
                                    Confirm permanent removal of all students in:
                                </p>
                                <p className="text-lg font-black text-rose-700">{targetLabel}</p>
                                <p className="text-xs sm:text-sm font-medium text-slate-700">
                                    All associated candidate profiles and academic records will be deleted.
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <Button
                                    variant="outline"
                                    className="rounded-xl h-11 font-bold text-sm bg-white hover:bg-primary/5 text-primary border border-primary/25 hover:border-primary/50"
                                    onClick={() => setConfirmed(false)}
                                    disabled={isPending}
                                >
                                    Go Back
                                </Button>
                                <Button
                                    onClick={handleRemove}
                                    disabled={isPending}
                                    className="rounded-xl h-11 bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-sm"
                                >
                                    {isPending ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin mr-2" /> Removing...
                                        </>
                                    ) : (
                                        "Confirm Remove All"
                                    )}
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
