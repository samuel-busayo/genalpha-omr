"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface FilterProps {
    classes: { id: string; name: string }[];
    arms: { id: string; name: string; classId: string }[];
    initialQ?: string;
    initialClassId?: string;
    initialStatus?: string;
    initialClassArmId?: string;
    initialSex?: string;
}

export function StudentDirectoryFilters({
    classes,
    arms,
    initialQ = "",
    initialClassId = "ALL",
    initialStatus = "ALL",
    initialClassArmId = "ALL",
    initialSex = "ALL",
}: FilterProps) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [isPending, startTransition] = useTransition();
    const [searchValue, setSearchValue] = useState(initialQ);

    useEffect(() => {
        setSearchValue(initialQ || "");
    }, [initialQ]);

    const filteredArms = arms.filter((a) => a.classId === initialClassId);

    const pushParams = (updates: Record<string, string | undefined>) => {
        const params = new URLSearchParams(searchParams.toString());

        Object.entries(updates).forEach(([key, value]) => {
            if (value && value !== "ALL" && value.trim() !== "") {
                params.set(key, value.trim());
            } else {
                params.delete(key);
            }
        });

        if ("classId" in updates) {
            params.delete("classArmId");
        }

        params.delete("page");
        const qs = params.toString();

        startTransition(() => {
            router.push(qs ? `${pathname}?${qs}` : pathname);
        });
    };

    // Debounce text search smoothly
    useEffect(() => {
        const currentUrlQ = searchParams.get("q") || "";
        if (searchValue.trim() === currentUrlQ.trim()) return;

        const timer = setTimeout(() => {
            pushParams({ q: searchValue });
        }, 350);

        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchValue]);

    const hasActiveFilters =
        Boolean(initialQ?.trim()) ||
        (initialClassId && initialClassId !== "ALL") ||
        (initialClassArmId && initialClassArmId !== "ALL") ||
        (initialSex && initialSex !== "ALL") ||
        (initialStatus && initialStatus !== "ALL");

    const clearAll = () => {
        setSearchValue("");
        startTransition(() => {
            router.push(pathname);
        });
    };

    return (
        <div className="bg-white rounded-2xl border border-primary/15 shadow-sm p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
                <div className="lg:col-span-4 space-y-1.5">
                    <label className="block text-sm font-bold text-slate-800">
                        Search Student
                    </label>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            pushParams({ q: searchValue });
                        }}
                        className="relative"
                    >
                        <Input
                            name="q"
                            value={searchValue}
                            onChange={(e) => setSearchValue(e.target.value)}
                            placeholder="Search by full name or candidate ID..."
                            className="h-11 bg-white border-slate-300 rounded-xl text-sm font-semibold text-slate-900 pr-16"
                        />
                        {searchValue && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchValue("");
                                    pushParams({ q: "" });
                                }}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-primary hover:bg-primary/10 px-2 py-1 rounded-lg transition-colors"
                            >
                                Clear
                            </button>
                        )}
                    </form>
                </div>

                <div className="lg:col-span-2 space-y-1.5">
                    <label className="block text-sm font-bold text-slate-800">
                        Class
                    </label>
                    <select
                        value={initialClassId || "ALL"}
                        onChange={(e) => pushParams({ classId: e.target.value })}
                        className="w-full h-11 bg-white border border-slate-300 rounded-xl px-3.5 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    >
                        <option value="ALL">All Classes</option>
                        {classes.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="lg:col-span-2 space-y-1.5">
                    <label className="block text-sm font-bold text-slate-800">
                        Arm
                    </label>
                    <select
                        value={initialClassArmId || "ALL"}
                        disabled={!initialClassId || initialClassId === "ALL" || filteredArms.length === 0}
                        onChange={(e) => pushParams({ classArmId: e.target.value })}
                        className="w-full h-11 bg-white border border-slate-300 rounded-xl px-3.5 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-slate-100/80 disabled:text-slate-600 disabled:cursor-not-allowed"
                    >
                        <option value="ALL">All Arms</option>
                        {filteredArms.map((a) => (
                            <option key={a.id} value={a.id}>
                                {a.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="lg:col-span-2 space-y-1.5">
                    <label className="block text-sm font-bold text-slate-800">
                        Sex
                    </label>
                    <select
                        value={initialSex || "ALL"}
                        onChange={(e) => pushParams({ sex: e.target.value })}
                        className="w-full h-11 bg-white border border-slate-300 rounded-xl px-3.5 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    >
                        <option value="ALL">All Sexes</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                    </select>
                </div>

                <div className="lg:col-span-2 space-y-1.5">
                    <label className="block text-sm font-bold text-slate-800">
                        Status
                    </label>
                    <select
                        value={initialStatus || "ALL"}
                        onChange={(e) => pushParams({ status: e.target.value })}
                        className="w-full h-11 bg-white border border-slate-300 rounded-xl px-3.5 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    >
                        <option value="ALL">All Statuses</option>
                        <option value="ACTIVE">Active</option>
                        <option value="INACTIVE">Inactive</option>
                        <option value="EXPELLED">Expelled</option>
                    </select>
                </div>
            </div>

            {(hasActiveFilters || isPending) && (
                <div className="flex items-center justify-between pt-3 border-t border-primary/10 text-sm">
                    <span className="text-slate-700 font-semibold">
                        {isPending ? "Updating student list..." : "Filtered view active"}
                    </span>
                    {hasActiveFilters && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={clearAll}
                            className="h-9 px-3.5 text-xs sm:text-sm font-bold bg-white hover:bg-primary/5 text-primary border border-primary/25 hover:border-primary/50 rounded-xl"
                        >
                            Reset all filters
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}
