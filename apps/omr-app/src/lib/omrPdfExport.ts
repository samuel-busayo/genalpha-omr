import type { jsPDF } from "jspdf";
import QRCode from "qrcode";
import {
    buildStandardSheetGeometry,
    clampOmrQuestionCount,
    computeEffectiveMinRowPitchMm,
    computeOmrPdfGridLayout,
    computeOmrPdfPageCapacity,
    encodeOmrUnifiedQrPayload,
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

function formatDuration(minutes?: number | null): string {
    const mins = Math.max(1, Math.round(Number(minutes) || 60));
    return `${mins} ${mins === 1 ? "Min" : "Mins"}`;
}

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

    const rasterize = (img: HTMLImageElement): LoadedLogoImage | null => {
        const natW = img.naturalWidth || 256;
        const natH = img.naturalHeight || 256;
        const scale = Math.min(320 / natW, 320 / natH, 2);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(64, Math.round(natW * scale));
        canvas.height = Math.max(64, Math.round(natH * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return { dataUrl: canvas.toDataURL("image/png"), width: natW, height: natH };
    };

    try {
        if (logoUrl.startsWith("data:")) {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = () => reject(new Error("Logo decode failed"));
                el.src = logoUrl;
            });
            return rasterize(img);
        }
        const res = await fetch(logoUrl, { mode: logoUrl.startsWith("http") ? "cors" : "same-origin" });
        if (!res.ok) return null;
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        try {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = () => reject(new Error("Logo decode failed"));
                el.src = objUrl;
            });
            return rasterize(img);
        } finally {
            URL.revokeObjectURL(objUrl);
        }
    } catch {
        return null;
    }
}

function drawQrCodeGraphic(doc: jsPDF, x: number, y: number, size: number, payloadText: string) {
    const qr = QRCode.create(payloadText, { errorCorrectionLevel: "M" });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const quietModules = 1.5;
    const cell = size / (count + quietModules * 2);
    const originX = x + quietModules * cell;
    const originY = y + quietModules * cell;

    doc.setFillColor(255, 255, 255);
    doc.rect(x, y, size, size, "F");
    doc.setFillColor(0, 0, 0);
    for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
            if (data[r * count + c]) {
                doc.rect(originX + c * cell, originY + r * cell, cell + 0.03, cell + 0.03, "F");
            }
        }
    }
}

function drawPageFrame(doc: jsPDF, primary: Rgb) {
    // Decorative frame with clean white corner knockouts so all 4 black fiducials have crisp 360-deg halos
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.45);
    doc.line(20, 6, 190, 6);
    doc.line(20, 291, 190, 291);
    doc.line(6, 20, 6, 277);
    doc.line(204, 20, 204, 277);

    // 4 solid 7x7mm black corner fiducial alignment blocks centered at canonical (12,12), (198,12), (12,285), (198,285)
    doc.setFillColor(0, 0, 0);
    doc.rect(8.5, 8.5, 7, 7, "F");
    doc.rect(194.5, 8.5, 7, 7, "F");
    doc.rect(8.5, 281.5, 7, 7, "F");
    doc.rect(194.5, 281.5, 7, 7, "F");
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
    doc.setDrawColor(...mixWithWhite(primary, 0.35));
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
            const clipped = slogan.length > 48 ? `${slogan.slice(0, 45)}...` : slogan;
            doc.text(`• ${clipped}`, 23 + nameWidth, 285.5);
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
    doc.rect(18, y, 174, 7.0, "F");
    doc.setFillColor(...secondary);
    doc.rect(18, y + 6.2, 174, 0.9, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...primaryFg);
    doc.text(
        continuationLabel
            ? `OMR ANSWER RESPONSE GRID (${continuationLabel})`
            : `OMR ANSWER RESPONSE GRID (${totalQuestions} QUESTIONS)`,
        21,
        y + 4.5
    );

    const badgeText = isMultiSelect ? "MULTI-SELECT ALLOWED" : "SHADE ONE OPTION";
    doc.setFontSize(6.6);
    const badgeW = doc.getTextWidth(badgeText) + 5;
    doc.setFillColor(...secondary);
    doc.roundedRect(189.5 - badgeW, y + 1.2, badgeW, 4.2, 0.8, 0.8, "F");
    doc.setTextColor(...secondaryFg);
    doc.text(badgeText, 189.5 - badgeW / 2, y + 4.0, { align: "center" });

    return y + 9.5;
}

function renderSingleSheet(
    doc: jsPDF,
    input: OmrSheetPdfInput,
    logoImage: LoadedLogoImage | null,
    isFirst: boolean
) {
    const { exam, schoolName, schoolInfo, candidate } = input;
    const primary = hexToRgb(normalizeHex(schoolInfo.themePrimary, "#141f52"));
    const secondary = hexToRgb(normalizeHex(schoolInfo.themeSecondary, "#FFD700"));
    const primaryFg = contrastRgb(primary);
    const secondaryFg = contrastRgb(secondary);

    const totalQuestions = clampOmrQuestionCount(exam.totalQuestions);
    const options = exam.optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
    const questions = Array.from({ length: totalQuestions }, (_, i) => i + 1);

    if (!isFirst) doc.addPage();
    drawPageFrame(doc, primary);

    doc.setFillColor(...primary);
    doc.rect(18, 10, 128, 2.2, "F");
    doc.setFillColor(...secondary);
    doc.rect(146, 10, 46, 2.2, "F");

    // Pre-measure compact school header (Exam Title moved into Metadata Strip)
    const textX = 41.5;
    const maxTitleW = 101;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    const schoolNameLines = doc.splitTextToSize(schoolName.toUpperCase(), maxTitleW).slice(0, 2);

    const contactParts = [
        schoolInfo.address,
        schoolInfo.phone ? `Tel: ${schoolInfo.phone}` : "",
        schoolInfo.email ? `Email: ${schoolInfo.email}` : "",
    ].filter(Boolean);
    const contactLine = contactParts.join("  •  ");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    const contactLines = contactLine ? doc.splitTextToSize(contactLine, maxTitleW).slice(0, 2) : [];

    const computedH =
        10.5 +
        schoolNameLines.length * 4.5 +
        (schoolInfo.slogan ? 4.0 : 0) +
        (contactLines.length > 0 ? contactLines.length * 3.0 + 1.0 : 0) +
        2.0;
    const headerTop = 13.5;
    const headerH = Math.min(42, Math.max(27, computedH));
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

    // Logo box
    const logoBoxX = 20.5;
    const logoBoxY = headerTop + (headerH - 18) / 2;
    const logoBoxS = 18;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...secondary);
    doc.setLineWidth(0.6);
    doc.roundedRect(logoBoxX, logoBoxY, logoBoxS, logoBoxS, 1.5, 1.5, "FD");

    if (logoImage) {
        const maxSide = logoBoxS - 2.8;
        const aspect = logoImage.width / logoImage.height;
        const drawW = aspect >= 1 ? maxSide : maxSide * aspect;
        const drawH = aspect >= 1 ? maxSide / aspect : maxSide;
        doc.addImage(
            logoImage.dataUrl,
            "PNG",
            logoBoxX + (logoBoxS - drawW) / 2,
            logoBoxY + (logoBoxS - drawH) / 2,
            drawW,
            drawH
        );
    } else {
        const initials = (schoolName || "OMR")
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() || "")
            .join("");
        doc.setFillColor(...primary);
        doc.roundedRect(logoBoxX + 0.8, logoBoxY + 0.8, logoBoxS - 1.6, logoBoxS - 1.6, 1.2, 1.2, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        doc.setTextColor(...primaryFg);
        doc.text(initials || "OMR", logoBoxX + logoBoxS / 2, logoBoxY + logoBoxS / 2 + 1.5, {
            align: "center",
        });
    }

    let cursorY = headerTop + 3.2;
    const pillText = candidate
        ? "GENALPHA OMR • AUTOMATIC SHEET"
        : "GENALPHA OMR • MANUAL SHEET";
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.2);
    const pillW = doc.getTextWidth(pillText) + 4;
    doc.setFillColor(...secondary);
    doc.roundedRect(textX, cursorY, pillW, 4.2, 0.7, 0.7, "F");
    doc.setTextColor(...secondaryFg);
    doc.text(pillText, textX + 2, cursorY + 2.95);
    cursorY += 8.2;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(...primary);
    doc.text(schoolNameLines, textX, cursorY);
    cursorY += schoolNameLines.length * 4.5;

    if (schoolInfo.slogan) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(7.2);
        doc.setTextColor(51, 65, 85);
        const clippedSlogan =
            schoolInfo.slogan.length > 62
                ? `${schoolInfo.slogan.slice(0, 59)}...`
                : schoolInfo.slogan;
        doc.text(`"${clippedSlogan}"`, textX, cursorY);
        cursorY += 3.9;
    }

    if (contactLines.length > 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.5);
        doc.setTextColor(71, 85, 105);
        doc.text(contactLines, textX, cursorY);
    }

    // Header right: Clean Exam Summary Card (NO tiny far-away corner QR)
    const summaryX = 147;
    const summaryY = headerTop + Math.max(1.8, (headerH - 23.0) / 2);
    const summaryW = 42.5;
    const summaryH = 23.0;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.5);
    doc.roundedRect(summaryX, summaryY, summaryW, summaryH, 1.4, 1.4, "FD");
    doc.setFillColor(...primary);
    doc.rect(summaryX, summaryY, summaryW, 5.6, "F");
    doc.setFillColor(...secondary);
    doc.rect(summaryX, summaryY + 5.1, summaryW, 0.75, "F");
    doc.setFont("courier", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(...primaryFg);
    doc.text(exam.examCode, summaryX + summaryW / 2, summaryY + 3.9, { align: "center" });

    const statCols: Array<[string, string]> = [
        ["QUESTIONS", String(totalQuestions)],
        ["OPTIONS", String(exam.optionsCount)],
        ["MARKS", String(exam.totalMarks)],
    ];
    const statW = summaryW / 3;
    statCols.forEach(([lbl, val], idx) => {
        const cx = summaryX + statW * (idx + 0.5);
        if (idx > 0) {
            doc.setDrawColor(226, 232, 240);
            doc.setLineWidth(0.25);
            doc.line(summaryX + statW * idx, summaryY + 7.2, summaryX + statW * idx, summaryY + 16.5);
        }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(4.8);
        doc.setTextColor(100, 116, 139);
        doc.text(lbl, cx, summaryY + 10.0, { align: "center" });
        doc.setFont("courier", "bold");
        doc.setFontSize(9.2);
        doc.setTextColor(...primary);
        doc.text(val, cx, summaryY + 15.0, { align: "center" });
    });

    doc.setFillColor(...mixWithWhite(primary, 0.1));
    doc.roundedRect(summaryX + 3.5, summaryY + 17.5, summaryW - 7.0, 4.2, 0.8, 0.8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.3);
    doc.setTextColor(...primary);
    doc.text(
        candidate ? "AUTO QR MARKING" : "MANUAL MARKING",
        summaryX + summaryW / 2,
        summaryY + 20.4,
        { align: "center" }
    );

    // 5-Column Metadata Strip (Exam Title + Subject + Session + Term + Time Allowed in minutes only)
    const metaY = sheetGeo.metaYMm;
    const metaH = 8.0;
    const classLabel = `${exam.class?.name || ""}${exam.classArm?.name ? ` ${exam.classArm.name}` : ""}`.trim();
    const examTitleMeta = classLabel ? `${exam.title} (${classLabel})` : exam.title;
    const subjectLabel = exam.subject?.name
        ? `${exam.subject.name}${exam.subject.code ? ` (${exam.subject.code})` : ""}`
        : "General Subject";

    doc.setFillColor(...mixWithWhite(primary, 0.04));
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.35);
    doc.rect(18, metaY, 174, metaH, "FD");

    const metaColumns: Array<{ label: string; val: string; width: number }> = [
        { label: "EXAM TITLE", val: examTitleMeta, width: 48 },
        { label: "EXAM SUBJECT", val: subjectLabel, width: 40 },
        { label: "ACADEMIC SESSION", val: (exam.sessionName || "").trim() || "Current Session", width: 30 },
        { label: "TERM", val: (exam.termName || "").trim() || "First Term", width: 28 },
        { label: "TIME ALLOWED", val: formatDuration(exam.durationMinutes), width: 28 },
    ];
    let metaCursorX = 18;
    metaColumns.forEach((col, idx) => {
        if (idx > 0) {
            doc.setDrawColor(...mixWithWhite(primary, 0.35));
            doc.setLineWidth(0.25);
            doc.line(metaCursorX, metaY, metaCursorX, metaY + metaH);
        }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.1);
        doc.setTextColor(...primary);
        doc.text(col.label, metaCursorX + 2.2, metaY + 2.9);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.9);
        doc.setTextColor(15, 23, 42);
        const clipped = doc.splitTextToSize(col.val, col.width - 4.0)[0] || col.val;
        doc.text(clipped, metaCursorX + 2.2, metaY + 6.4);
        metaCursorX += col.width;
    });

    // 3-Column Info & Unified Center QR Band
    const infoY = sheetGeo.infoYMm;
    const infoH = sheetGeo.infoHeightMm;

    // Left Card: Candidate Identification (Sign prompt removed!)
    const candX = 18;
    const candW = 65.5;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.35);
    doc.rect(candX, infoY, candW, infoH, "FD");
    doc.setFillColor(...mixWithWhite(primary, 0.11));
    doc.rect(candX, infoY, candW, 6.2, "F");
    doc.setDrawColor(...mixWithWhite(primary, 0.28));
    doc.line(candX, infoY + 6.2, candX + candW, infoY + 6.2);
    doc.setFillColor(...secondary);
    doc.circle(candX + 3.4, infoY + 3.1, 1.0, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.8);
    doc.setTextColor(...primary);
    doc.text("CANDIDATE IDENTIFICATION", candX + 5.8, infoY + 4.1);

    if (candidate) {
        const leftMaxW = candW - 6.0;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.8);
        doc.setTextColor(100, 116, 139);
        doc.text("CANDIDATE NAME", candX + 3.0, infoY + 11.2);
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        const nameLines = doc
            .splitTextToSize((candidate.fullName || "").toUpperCase(), leftMaxW)
            .slice(0, 2);
        doc.text(nameLines, candX + 3.0, infoY + 15.2);

        const afterNameY = infoY + 15.2 + nameLines.length * 3.8 + 1.2;
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.22);
        doc.line(candX + 3.0, afterNameY, candX + candW - 3.0, afterNameY);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.8);
        doc.setTextColor(100, 116, 139);
        doc.text("ADMISSION / EXAM ID", candX + 3.0, Math.max(infoY + 23.8, afterNameY + 4.0));
        doc.setFont("courier", "bold");
        doc.setFontSize(8.8);
        doc.setTextColor(...primary);
        doc.text(candidate.admissionNumber, candX + 3.0, Math.max(infoY + 28.0, afterNameY + 8.0));

        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.6);
        doc.setTextColor(100, 116, 139);
        doc.text("SHEET CODE", candX + 3.0, infoY + 33.4);
        doc.setFont("courier", "bold");
        doc.setFontSize(6.6);
        doc.setTextColor(51, 65, 85);
        doc.text(`${exam.examCode} • ${candidate.barcode}`, candX + 3.0, infoY + 36.8);
    } else {
        ["FULL NAME:", "EXAM / ADM NO.:"].forEach((label, idx) => {
            const lineY = infoY + 15.5 + idx * 10.5;
            doc.setFont("helvetica", "bold");
            doc.setFontSize(6.4);
            doc.setTextColor(51, 65, 85);
            doc.text(label, candX + 3.0, lineY);
            doc.setDrawColor(...primary);
            doc.setLineWidth(0.32);
            doc.line(candX + 3.0, lineY + 4.6, candX + candW - 3.0, lineY + 4.6);
        });
        doc.setFont("courier", "bold");
        doc.setFontSize(6.5);
        doc.setTextColor(...primary);
        doc.text(`SHEET CODE: ${exam.examCode}`, candX + 3.0, infoY + 36.6);
    }

    // Center Hero Anchor: Single 31mm Unified Master QR
    const qrCardX = 86.0;
    const qrCardW = 38.0;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.55);
    doc.roundedRect(qrCardX, infoY, qrCardW, infoH, 1.4, 1.4, "FD");

    const unifiedQrPayload = encodeOmrUnifiedQrPayload({
        examId: exam.id,
        examCode: exam.examCode,
        markingMode: candidate ? "AUTOMATIC" : normalizeMarkingMode(exam.markingMode),
        totalQuestions,
        optionsCount: options.length,
        gridStartYPage1Mm: sheetGeo.gridStartYPage1Mm,
        studentBarcode: candidate?.barcode,
        studentIdentifier: candidate?.admissionNumber,
    });
    const qrBox = sheetGeo.unifiedQrBoxMm || { x: 89.5, y: infoY + 1.8, w: 31.0, h: 31.0 };
    drawQrCodeGraphic(doc, qrBox.x, qrBox.y, qrBox.w, unifiedQrPayload);

    doc.setFillColor(...primary);
    doc.roundedRect(qrCardX + 1.6, infoY + 33.4, qrCardW - 3.2, 4.9, 0.8, 0.8, "F");
    doc.setFont("courier", "bold");
    doc.setFontSize(5.5);
    doc.setTextColor(...primaryFg);
    doc.text(
        candidate ? "UNIFIED EXAM & STUDENT QR" : "UNIFIED EXAM SHEET QR",
        qrCardX + qrCardW / 2,
        infoY + 36.55,
        { align: "center" }
    );

    // Right Card: Shading Instructions + Visual Shading Guide
    const shadeX = 126.5;
    const shadeW = 65.5;
    doc.setFillColor(...mixWithWhite(secondary, 0.11));
    doc.setDrawColor(...primary);
    doc.setLineWidth(0.35);
    doc.rect(shadeX, infoY, shadeW, infoH, "FD");
    doc.setFillColor(...secondary);
    doc.rect(shadeX, infoY, 1.3, infoH, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.9);
    doc.setTextColor(...primary);
    doc.text("SHADING INSTRUCTIONS:", shadeX + 3.2, infoY + 4.8);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(5.8);
    doc.setTextColor(51, 65, 85);
    [
        "1. Use HB Pencil or dark pen to shade fully.",
        "2. Erase cleanly before changing an answer.",
        "3. Keep the 4 corner boxes & center QR clean.",
    ].forEach((rule, idx) => doc.text(rule, shadeX + 3.2, infoY + 8.8 + idx * 3.5));

    const guideX = shadeX + 2.8;
    const guideY = infoY + 20.4;
    const guideW = shadeW - 4.8;
    const guideH = 17.2;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...mixWithWhite(primary, 0.35));
    doc.setLineWidth(0.3);
    doc.roundedRect(guideX, guideY, guideW, guideH, 0.9, 0.9, "FD");

    const correctColW = 17.5;
    const wrongColW = guideW - correctColW;
    doc.setFillColor(236, 253, 245);
    doc.rect(guideX + wrongColW, guideY + 0.2, correctColW - 0.2, guideH - 0.4, "F");
    doc.setDrawColor(203, 213, 225);
    doc.line(guideX + wrongColW, guideY, guideX + wrongColW, guideY + guideH);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.2);
    doc.setTextColor(190, 18, 60);
    doc.text("X  WRONG SHADING", guideX + 1.8, guideY + 3.2);

    const badExamples = ["Tick", "Cross", "Partial", "Messy"] as const;
    const slotW = wrongColW / 4;
    const cxStart = guideX + slotW / 2;
    const cy = guideY + 8.8;
    const br = 2.2;

    badExamples.forEach((label, idx) => {
        const cx = cxStart + idx * slotW;
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(0.35);
        doc.circle(cx, cy, br, "FD");
        doc.setDrawColor(15, 23, 42);
        doc.setFillColor(15, 23, 42);
        doc.setLineWidth(0.48);
        if (label === "Tick") {
            doc.line(cx - 1.3, cy + 0.2, cx - 0.2, cy + 1.3);
            doc.line(cx - 0.2, cy + 1.3, cx + 1.9, cy - 1.7);
        } else if (label === "Cross") {
            doc.line(cx - 1.25, cy - 1.25, cx + 1.25, cy + 1.25);
            doc.line(cx + 1.25, cy - 1.25, cx - 1.25, cy + 1.25);
        } else if (label === "Partial") {
            doc.circle(cx, cy, 0.9, "F");
        } else {
            doc.setLineWidth(0.4);
            doc.line(cx - 2.4, cy - 0.9, cx + 2.1, cy - 1.4);
            doc.line(cx + 2.1, cy - 1.4, cx - 1.7, cy + 0.5);
            doc.line(cx - 1.7, cy + 0.5, cx + 2.4, cy + 0.2);
            doc.line(cx + 2.4, cy + 0.2, cx - 1.6, cy + 1.9);
        }
        doc.setFont("helvetica", "bold");
        doc.setFontSize(5.0);
        doc.setTextColor(71, 85, 105);
        doc.text(label, cx, guideY + 14.9, { align: "center" });
    });

    const corrCenterX = guideX + wrongColW + correctColW / 2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.2);
    doc.setTextColor(4, 120, 87);
    doc.text("OK  CORRECT", corrCenterX, guideY + 3.2, { align: "center" });
    doc.setFillColor(15, 23, 42);
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.35);
    doc.circle(corrCenterX, cy, br, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.1);
    doc.setTextColor(6, 95, 70);
    doc.text("Solid Fill", corrCenterX, guideY + 14.9, { align: "center" });

    // OMR Bubble Grid (Pure White Background — no striped design!)
    const gridStartYPage1 = drawAnswerGridBar(
        doc,
        infoY + infoH + 3.2,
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
    const contStartY = 30.0;
    const availHCont = Math.max(20, footerLimitY - contStartY);
    const contCap = computeOmrPdfPageCapacity(availHCont, effectiveMinPitch);

    const pageSlices: Array<{ startIdx: number; endIdx: number }> = [
        { startIdx: 0, endIdx: Math.min(totalQuestions, page1Cap) },
    ];
    let cursor = page1Cap;
    while (cursor < totalQuestions) {
        const endIdx = Math.min(totalQuestions, cursor + contCap);
        pageSlices.push({ startIdx: cursor, endIdx });
        cursor = endIdx;
    }

    const drawRows = (startIdx: number, endIdx: number, startY: number, availH: number) => {
        const slice = questions.slice(startIdx, endIdx);
        if (slice.length === 0) return;
        const {
            columns,
            rows,
            colWidth,
            colGap,
            rowPitch,
            bubbleRadius,
            bubbleStep,
            firstBubbleOffsetFromCellLeft,
            qNumberOffsetX,
            qFontSize,
            optFontSize,
        } = computeOmrPdfGridLayout(slice.length, 174, availH, options.length, effectiveMinPitch);
        const cyOffset = rowPitch * 0.48;
        const qBase = cyOffset + qFontSize * 0.125;
        const optBase = optFontSize * 0.125;
        const safeRows = Math.max(1, rows || Math.ceil(slice.length / Math.max(1, columns)));

        for (let i = 0; i < slice.length; i++) {
            const qNum = slice[i]!;
            const colIndex = Math.floor(i / safeRows);
            const rowIndex = i % safeRows;
            const cellX = 18 + colIndex * (colWidth + colGap);
            const cellY = startY + rowIndex * rowPitch;

            // Plain white background with crisp row divider (no alternating stripes)
            doc.setDrawColor(...mixWithWhite(primary, 0.22));
            doc.setLineWidth(0.2);
            doc.line(cellX, cellY + rowPitch - 0.3, cellX + colWidth, cellY + rowPitch - 0.3);
            doc.setFont("courier", "bold");
            doc.setFontSize(qFontSize);
            doc.setTextColor(...primary);
            doc.text(`${qNum}.`, cellX + qNumberOffsetX, cellY + qBase);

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
                doc.text(opt, bx, cyRow + optBase, { align: "center" });
            });
        }
    };

    const p1 = pageSlices[0]!;
    drawRows(p1.startIdx, p1.endIdx, gridStartYPage1, availHPage1);
    drawFooter(doc, schoolName, schoolInfo.slogan, exam.examCode, 1, pageSlices.length, primary, secondary, candidate);

    for (let idx = 1; idx < pageSlices.length; idx++) {
        const s = pageSlices[idx]!;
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
        const startY = drawAnswerGridBar(
            doc,
            20,
            totalQuestions,
            exam.scoringType === "MULTI_SELECT",
            primary,
            primaryFg,
            secondary,
            secondaryFg,
            `Q${questions[s.startIdx]}–Q${questions[s.endIdx - 1]}`
        );
        drawRows(s.startIdx, s.endIdx, startY, Math.max(20, footerLimitY - startY));
        drawFooter(doc, schoolName, schoolInfo.slogan, exam.examCode, idx + 1, pageSlices.length, primary, secondary, candidate);
    }
}

export async function generateOmrSheetPdfBlob(
    baseInput: Omit<OmrSheetPdfInput, "candidate">,
    candidates?: OmrSheetCandidate[] | null
): Promise<{ blob: Blob; fileName: string }> {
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

    const list = candidates && candidates.length > 0 ? candidates : null;
    if (!list) {
        renderSingleSheet(doc, baseInput, logoImage, true);
    } else {
        list.forEach((cand, idx) => {
            renderSingleSheet(doc, { ...baseInput, candidate: cand }, logoImage, idx === 0);
        });
    }

    const safeCode = (baseInput.exam.examCode || "OMR").replace(/[^a-zA-Z0-9._-]+/g, "_");
    const fileName = list
        ? `${safeCode}-Student-Sheets.pdf`
        : `${safeCode}-OMR-Bubble-Sheet.pdf`;
    const blob = doc.output("blob");
    return { blob, fileName };
}
