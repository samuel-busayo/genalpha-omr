"use client";

import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { getStudentsForExport } from "@/app/actions/admin";

interface StudentExportProps {
    students?: any[];
    schoolName: string;
    themePrimary?: string;
    filters?: {
        q?: string;
        classId?: string;
        classArmId?: string;
        status?: string;
    };
    totalCount?: number;
}

export function StudentExportPdf({
    students: initialStudents,
    schoolName,
    themePrimary = "#3f51b5",
    filters = {},
    totalCount,
}: StudentExportProps) {
    const [isGenerating, setIsGenerating] = useState(false);

    const loadLibrary = async () => {
        if ((window as any).jspdf) return;

        return new Promise<void>((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
            script.onload = () => {
                const autoTableScript = document.createElement("script");
                autoTableScript.src =
                    "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.25/jspdf.plugin.autotable.min.js";
                autoTableScript.onload = () => resolve();
                autoTableScript.onerror = reject;
                document.head.appendChild(autoTableScript);
            };
            script.onerror = reject;
            document.head.appendChild(script);
        });
    };

    const exportToPdf = async () => {
        setIsGenerating(true);
        try {
            let dataToExport = initialStudents;

            if (!dataToExport || dataToExport.length === 0) {
                const res = await getStudentsForExport(filters);
                if (res.error || !res.students) {
                    toast.error(res.error || "Failed to retrieve student roster.");
                    setIsGenerating(false);
                    return;
                }
                dataToExport = res.students;
            }

            if (!dataToExport || dataToExport.length === 0) {
                toast.error("No student data available to export with current filters.");
                setIsGenerating(false);
                return;
            }

            await loadLibrary();
            const { jsPDF } = (window as any).jspdf;
            const doc = new jsPDF({ orientation: "landscape" });

            const date = new Date().toLocaleDateString();

            const hexToRgb = (hex: string): [number, number, number] => {
                const cleanHex = hex.replace(/^#/, "");
                const bigint = parseInt(cleanHex, 16);
                if (isNaN(bigint)) return [63, 81, 181];
                return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
            };
            const primaryRGB = hexToRgb(themePrimary);

            doc.setFillColor(...primaryRGB);
            doc.rect(0, 0, 297, 40, "F");

            doc.setTextColor(255, 255, 255);
            doc.setFontSize(24);
            doc.setFont("helvetica", "bold");
            doc.text(schoolName.toUpperCase(), 15, 20);

            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.text("OMR CANDIDATE MASTER DIRECTORY ROSTER", 15, 28);
            doc.text(`Generated on: ${date}`, 240, 28);

            const tableRows = (dataToExport as any[]).map((s: any, i: number) => {
                return [
                    i + 1,
                    s.admissionNumber,
                    s.fullName,
                    s.sex?.[0] || "M",
                    s.class?.name || "N/A",
                    s.classArm?.name || "—",
                    s.enrollmentDate ? new Date(s.enrollmentDate).toLocaleDateString() : "N/A",
                    s.status || "ACTIVE",
                ];
            });

            (doc as any).autoTable({
                startY: 50,
                head: [
                    [
                        "S/N",
                        "Candidate ID",
                        "Full Name",
                        "Sex",
                        "Class",
                        "Class Arm",
                        "Enrollment Date",
                        "Status",
                    ],
                ],
                body: tableRows,
                headStyles: {
                    fillColor: primaryRGB,
                    textColor: [255, 255, 255],
                    fontSize: 9,
                    fontStyle: "bold",
                    halign: "center",
                },
                bodyStyles: {
                    fontSize: 8.5,
                    textColor: [40, 40, 40],
                },
                alternateRowStyles: {
                    fillColor: [248, 250, 252],
                },
                columnStyles: {
                    0: { halign: "center", cellWidth: 14 },
                    1: { fontStyle: "bold", cellWidth: 38 },
                    3: { halign: "center", cellWidth: 16 },
                    6: { halign: "center" },
                    7: { halign: "center" },
                },
                margin: { top: 50 },
                didDrawPage: (data: any) => {
                    const str = "Page " + doc.internal.getNumberOfPages();
                    doc.setFontSize(8);
                    doc.setTextColor(150, 150, 150);
                    doc.text(str, data.settings.margin.left, doc.internal.pageSize.height - 10);
                    doc.text(
                        "OFFICIAL CANDIDATE ROSTER — OMR EXAMINATION SYSTEM",
                        205,
                        doc.internal.pageSize.height - 10
                    );
                },
            });

            const fileName = `${schoolName.replace(/\s+/g, "_")}_Full_Roster_${date.replace(/\//g, "-")}.pdf`;
            doc.save(fileName);

            toast.success("Full PDF Roster downloaded successfully!");
        } catch (error) {
            console.error("Advanced Export Error:", error);
            toast.error("Failed to generate advanced PDF. Using print fallback...");
            window.print();
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <Button
            onClick={exportToPdf}
            variant="outline"
            disabled={isGenerating || (totalCount !== undefined && totalCount === 0)}
            className="bg-white hover:bg-primary/5 text-primary border border-primary/25 hover:border-primary/50 font-bold text-sm px-4 h-10 sm:h-11 rounded-xl"
        >
            {isGenerating ? (
                <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" /> Exporting...
                </>
            ) : (
                "Export PDF"
            )}
        </Button>
    );
}
