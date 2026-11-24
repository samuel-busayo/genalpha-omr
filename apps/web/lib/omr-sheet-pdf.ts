"use client";

import type { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { formatOmrDuration } from "@/lib/utils";
export { formatOmrDuration };
import {
    buildStandardSheetGeometry,
    clampOmrQuestionCount,
    computeEffectiveMinRowPitchMm,
    computeOmrPdfGridLayout,
    computeOmrPdfPageCapacity,
    encodeOmrCandidateQrPayload,
    encodeOmrSheetQrPayload,
    normalizeMarkingMode,
} from "@repo/omr-core";

export interface OmrSheetCandidate {
    fullName: string;
    admissionNumber: string;
    barcode: string;
}

export interface OmrSheetPdfInput {
    exam: {
        id?: string;
        title: string;
        examCode: string;
        totalQuestions: number;
        optionsCount: number;
        totalMarks: number;
        durationMinutes?: number | null;
        sessionName?: string | null;
        session?: { name?: string | null } | null;
        termName?: string | null;
        scoringType?: string;
        markingMode?: string;
        subject?: { name?: string | null; code?: string | null } | null;
        class?: { name?: string | null } | null;
        classArm?: { name?: string | null } | null;
    };
    schoolName: string;
    schoolInfo: {
        address?: string;
        email?: string;
        phone?: string;
        slogan?: string;
        logoUrl?: string;
        themePrimary?: string;
        themeSecondary?: string;
    };
    candidate?: OmrSheetCandidate | null;
}

type Rgb = [number, number, number];

function normalizeHex(value: string | undefined | null, fallback: string): string {
    const clean = (value || "").trim();
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean;
    if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
        return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
    }
    return fallback;
}

function hexToRgb(hex: string): Rgb {
    const clean = normalizeHex(hex, "#141f52").slice(1);
    return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
    ];
}

function contrastRgb(rgb: Rgb): Rgb {
    const luminance = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
    return luminance > 0.62 ? [15, 23, 42] : [255, 255, 255];
}

function mixWithWhite(rgb: Rgb, ratio: number): Rgb {
    return [
        Math.round(255 - (255 - rgb[0]) * ratio),
        Math.round(255 - (255 - rgb[1]) * ratio),
        Math.round(255 - (255 - rgb[2]) * ratio),
    ];
}

interface LoadedLogoImage {
    dataUrl: string;
    width: number;
    height: number;
}

async function loadLogoForPdf(logoUrl?: string): Promise<LoadedLogoImage | null> {
    if (!logoUrl || typeof document === "undefined") return null;

    const rasterizeImage = (img: HTMLImageElement): LoadedLogoImage | null => {
        const natW = img.naturalWidth || 256;
        const natH = img.naturalHeight || 256;
        const maxDim = 320;
        const scale = Math.min(maxDim / natW, maxDim / natH, 2);
        const canvasW = Math.max(64, Math.round(natW * scale));
        const canvasH = Math.max(64, Math.round(natH * scale));

        const canvas = document.createElement("canvas");
        canvas.width = canvasW;
        canvas.height = canvasH;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;

        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvasW, canvasH);
        ctx.drawImage(img, 0, 0, canvasW, canvasH);

        return {
            dataUrl: canvas.toDataURL("image/png"),
            width: natW,
            height: natH,
        };
    };

    try {
        // Handle inline data URIs directly without invoking fetch()
        if (logoUrl.startsWith("data:")) {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = () => reject(new Error("Data URI logo decode failed"));
                el.src = logoUrl;
            });
            return rasterizeImage(img);
        }

        const res = await fetch(logoUrl, {
            mode: logoUrl.startsWith("http") ? "cors" : "same-origin",
        });
        if (!res.ok) return null;

        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);

        try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = () => reject(new Error("Image decode failed"));
                el.src = objectUrl;
            });
            return rasterizeImage(img);
        } finally {
            URL.revokeObjectURL(objectUrl);
        }
    } catch {
        return null;
    }
}

function drawQrCodeGraphic(doc: jsPDF, x: number, y: number, size: number, payloadText: string) {
    const qr = QRCode.create(payloadText, { errorCorrectionLevel: "M" });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const quietModules = 1;
    const cell = size / (count + quietModules * 2);
    const originX = x + quietModules * cell;
    const originY = y + quietModules * cell;

    doc.setFillColor(255, 255, 255);
    doc.rect(x, y, size, size, "F");

    doc.setFillColor(0, 0, 0);
    for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
            if (data[r * count + c]) {
                // Slight 0.03mm overlap avoids hairlines between adjacent PDF vector modules
                doc.rect(originX + c * cell, originY + r * cell, cell + 0.03, cell + 0.03, "F");
            }
        }
    }
}

function drawPageFrame(doc: jsPDF, primary: Rgb) {
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.45);
    doc.rect(6, 6, 198, 285, "S");

    // 4 solid black corner fiducial alignment blocks (A4: 210 x 297 mm)
    doc.setFillColor(0, 0, 0);
    doc.rect(9, 9, 6, 6, "F");
    doc.rect(195, 9, 6, 6, "F");
    doc.rect(9, 282, 6, 6, "F");
    doc.rect(195, 282, 6, 6, "F");
}

function drawFooter(
    doc: jsPDF,
    schoolName: string,
    slogan: string | undefined,
    examCode: string,
    pageNum: number,
    totalPages: number,
    primary: Rgb,
    secondary: Rgb,
    candidate?: OmrSheetCandidate | null
) {
    const borderRgb = mixWithWhite(primary, 0.35);
    doc.setDrawColor(...borderRgb);
    doc.setLineWidth(0.3);
    doc.line(18, 281, 192, 281);

    doc.setFillColor(...secondary);
    doc.circle(19.2, 284.7, 1.0, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(...primary);
    doc.text(schoolName, 21.5, 285.5);

    if (slogan && !candidate) {
        const nameWidth = doc.getTextWidth(schoolName);
        if (21.5 + nameWidth + 5 < 140) {
            doc.setFont("helvetica", "italic");
            doc.setTextColor(71, 85, 105);
            const clippedSlogan =
                slogan.length > 48 ? `${slogan.slice(0, 45)}...` : slogan;
            doc.text(`• ${clippedSlogan}`, 23 + nameWidth, 285.5);
        }
    }

    doc.setFont("courier", "bold");
    doc.setFontSize(7.0);
    doc.setTextColor(...primary);
    const rightLabel = candidate
        ? `${candidate.admissionNumber}  |  ${candidate.barcode}  |  Page ${pageNum}/${totalPages}`
        : `PAPER ID: ${examCode}  |  Page ${pageNum} of ${totalPages}`;
    doc.text(rightLabel, 192, 285.5, { align: "right" });
}

function drawAnswerGridBar(
    doc: jsPDF,
    y: number,
    totalQuestions: number,
    isMultiSelect: boolean,
    primary: Rgb,
    primaryFg: Rgb,
    secondary: Rgb,
    secondaryFg: Rgb,
    continuationLabel?: string
) {
    doc.setFillColor(...primary);
    doc.rect(18, y, 174, 7.2, "F");

    doc.setFillColor(...secondary);
    doc.rect(18, y + 6.4, 174, 0.9, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...primaryFg);
    const title = continuationLabel
        ? `OMR ANSWER RESPONSE GRID (${continuationLabel})`
        : `OMR ANSWER RESPONSE GRID (${totalQuestions} QUESTIONS)`;
    doc.text(title, 21, y + 4.6);

    const badgeText = isMultiSelect ? "MULTI-SELECT ALLOWED" : "SHADE ONE OPTION";
    doc.setFontSize(6.6);
    const badgeW = doc.getTextWidth(badgeText) + 5;
    doc.setFillColor(...secondary);
    doc.roundedRect(189.5 - badgeW, y + 1.3, badgeW, 4.2, 0.8, 0.8, "F");
    doc.setTextColor(...secondaryFg);
    doc.text(badgeText, 189.5 - badgeW / 2, y + 4.15, { align: "center" });

    return y + 10.2;
}

function renderSingleExamSheetIntoDoc(
    doc: jsPDF,
    input: OmrSheetPdfInput,
    logoImage: LoadedLogoImage | null,
    isFirstSheetInDocument: boolean
) {
    const { exam, schoolName, schoolInfo, candidate } = input;
    const primaryHex = normalizeHex(schoolInfo.themePrimary, "#141f52");
    const secondaryHex = normalizeHex(schoolInfo.themeSecondary, "#FFD700");
    const primary = hexToRgb(primaryHex);
    const secondary = hexToRgb(secondaryHex);
    const primaryFg = contrastRgb(primary);
    const secondaryFg = contrastRgb(secondary);

    const totalQuestions = clampOmrQuestionCount(exam.totalQuestions);
    const options =
        exam.optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
    const questions = Array.from({ length: totalQuestions }, (_, i) => i + 1);

    if (!isFirstSheetInDocument) {
        doc.addPage();
    }

    drawPageFrame(doc, primary);

    // Top dual-tone accent bar
    doc.setFillColor(...primary);
    doc.rect(18, 10, 128, 2.2, "F");
    doc.setFillColor(...secondary);
    doc.rect(146, 10, 46, 2.2, "F");

    // Pre-measure header height
    const textX = 41.5;
    const maxTitleW = 102;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12.5);
    const schoolNameLines = doc.splitTextToSize(schoolName.toUpperCase(), maxTitleW);

    const contactParts = [
        schoolInfo.address,
        schoolInfo.phone ? `Tel: ${schoolInfo.phone}` : "",
        schoolInfo.email ? `Email: ${schoolInfo.email}` : "",
    ].filter(Boolean);
    const contactLine = contactParts.join("  •  ");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.6);
    const contactLines = contactLine ? doc.splitTextToSize(contactLine, maxTitleW) : [];

    const examDetailStr = `${exam.title} — ${exam.subject?.name || "Subject"} (${exam.class?.name || "Class"
        }${exam.classArm?.name ? ` ${exam.classArm.name}` : ""})`;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    const examLines = doc.splitTextToSize(examDetailStr, maxTitleW - 3);

    const computedTextHeight =
        11.7 +
        schoolNameLines.length * 4.7 +
        (schoolInfo.slogan ? 4.2 : 0) +
        (contactLines.length > 0 ? contactLines.length * 3.1 + 1.0 : 0) +
        examLines.length * 3.8 +
        2.5;

    const headerTop = 13.5;
    const headerH = Math.min(48, Math.max(31, computedTextHeight));
    const sheetGeo = buildStandardSheetGeometry({
        headerHeightMm: headerH,
        totalQuestions,
        optionsCount: options.length,
    });

    doc.setFillColor(...mixWithWhite(primary, 0.05));
    doc.rect(18, headerTop, 174, headerH, "F");
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.65);
    doc.line(18, headerTop + headerH, 192, headerTop + headerH);

    // Logo frame
    const logoBoxX = 20.5;
    const logoBoxY = headerTop + 2.5;
    const logoBoxS = 18;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...secondary);
    doc.setLineWidth(0.6);
    doc.roundedRect(logoBoxX, logoBoxY, logoBoxS, logoBoxS, 1.5, 1.5, "FD");

    if (logoImage) {
        const innerPad = 1.4;
        const maxSide = logoBoxS - innerPad * 2;
        const aspect = logoImage.width / logoImage.height;
        const drawW = aspect >= 1 ? maxSide : maxSide * aspect;
        const drawH = aspect >= 1 ? maxSide / aspect : maxSide;
        const dx = logoBoxX + (logoBoxS - drawW) / 2;
        const dy = logoBoxY + (logoBoxS - drawH) / 2;
        doc.addImage(logoImage.dataUrl, "PNG", dx, dy, drawW, drawH);
    } else {
        const initials = (schoolName || "OMR")
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() || "")
            .join("");
        doc.setFillColor(...primary);
        doc.roundedRect(
            logoBoxX + 0.8,
            logoBoxY + 0.8,
            logoBoxS - 1.6,
            logoBoxS - 1.6,
            1.2,
            1.2,
            "F"
        );
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.setTextColor(...primaryFg);
        doc.text(initials || "OMR", logoBoxX + logoBoxS / 2, logoBoxY + logoBoxS / 2 + 1.5, {
            align: "center",
        });
    }

    // Center-left institution & exam info
    let cursorY = headerTop + 3.5;

    const pillText = candidate
        ? "GENALPHA OMR • AUTOMATIC BARCODE SHEET"
        : "GENALPHA OPTICAL MARK RECOGNITION SHEET";
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.2);
    const pillW = doc.getTextWidth(pillText) + 4;
    doc.setFillColor(...secondary);
    doc.roundedRect(textX, cursorY, pillW, 4.2, 0.7, 0.7, "F");
    doc.setTextColor(...secondaryFg);
    doc.text(pillText, textX + 2, cursorY + 2.95);
    cursorY += 8.2;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12.5);
    doc.setTextColor(...primary);
    doc.text(schoolNameLines, textX, cursorY);
    cursorY += schoolNameLines.length * 4.7;

    if (schoolInfo.slogan) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(7.4);
        doc.setTextColor(51, 65, 85);
        doc.text(`"${schoolInfo.slogan}"`, textX, cursorY);
        cursorY += 4.0;
    }

    if (contactLines.length > 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.6);
        doc.setTextColor(71, 85, 105);
        doc.text(contactLines, textX, cursorY);
        cursorY += contactLines.length * 3.1 + 0.8;
    }

    const examStripH = examLines.length * 3.7 + 2.2;
    doc.setFillColor(...mixWithWhite(secondary, 0.16));
    doc.rect(textX, cursorY - 2.6, maxTitleW, examStripH, "F");
    doc.setFillColor(...secondary);
    doc.rect(textX, cursorY - 2.6, 1.1, examStripH, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(examLines, textX + 2.5, cursorY + 0.5);

    // Header right: QR Exam Manifest box
    const qrBoxX = 147;
    const qrBoxY = headerTop + 2.5;
    const qrBoxW = 42.5;
    const qrBoxH = 26;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.5);
    doc.roundedRect(qrBoxX, qrBoxY, qrBoxW, qrBoxH, 1.2, 1.2, "FD");

    doc.setFillColor(...primary);
    doc.rect(qrBoxX, qrBoxY, qrBoxW, 5.4, "F");
    doc.setFillColor(...secondary);
    doc.rect(qrBoxX, qrBoxY + 5.1, qrBoxW, 0.7, "F");

    doc.setFont("courier", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(...primaryFg);
    doc.text(exam.examCode, qrBoxX + qrBoxW / 2, qrBoxY + 3.8, { align: "center" });

    const qrPayload = encodeOmrSheetQrPayload({
        examId: exam.id,
        examCode: exam.examCode,
        markingMode: candidate ? "AUTOMATIC" : normalizeMarkingMode(exam.markingMode),
        totalQuestions,
        optionsCount: options.length,
        gridStartYPage1Mm: sheetGeo.gridStartYPage1Mm,
        availHeightPage1Mm: sheetGeo.availHeightPage1Mm,
        infoYMm: sheetGeo.infoYMm,
        studentBarcode: candidate?.barcode,
    });

    drawQrCodeGraphic(
        doc,
        qrBoxX + 1.8,
        qrBoxY + 6.9,
        16.8,
        qrPayload
    );

    doc.setFont("courier", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(30, 41, 59);
    doc.text(`QS: ${totalQuestions}`, qrBoxX + 21.0, qrBoxY + 11.5);
    doc.setFont("courier", "normal");
    doc.text(`OPTS: ${exam.optionsCount}`, qrBoxX + 21.0, qrBoxY + 16.0);
    doc.text(`MARKS: ${exam.totalMarks}`, qrBoxX + 21.0, qrBoxY + 20.5);

    // Row 1.5: Academic Session, Term, Subject & Time Allowed Metadata Strip
    const metaY = headerTop + headerH + 2.2;
    const metaH = 7.4;
    const durationLabel = formatOmrDuration(exam.durationMinutes);
    const subjectLabel = exam.subject?.name
        ? `${exam.subject.name}${exam.subject.code ? ` (${exam.subject.code})` : ""}`
        : "General Subject";
    const sessionLabel =
        (exam.sessionName || exam.session?.name || "").trim() || "Current Session";
    const termLabel = (exam.termName || "").trim() || "First Term";

    doc.setFillColor(...mixWithWhite(primary, 0.04));
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.35);
    doc.rect(18, metaY, 174, metaH, "FD");

    const metaCells: Array<[string, string]> = [
        ["EXAM SUBJECT", subjectLabel],
        ["ACADEMIC SESSION", sessionLabel],
        ["TERM", termLabel],
        ["TIME ALLOWED", durationLabel],
    ];
    const metaColW = 174 / 4;
    metaCells.forEach(([label, val], idx) => {
        const cellX = 18 + idx * metaColW;
        if (idx > 0) {
            doc.setDrawColor(...mixWithWhite(primary, 0.35));
            doc.setLineWidth(0.25);
            doc.line(cellX, metaY, cellX, metaY + metaH);
        }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.3);
        doc.setTextColor(...primary);
        doc.text(label, cellX + 2.4, metaY + 2.7);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.1);
        doc.setTextColor(15, 23, 42);
        const clipped = doc.splitTextToSize(val, metaColW - 4.4)[0] || val;
        doc.text(clipped, cellX + 2.4, metaY + 6.0);
    });

    // Row 2: Candidate Identification + Shading Instructions
    const infoY = metaY + metaH + 2.6;
    const infoH = 38.5;

    const candX = 18;
    const candW = 97;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.35);
    doc.rect(candX, infoY, candW, infoH, "FD");

    doc.setFillColor(...mixWithWhite(primary, 0.11));
    doc.rect(candX, infoY, candW, 6.2, "F");
    doc.setDrawColor(...mixWithWhite(primary, 0.28));
    doc.line(candX, infoY + 6.2, candX + candW, infoY + 6.2);

    doc.setFillColor(...secondary);
    doc.circle(candX + 3.6, infoY + 3.1, 1.0, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.1);
    doc.setTextColor(...primary);
    doc.text(
        candidate
            ? "CANDIDATE IDENTIFICATION (AUTOMATIC MODE)"
            : "CANDIDATE IDENTIFICATION (MANUAL MODE)",
        candX + 6.2,
        infoY + 4.1
    );

    if (candidate) {
        // Pre-printed Student Name, Exam ID & High-Density Square Candidate QR Barcode
        const leftMaxW = candW - 36.5;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.2);
        doc.setTextColor(100, 116, 139);
        doc.text("CANDIDATE NAME:", candX + 3.0, infoY + 10.0);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.6);
        doc.setTextColor(15, 23, 42);
        const nameLines = doc
            .splitTextToSize((candidate.fullName || "").toUpperCase(), leftMaxW)
            .slice(0, 2);
        doc.text(nameLines, candX + 3.0, infoY + 13.8);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.0);
        doc.setTextColor(100, 116, 139);
        doc.text("EXAM ID:", candX + 3.0, infoY + 23.0);

        doc.setFont("courier", "bold");
        doc.setFontSize(8.2);
        doc.setTextColor(...primary);
        doc.text(candidate.admissionNumber, candX + 15.8, infoY + 23.0);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.8);
        doc.setTextColor(100, 116, 139);
        doc.text("EXAM:", candX + 3.0, infoY + 27.6);
        doc.setFont("courier", "bold");
        doc.setFontSize(7.0);
        doc.setTextColor(15, 23, 42);
        doc.text(`${exam.examCode} • ${candidate.barcode}`, candX + 12.2, infoY + 27.6);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.8);
        doc.setTextColor(100, 116, 139);
        doc.text("SIGN:", candX + 3.0, infoY + 35.0);
        doc.setDrawColor(...primary);
        doc.setLineWidth(0.3);
        doc.line(candX + 12.5, infoY + 35.3, candX + candW - 35.0, infoY + 35.3);

        // Large white quiet-zone tray with 25mm Square Candidate QR (ExamCode + Exam ID + Barcode)
        const qrTrayX = candX + candW - 32.0;
        const qrTrayY = infoY + 7.2;
        const qrTrayW = 29.5;
        const qrTrayH = 29.8;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...mixWithWhite(primary, 0.3));
        doc.setLineWidth(0.28);
        doc.roundedRect(qrTrayX, qrTrayY, qrTrayW, qrTrayH, 0.8, 0.8, "FD");

        const candidateQrPayload = encodeOmrCandidateQrPayload({
            examId: exam.id,
            examCode: exam.examCode,
            studentIdentifier: candidate.admissionNumber,
            studentBarcode: candidate.barcode,
        });
        drawQrCodeGraphic(
            doc,
            qrTrayX + 2.25,
            qrTrayY + 0.8,
            25.0,
            candidateQrPayload
        );

        doc.setFont("courier", "bold");
        doc.setFontSize(5.5);
        doc.setTextColor(15, 23, 42);
        doc.text("CANDIDATE EXAM QR", qrTrayX + qrTrayW / 2, qrTrayY + 28.4, {
            align: "center",
        });
    } else {
        const fieldLabels = [
            "FULL NAME:",
            "EXAM / ADM NO.:",
            "SIGN & DATE:",
        ];
        fieldLabels.forEach((label, idx) => {
            const lineY = infoY + 13.5 + idx * 8.2;
            doc.setFont("helvetica", "bold");
            doc.setFontSize(6.2);
            doc.setTextColor(51, 65, 85);
            doc.text(label, candX + 3.0, lineY);

            doc.setDrawColor(...primary);
            doc.setLineWidth(0.32);
            doc.line(candX + 23.0, lineY + 0.5, candX + candW - 34.2, lineY + 0.5);
        });

        doc.setFont("courier", "bold");
        doc.setFontSize(6.2);
        doc.setTextColor(...primary);
        doc.text(`SHEET CODE: ${exam.examCode}`, candX + 3.0, infoY + 35.6);

        // Dedicated 25mm Square Sheet Verification QR on Manual Mode sheets as well
        const qrTrayX = candX + candW - 32.0;
        const qrTrayY = infoY + 7.2;
        const qrTrayW = 29.5;
        const qrTrayH = 29.8;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...mixWithWhite(primary, 0.3));
        doc.setLineWidth(0.28);
        doc.roundedRect(qrTrayX, qrTrayY, qrTrayW, qrTrayH, 0.8, 0.8, "FD");

        drawQrCodeGraphic(
            doc,
            qrTrayX + 2.25,
            qrTrayY + 0.8,
            25.0,
            qrPayload
        );

        doc.setFont("courier", "bold");
        doc.setFontSize(5.5);
        doc.setTextColor(15, 23, 42);
        doc.text("OMR SHEET CODE", qrTrayX + qrTrayW / 2, qrTrayY + 28.4, {
            align: "center",
        });
    }

    // Shading Instructions box
    const shadeX = 118;
    const shadeW = 74;
    doc.setFillColor(...mixWithWhite(secondary, 0.11));
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.35);
    doc.rect(shadeX, infoY, shadeW, infoH, "FD");

    doc.setFillColor(...secondary);
    doc.rect(shadeX, infoY, 1.3, infoH, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(...primary);
    doc.text("SHADING INSTRUCTIONS:", shadeX + 3.4, infoY + 4.8);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.1);
    doc.setTextColor(51, 65, 85);
    const rules = [
        "1. Use an HB Pencil or dark pen to shade circles completely.",
        "2. Erase cleanly if you wish to change an answer.",
        "3. Do NOT fold, tear, or mark the black corner squares.",
    ];
    rules.forEach((rule, idx) => {
        doc.text(rule, shadeX + 3.4, infoY + 8.8 + idx * 3.4);
    });

    // Visual Wrong vs Correct Shading Guide
    const guideX = shadeX + 3.0;
    const guideY = infoY + 20.0;
    const guideW = shadeW - 5.2;
    const guideH = 16.5;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...mixWithWhite(primary, 0.35));
    doc.setLineWidth(0.3);
    doc.roundedRect(guideX, guideY, guideW, guideH, 0.9, 0.9, "FD");

    const correctColW = 20.5;
    const wrongColW = guideW - correctColW;
    doc.setFillColor(236, 253, 245);
    doc.rect(guideX + wrongColW, guideY + 0.2, correctColW - 0.2, guideH - 0.4, "F");
    doc.setDrawColor(203, 213, 225);
    doc.line(guideX + wrongColW, guideY, guideX + wrongColW, guideY + guideH);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.5);
    doc.setTextColor(190, 18, 60);
    doc.text("X  WRONG SHADING", guideX + 2, guideY + 3.2);

    const badExamples = ["Tick", "Cross", "Partial", "Messy"] as const;
    const slotW = wrongColW / 4;
    const cxStart = guideX + slotW / 2;
    const cy = guideY + 8.4;
    const br = 2.4;

    badExamples.forEach((label, idx) => {
        const cx = cxStart + idx * slotW;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(0.35);
        doc.circle(cx, cy, br, "FD");

        doc.setDrawColor(15, 23, 42);
        doc.setFillColor(15, 23, 42);
        doc.setLineWidth(0.5);

        if (label === "Tick") {
            doc.line(cx - 1.5, cy + 0.2, cx - 0.3, cy + 1.4);
            doc.line(cx - 0.3, cy + 1.4, cx + 2.2, cy - 1.9);
        } else if (label === "Cross") {
            doc.line(cx - 1.4, cy - 1.4, cx + 1.4, cy + 1.4);
            doc.line(cx + 1.4, cy - 1.4, cx - 1.4, cy + 1.4);
        } else if (label === "Partial") {
            doc.circle(cx, cy, 0.95, "F");
        } else if (label === "Messy") {
            doc.setLineWidth(0.42);
            doc.line(cx - 2.9, cy - 1.0, cx + 2.4, cy - 1.6);
            doc.line(cx + 2.4, cy - 1.6, cx - 2.0, cy + 0.6);
            doc.line(cx - 2.0, cy + 0.6, cx + 2.9, cy + 0.2);
            doc.line(cx + 2.9, cy + 0.2, cx - 1.9, cy + 2.2);
            doc.line(cx - 1.9, cy + 2.2, cx + 2.4, cy + 1.7);
        }

        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.3);
        doc.setTextColor(71, 85, 105);
        doc.text(label, cx, guideY + 14.3, { align: "center" });
    });

    const corrCenterX = guideX + wrongColW + correctColW / 2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.5);
    doc.setTextColor(4, 120, 87);
    doc.text("OK  CORRECT", corrCenterX, guideY + 3.2, { align: "center" });

    doc.setFillColor(15, 23, 42);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.35);
    doc.circle(corrCenterX, cy, br, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.4);
    doc.setTextColor(6, 95, 70);
    doc.text("Solid Fill", corrCenterX, guideY + 14.3, { align: "center" });

    // OMR Bubble Grid + Adaptive Pagination
    const gridStartYPage1 = drawAnswerGridBar(
        doc,
        infoY + infoH + 4,
        totalQuestions,
        exam.scoringType === "MULTI_SELECT",
        primary,
        primaryFg,
        secondary,
        secondaryFg
    );

    const footerLimitY = 278.5;
    const availHPage1 = Math.max(20, footerLimitY - gridStartYPage1);
    const effectiveMinPitch = computeEffectiveMinRowPitchMm(totalQuestions, availHPage1);
    const page1Cap = computeOmrPdfPageCapacity(availHPage1, effectiveMinPitch);

    const contStartY = 30.5;
    const availHCont = Math.max(20, footerLimitY - contStartY);
    const contCap = computeOmrPdfPageCapacity(availHCont, effectiveMinPitch);

    const pageSlices: Array<{ startIdx: number; endIdx: number }> = [
        { startIdx: 0, endIdx: Math.min(totalQuestions, page1Cap) },
    ];
    let sliceCursor = page1Cap;
    while (sliceCursor < totalQuestions) {
        const nextEnd = Math.min(totalQuestions, sliceCursor + contCap);
        pageSlices.push({ startIdx: sliceCursor, endIdx: nextEnd });
        sliceCursor = nextEnd;
    }
    const totalPagesForSheet = pageSlices.length;

    const drawBubbleRows = (
        startQIndex: number,
        endQIndex: number,
        startY: number,
        availH: number
    ) => {
        const slice = questions.slice(startQIndex, endQIndex);
        if (slice.length === 0) return;

        const {
            columns,
            colWidth,
            colGap,
            rowPitch,
            bubbleRadius,
            bubbleStep,
            firstBubbleOffsetFromCellLeft,
            qNumberOffsetX,
            qFontSize,
            optFontSize,
        } = computeOmrPdfGridLayout(
            slice.length,
            174,
            availH,
            options.length,
            effectiveMinPitch
        );

        const cyOffset = rowPitch * 0.48;
        const qBaselineOffset = cyOffset + qFontSize * 0.125;
        const optBaselineOffset = optFontSize * 0.125;

        for (let i = 0; i < slice.length; i++) {
            const qNum = slice[i]!;
            const rowIndex = Math.floor(i / columns);
            const colIndex = i % columns;
            const cellX = 18 + colIndex * (colWidth + colGap);
            const cellY = startY + rowIndex * rowPitch;

            if (qNum % 2 === 0) {
                doc.setFillColor(...mixWithWhite(primary, 0.04));
                doc.rect(cellX, cellY, colWidth, rowPitch - 0.3, "F");
            }

            doc.setDrawColor(...mixWithWhite(primary, 0.22));
            doc.setLineWidth(0.2);
            doc.line(cellX, cellY + rowPitch - 0.3, cellX + colWidth, cellY + rowPitch - 0.3);

            doc.setFont("courier", "bold");
            doc.setFontSize(qFontSize);
            doc.setTextColor(...primary);
            doc.text(`${qNum}.`, cellX + qNumberOffsetX, cellY + qBaselineOffset);

            const cyRow = cellY + cyOffset;
            options.forEach((opt, optIdx) => {
                const bx = cellX + firstBubbleOffsetFromCellLeft + optIdx * bubbleStep;
                doc.setFillColor(255, 255, 255);
                doc.setDrawColor(15, 23, 42);
                doc.setLineWidth(columns <= 2 ? 0.4 : 0.32);
                doc.circle(bx, cyRow, bubbleRadius, "FD");

                doc.setFont("helvetica", "bold");
                doc.setFontSize(optFontSize);
                doc.setTextColor(15, 23, 42);
                doc.text(opt, bx, cyRow + optBaselineOffset, { align: "center" });
            });
        }
    };

    const p1Slice = pageSlices[0]!;
    drawBubbleRows(p1Slice.startIdx, p1Slice.endIdx, gridStartYPage1, availHPage1);
    drawFooter(
        doc,
        schoolName,
        schoolInfo.slogan,
        exam.examCode,
        1,
        totalPagesForSheet,
        primary,
        secondary,
        candidate
    );

    for (let pageIdx = 1; pageIdx < pageSlices.length; pageIdx++) {
        const slice = pageSlices[pageIdx]!;
        doc.addPage();
        drawPageFrame(doc, primary);

        doc.setFillColor(...primary);
        doc.rect(18, 10, 128, 1.8, "F");
        doc.setFillColor(...secondary);
        doc.rect(146, 10, 46, 1.8, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(...primary);
        doc.text(schoolName.toUpperCase(), 18, 17);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(71, 85, 105);
        doc.text(
            candidate
                ? `${candidate.fullName} (${candidate.admissionNumber})  •  ${exam.examCode}`
                : `${exam.title}  •  ${exam.examCode}`,
            192,
            17,
            { align: "right" }
        );

        const startY = drawAnswerGridBar(
            doc,
            20,
            totalQuestions,
            exam.scoringType === "MULTI_SELECT",
            primary,
            primaryFg,
            secondary,
            secondaryFg,
            `Q${questions[slice.startIdx]}–Q${questions[slice.endIdx - 1]}`
        );
        const sliceAvailH = Math.max(20, footerLimitY - startY);

        drawBubbleRows(slice.startIdx, slice.endIdx, startY, sliceAvailH);
        drawFooter(
            doc,
            schoolName,
            schoolInfo.slogan,
            exam.examCode,
            pageIdx + 1,
            totalPagesForSheet,
            primary,
            secondary,
            candidate
        );
    }
}

export async function buildOmrSheetPdfDoc(
    input: OmrSheetPdfInput
): Promise<{ doc: jsPDF; fileName: string }> {
    const [{ jsPDF: JsPdfCtor }, logoImage] = await Promise.all([
        import("jspdf"),
        loadLogoForPdf(input.schoolInfo.logoUrl),
    ]);
    const doc = new JsPdfCtor({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
    });

    renderSingleExamSheetIntoDoc(doc, input, logoImage, true);

    const safeCode = (input.exam.examCode || "OMR").replace(/[^a-zA-Z0-9._-]+/g, "_");
    const safeCandidate = input.candidate
        ? `-${input.candidate.admissionNumber.replace(/[^a-zA-Z0-9._-]+/g, "_")}`
        : "";
    const fileName = `${safeCode}${safeCandidate}-OMR-Bubble-Sheet.pdf`;
    return { doc, fileName };
}

export async function buildOmrBatchStudentSheetsPdfDoc(
    baseInput: Omit<OmrSheetPdfInput, "candidate">,
    candidates: OmrSheetCandidate[]
): Promise<{ doc: jsPDF; fileName: string }> {
    const [{ jsPDF: JsPdfCtor }, logoImage] = await Promise.all([
        import("jspdf"),
        loadLogoForPdf(baseInput.schoolInfo.logoUrl),
    ]);
    const doc = new JsPdfCtor({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
    });

    if (candidates.length === 0) {
        renderSingleExamSheetIntoDoc(doc, baseInput, logoImage, true);
    } else {
        candidates.forEach((cand, idx) => {
            renderSingleExamSheetIntoDoc(
                doc,
                { ...baseInput, candidate: cand },
                logoImage,
                idx === 0
            );
        });
    }

    const safeCode = (baseInput.exam.examCode || "OMR").replace(/[^a-zA-Z0-9._-]+/g, "_");
    const fileName = `${safeCode}-Automatic-Student-Sheets.pdf`;
    return { doc, fileName };
}

export async function exportOmrSheetPdf(input: OmrSheetPdfInput): Promise<string> {
    const { doc, fileName } = await buildOmrSheetPdfDoc(input);
    doc.save(fileName);
    return fileName;
}

export async function exportOmrBatchStudentSheetsPdf(
    baseInput: Omit<OmrSheetPdfInput, "candidate">,
    candidates: OmrSheetCandidate[]
): Promise<string> {
    const { doc, fileName } = await buildOmrBatchStudentSheetsPdfDoc(baseInput, candidates);
    doc.save(fileName);
    return fileName;
}
