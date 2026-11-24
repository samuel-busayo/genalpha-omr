"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
    PackageCheck,
    Download,
    CheckCircle2,
    Loader2,
    Settings2,
    Smartphone,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getOmrPackages } from "@/app/actions/omr";

export default function AdminOmrPackagesPage() {
    const [packages, setPackages] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        (async () => {
            setLoading(true);
            const res = await getOmrPackages();
            if (res.success) {
                setPackages(res.packages || []);
            }
            setLoading(false);
        })();
    }, []);

    const downloadBackup = (pkg: any) => {
        const payload = {
            packageId: pkg.id,
            version: pkg.version,
            packageHash: pkg.packageHash,
            signature: pkg.signature,
            manifest: pkg.manifestJson,
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${pkg.exam?.examCode || "exam"}-pack-v${pkg.version}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-6 pb-12">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-teal-50 text-teal-700 border border-teal-200">
                        <Smartphone className="h-3 w-3" /> Mobile App Offline Marking
                    </div>
                    <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                        Offline Exam Packs
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        Published exams are saved here so examiners can download them to their phone and mark answer sheets even without internet.
                    </p>
                </div>
                <Button variant="outline" className="rounded-xl font-bold text-xs h-10" asChild>
                    <Link href="/admin/exams">Go to OMR Exams</Link>
                </Button>
            </div>

            <Card className="rounded-3xl border-slate-200 bg-white overflow-hidden shadow-xs">
                <CardHeader className="border-b border-slate-100 bg-slate-50/50 px-6 py-4">
                    <CardTitle className="text-base font-black text-slate-900">
                        Published Exam Packs
                    </CardTitle>
                    <CardDescription className="text-xs">
                        Whenever you publish or update an exam, a new version is prepared automatically for the mobile app.
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    {loading ? (
                        <div className="p-12 flex items-center justify-center text-slate-500 text-sm font-semibold">
                            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading offline exam packs...
                        </div>
                    ) : packages.length === 0 ? (
                        <div className="p-12 text-center space-y-3">
                            <div className="h-12 w-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
                                <PackageCheck className="h-6 w-6" />
                            </div>
                            <h3 className="text-sm font-bold text-slate-900">No Offline Exam Packs Yet</h3>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto">
                                Open an exam and click &ldquo;Publish Exam for Marking&rdquo; so examiners can download it on the mobile app.
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100">
                            {packages.map((pkg) => (
                                <div
                                    key={pkg.id}
                                    className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                                >
                                    <div className="space-y-1.5 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="px-2.5 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200 text-xs font-black">
                                                Pack v{pkg.version}
                                            </span>
                                            <span className="font-black text-sm text-slate-900">
                                                {pkg.exam?.title || "OMR Exam"}
                                            </span>
                                            <span className="text-xs font-mono text-slate-500">
                                                ({pkg.exam?.examCode})
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                                <CheckCircle2 className="h-3 w-3" /> Ready on Mobile App
                                            </span>
                                        </div>
                                        <div className="text-xs text-slate-500">
                                            {pkg.exam?.subject?.name} • {pkg.exam?.class?.name}{" "}
                                            {pkg.exam?.classArm?.name ? `(${pkg.exam.classArm.name})` : ""} •{" "}
                                            {pkg.exam?.totalQuestions} Questions
                                            {pkg.createdAt && (
                                                <span>
                                                    {" "}
                                                    • Updated {new Date(pkg.createdAt).toLocaleDateString()}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                        {pkg.exam?.id && (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="rounded-xl text-xs font-bold h-9"
                                                asChild
                                            >
                                                <Link href={`/admin/exams/${pkg.exam.id}`}>
                                                    <Settings2 className="h-3.5 w-3.5 mr-1" /> Open Exam
                                                </Link>
                                            </Button>
                                        )}
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => downloadBackup(pkg)}
                                            className="rounded-xl text-xs font-bold h-9 border-teal-200 text-teal-800 hover:bg-teal-50"
                                        >
                                            <Download className="h-3.5 w-3.5 mr-1.5" /> Download Backup
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
