"use client";

import { useState } from "react";
import { bulkEnrollStudents } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
import * as XLSX from "xlsx";

function normalizeRow(row: Record<string, any>): Record<string, any> {
    const normalized: Record<string, any> = {};

    for (const [key, val] of Object.entries(row)) {
        if (!key) continue;
        const cleanKey = key.trim().toLowerCase().replace(/[\s_\-]+/g, "");

        let value = val;
        if (typeof value === "string") {
            value = value.trim();
        } else if (value instanceof Date) {
            const y = value.getFullYear();
            const m = String(value.getMonth() + 1).padStart(2, "0");
            const d = String(value.getDate()).padStart(2, "0");
            value = `${y}-${m}-${d}`;
        }

        switch (cleanKey) {
            case "fullname":
            case "name":
            case "candidatename":
            case "studentname":
                normalized.fullName = value;
                break;
            case "firstname":
            case "fname":
                normalized.firstName = value;
                break;
            case "lastname":
            case "lname":
            case "surname":
                normalized.lastName = value;
                break;
            case "middlename":
            case "mname":
            case "othername":
            case "othernames":
                normalized.middleName = value;
                break;
            case "gender":
            case "sex": {
                let g = String(value || "").trim();
                if (g.toLowerCase() === "m" || g.toLowerCase() === "male") g = "Male";
                else if (g.toLowerCase() === "f" || g.toLowerCase() === "female") g = "Female";
                normalized.sex = g;
                break;
            }
            case "class":
            case "classname":
            case "grade":
            case "classlevel":
                normalized.class = String(value || "").trim();
                break;
            case "classarm":
            case "arm":
            case "section":
                normalized.classArm = String(value || "").trim();
                break;
            case "enrollmentdate":
            case "admissiondate":
            case "enrolldate":
                normalized.enrollmentDate = value;
                break;
            default:
                normalized[key.trim()] = value;
                break;
        }
    }

    if (!normalized.fullName && (normalized.firstName || normalized.lastName)) {
        normalized.fullName = [normalized.firstName, normalized.middleName, normalized.lastName]
            .filter(Boolean)
            .join(" ")
            .trim();
    }

    return normalized;
}

export function BulkUploadButton() {
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [result, setResult] = useState<{
        success: boolean;
        countSucceeded: number;
        countFailed: number;
        errors: { row: number; name: string; error: string }[];
    } | null>(null);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) {
            setFile(e.target.files[0]);
            setResult(null);
        }
    };

    const downloadSampleXlsx = () => {
        const sampleData = [
            {
                "Full Name": "Chinedu Emeka Okafor",
                "Class": "J.S.S. 1",
                "Class Arm": "Green",
                "Sex": "Male",
                "Enrollment Date": "2026-04-08",
            },
            {
                "Full Name": "Aisha Zainab Bello",
                "Class": "J.S.S. 1",
                "Class Arm": "Gold",
                "Sex": "Female",
                "Enrollment Date": "2026-04-08",
            },
        ];

        const worksheet = XLSX.utils.json_to_sheet(sampleData);
        worksheet["!cols"] = [
            { wch: 28 },
            { wch: 14 },
            { wch: 14 },
            { wch: 12 },
            { wch: 18 },
        ];

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Candidate Roster");
        XLSX.writeFile(workbook, "candidate_enrollment_template.xlsx");
    };

    const downloadSampleCsv = () => {
        const headers = "fullName,class,classArm,sex,enrollmentDate";
        const sampleRow = "Chinedu Emeka Okafor,J.S.S. 1,Green,Male,2026-04-08";
        const csvContent = "data:text/csv;charset=utf-8," + headers + "\n" + sampleRow;
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "candidate_enrollment_sample.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const processUpload = async () => {
        if (!file) return;
        setLoading(true);
        setResult(null);

        try {
            const buffer = await file.arrayBuffer();
            const workbook = XLSX.read(buffer, { type: "array", cellDates: true });

            const firstSheetName = workbook.SheetNames[0];
            if (!firstSheetName || !workbook.Sheets[firstSheetName]) {
                setResult({
                    success: false,
                    countSucceeded: 0,
                    countFailed: 1,
                    errors: [{ row: 0, name: "File", error: "Spreadsheet contains no sheets or readable data." }],
                });
                return;
            }

            const worksheet = workbook.Sheets[firstSheetName];
            const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, {
                defval: "",
                raw: true,
            });

            if (rawRows.length === 0) {
                setResult({
                    success: false,
                    countSucceeded: 0,
                    countFailed: 1,
                    errors: [{ row: 0, name: "File", error: "Spreadsheet file is empty or missing data rows." }],
                });
                return;
            }

            const students = rawRows
                .map((row) => normalizeRow(row))
                .filter((s) => s.fullName || s.class);

            if (students.length === 0) {
                setResult({
                    success: false,
                    countSucceeded: 0,
                    countFailed: 1,
                    errors: [{ row: 0, name: "File", error: "No recognizable student records found in file." }],
                });
                return;
            }

            const res = await bulkEnrollStudents(students);
            if (res) {
                setResult(res as any);
            } else {
                throw new Error("Empty response from server");
            }
        } catch (err: any) {
            setResult({
                success: false,
                countSucceeded: 0,
                countFailed: 1,
                errors: [{ row: 0, name: "System", error: err.message || "Failed to process file" }],
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button
                    variant="outline"
                    className="bg-white hover:bg-primary/5 text-primary border border-primary/25 hover:border-primary/50 font-bold text-sm px-4 h-10 sm:h-11 rounded-xl"
                >
                    Bulk Enroll
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[540px] max-h-[85vh] overflow-y-auto rounded-2xl p-6 bg-white border-2 border-primary/20 shadow-xl">
                <DialogHeader>
                    <DialogTitle className="text-lg md:text-xl font-black tracking-tight text-slate-900">
                        Bulk Student Enrollment
                    </DialogTitle>
                    <DialogDescription className="text-slate-700 text-sm font-medium pt-1">
                        Upload an Excel (.xlsx, .xls) or CSV (.csv) spreadsheet to enroll multiple students simultaneously.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-5 mt-4">
                    {/* Template Downloads */}
                    <div className="p-4 bg-primary/[0.04] rounded-xl border border-primary/15 space-y-3">
                        <div>
                            <p className="text-sm font-bold text-slate-900">Download Roster Template</p>
                            <p className="text-xs sm:text-sm font-medium text-slate-600 mt-0.5">
                                Use a pre-formatted workbook with standardized column headers.
                            </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={downloadSampleXlsx}
                                className="h-10 font-bold text-xs sm:text-sm rounded-xl bg-white hover:bg-primary/5 text-primary border border-primary/25 hover:border-primary/50"
                            >
                                Excel Template (.xlsx)
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={downloadSampleCsv}
                                className="h-10 font-bold text-xs sm:text-sm rounded-xl bg-white hover:bg-primary/5 text-primary border border-primary/25 hover:border-primary/50"
                            >
                                CSV Template (.csv)
                            </Button>
                        </div>
                    </div>

                    {!result ? (
                        <div className="space-y-4">
                            <Label
                                htmlFor="file-upload"
                                className={cn(
                                    "flex flex-col items-center justify-center w-full h-36 border-2 border-dashed rounded-xl cursor-pointer transition-colors px-4 text-center",
                                    file
                                        ? "border-emerald-400 bg-emerald-50/60"
                                        : "border-primary/30 bg-primary/[0.02] hover:border-primary hover:bg-primary/[0.05]"
                                )}
                            >
                                <p className="text-sm font-bold text-slate-900 line-clamp-1 max-w-[360px]">
                                    {file ? file.name : "Click to select an Excel (.xlsx) or CSV file"}
                                </p>
                                <p className="text-xs sm:text-sm font-medium text-slate-600 mt-1">
                                    {file
                                        ? `${(file.size / 1024).toFixed(1)} KB — Click to replace`
                                        : "Supports .xlsx, .xls, and .csv formats"}
                                </p>
                                <input
                                    id="file-upload"
                                    type="file"
                                    accept=".xlsx, .xls, .csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel, text/csv"
                                    className="hidden"
                                    onChange={handleFileChange}
                                />
                            </Label>

                            <Button
                                onClick={processUpload}
                                disabled={!file || loading}
                                className="w-full h-11 bg-primary hover:bg-primary/90 text-white font-bold text-sm rounded-xl shadow-sm disabled:opacity-50"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing Roster...
                                    </>
                                ) : (
                                    "Start Enrollment"
                                )}
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div
                                className={cn(
                                    "p-5 rounded-xl border text-center",
                                    result.countFailed === 0
                                        ? "bg-emerald-50 border-emerald-200"
                                        : "bg-amber-50 border-amber-200"
                                )}
                            >
                                <h4 className="text-base font-black text-slate-900">Upload Processed</h4>
                                <div className="grid grid-cols-2 gap-3 w-full mt-3">
                                    <div className="bg-white p-3.5 rounded-xl border border-emerald-200">
                                        <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                                            Enrolled
                                        </p>
                                        <p className="text-2xl font-black text-emerald-800 mt-1 tabular-nums">
                                            {result.countSucceeded}
                                        </p>
                                    </div>
                                    <div className="bg-white p-3.5 rounded-xl border border-rose-200">
                                        <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                                            Failed
                                        </p>
                                        <p className="text-2xl font-black text-rose-800 mt-1 tabular-nums">
                                            {result.countFailed}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {result.errors.length > 0 && (
                                <div className="max-h-40 overflow-y-auto space-y-2 pr-1">
                                    {result.errors.map((err, idx) => (
                                        <div
                                            key={idx}
                                            className="p-3 bg-rose-50 text-rose-900 rounded-xl border border-rose-200 text-xs sm:text-sm"
                                        >
                                            <p className="font-bold">
                                                Row {err.row}: {err.name}
                                            </p>
                                            <p className="text-xs font-medium text-rose-800 mt-0.5">{err.error}</p>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <Button
                                onClick={() => {
                                    setIsOpen(false);
                                    setResult(null);
                                    setFile(null);
                                }}
                                className="w-full h-11 bg-primary hover:bg-primary/90 text-white font-bold text-sm rounded-xl shadow-sm"
                            >
                                Close &amp; Refresh Roster
                            </Button>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
