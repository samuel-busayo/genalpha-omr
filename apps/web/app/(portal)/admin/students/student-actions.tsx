"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { deleteStudent } from "@/app/actions/admin";
import Link from "next/link";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogClose,
} from "@/components/ui/dialog";

export function StudentRowActions({
    studentProfileId,
    studentName,
}: {
    studentProfileId: string;
    studentName?: string;
}) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [open, setOpen] = useState(false);

    const handleDelete = async () => {
        setLoading(true);
        setError(null);
        const res = await deleteStudent(studentProfileId);
        if (res?.error) {
            setError(res.error);
            setLoading(false);
        } else {
            setOpen(false);
        }
    };

    return (
        <div className="flex items-center justify-end gap-2">
            {error && (
                <span className="text-xs sm:text-sm text-rose-700 font-bold mr-1">{error}</span>
            )}

            <Button
                variant="outline"
                size="sm"
                asChild
                className="h-9 px-3.5 text-xs sm:text-sm font-bold bg-white hover:bg-primary/5 text-primary border border-primary/25 hover:border-primary/50 rounded-xl"
            >
                <Link href={`/admin/students/profile/${studentProfileId}`}>
                    View Record
                </Link>
            </Button>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                    <Button
                        variant="outline"
                        size="sm"
                        disabled={loading}
                        className="h-9 px-3.5 text-xs sm:text-sm font-bold text-rose-700 bg-rose-50/70 hover:bg-rose-100 border border-rose-200 rounded-xl"
                    >
                        {loading ? "Removing..." : "Remove"}
                    </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md rounded-2xl border-2 border-primary/20 bg-white p-6 shadow-xl">
                    <DialogHeader>
                        <DialogTitle className="text-lg md:text-xl font-black tracking-tight text-slate-900">
                            Remove Student Record
                        </DialogTitle>
                        <DialogDescription className="text-sm font-medium text-slate-700 pt-1.5 leading-relaxed">
                            Are you sure you want to permanently remove{" "}
                            <span className="font-bold text-slate-900">
                                {studentName || "this candidate"}
                            </span>
                            ? Their OMR candidate profile and recorded exam scores will be deleted. This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="pt-4 flex flex-row justify-end gap-2.5">
                        <DialogClose asChild>
                            <Button
                                variant="outline"
                                className="h-10 px-4 rounded-xl text-sm font-bold bg-white hover:bg-primary/5 text-primary border border-primary/25 hover:border-primary/50"
                            >
                                Cancel
                            </Button>
                        </DialogClose>
                        <Button
                            onClick={handleDelete}
                            disabled={loading}
                            className="bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl h-10 px-5 text-sm shadow-sm"
                        >
                            {loading ? "Removing..." : "Remove Student"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
