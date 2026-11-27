export type AnswerKeySampleFormat = "xlsx" | "txt" | "docx" | "csv";

export function normalizeValidOptions(optionsCount: number): string[] {
    return optionsCount === 5 ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
}

/**
 * Parses question->answer mappings from plain text (extracted from .txt, .csv, .docx, or .doc).
 */
export function parseAnswerKeyFromText(
    rawText: string,
    totalQuestions: number,
    validOptions: string[]
): Record<string, string[]> {
    const validSet = new Set(validOptions.map((o) => o.toUpperCase()));
    const parsed: Record<string, string[]> = {};

    const lines = rawText
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith("#") && !l.startsWith("//"));

    // Pass 1: Look for explicit question-number + answer pairs (e.g. "1. A", "1: B", "Q1 - C", "1\tA", "1, A", "Question 1 = D")
    const pairRegex =
        /(?:^|[\s,;|\t])(?:q(?:uestion)?\s*(?:no\.?|number|#)?\s*)?(\d{1,3})\s*(?:[.):=\-\t,|/]+|\s+)\s*([A-Ea-e](?:\s*[,/]\s*[A-Ea-e])*)(?=$|[\s,;|\t])/g;

    for (const line of lines) {
        if (
            /^(?:s\/?n|no\.?|q(?:uestion)?(?:\s*no\.?)?)\s*[\t,;|:\-\s]+\s*(?:ans(?:wer)?s?|option|key|correct)/i.test(
                line
            )
        ) {
            continue;
        }
        let match: RegExpExecArray | null;
        pairRegex.lastIndex = 0;
        while ((match = pairRegex.exec(line)) !== null) {
            const qNum = Number(match[1]);
            if (qNum >= 1 && qNum <= totalQuestions) {
                const rawOpts = (match[2] || "")
                    .split(/[,/\s]+/)
                    .map((s) => s.trim().toUpperCase())
                    .filter((s) => validSet.has(s));
                if (rawOpts.length > 0) {
                    parsed[String(qNum)] = Array.from(new Set(rawOpts));
                }
            }
        }
    }

    // Pass 2: Fallback if the file only lists sequential options line-by-line (e.g. "A\nB\nC...")
    if (Object.keys(parsed).length === 0) {
        let qIndex = 1;
        for (const line of lines) {
            if (qIndex > totalQuestions) break;
            const cleaned = line.trim().toUpperCase();
            if (validSet.has(cleaned)) {
                parsed[String(qIndex)] = [cleaned];
                qIndex++;
            }
        }
    }

    return parsed;
}

/**
 * Generates a downloadable sample Answer Key template in .xlsx, .csv, .txt, or .docx format.
 */
export async function generateAnswerKeySampleFile(input: {
    title: string;
    examCode: string;
    className?: string | null;
    subjectName?: string | null;
    totalQuestions: number;
    optionsCount: number;
    format: AnswerKeySampleFormat;
}): Promise<{ fileName: string; mimeType: string; base64: string }> {
    const totalQuestions = Number(input.totalQuestions) || 50;
    const validOptions = normalizeValidOptions(input.optionsCount);
    const safeCode = (input.examCode || "OMR-EXAM").replace(/[^a-zA-Z0-9_-]/g, "_");

    if (input.format === "csv") {
        const rows = [
            "Question,Answer",
            ...Array.from({ length: totalQuestions }, (_, idx) => {
                const qNum = idx + 1;
                const sampleOpt = validOptions[idx % validOptions.length];
                return `${qNum},${sampleOpt}`;
            }),
            "",
        ];
        return {
            fileName: `${safeCode}-answer-key-sample.csv`,
            mimeType: "text/csv;charset=utf-8",
            base64: Buffer.from(rows.join("\r\n"), "utf-8").toString("base64"),
        };
    }

    if (input.format === "txt") {
        const headerLines = [
            `# GenAlpha OMR — Official Answer Key Template (.txt)`,
            `# Examination: ${input.title} (${input.examCode})`,
            `# Class: ${input.className || "N/A"} | Subject: ${input.subjectName || "N/A"}`,
            `# Total Questions: ${totalQuestions} | Valid Options: ${validOptions.join(", ")}`,
            `# Instructions: Replace the sample option letter next to each question number below, then upload.`,
            `# Supported formats: "1. A", "1: A", "1 - A", "1, A", or "1 A"`,
            ``,
        ];
        const bodyLines = Array.from({ length: totalQuestions }, (_, idx) => {
            const qNum = idx + 1;
            const sampleOpt = validOptions[idx % validOptions.length];
            return `${qNum}. ${sampleOpt}`;
        });
        const txtContent = [...headerLines, ...bodyLines, ""].join("\r\n");
        return {
            fileName: `${safeCode}-answer-key-sample.txt`,
            mimeType: "text/plain;charset=utf-8",
            base64: Buffer.from(txtContent, "utf-8").toString("base64"),
        };
    }

    if (input.format === "xlsx") {
        const xlsxMod: any = await import("xlsx");
        const XLSX = xlsxMod?.utils ? xlsxMod : xlsxMod?.default;
        const rows = Array.from({ length: totalQuestions }, (_, idx) => ({
            Question: idx + 1,
            Answer: validOptions[idx % validOptions.length],
        }));
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(rows);
        ws["!cols"] = [{ wch: 14 }, { wch: 14 }];
        XLSX.utils.book_append_sheet(wb, ws, "AnswerKey");
        const xbuf: Buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
        return {
            fileName: `${safeCode}-answer-key-sample.xlsx`,
            mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            base64: Buffer.from(xbuf).toString("base64"),
        };
    }

    if (input.format === "docx") {
        const docxMod: any = await import("docx");
        const {
            Document,
            Packer,
            Paragraph,
            TextRun,
            Table,
            TableRow,
            TableCell,
            WidthType,
        } = docxMod?.Document ? docxMod : docxMod?.default;

        const tableRows = [
            new TableRow({
                children: [
                    new TableCell({
                        width: { size: 30, type: WidthType.PERCENTAGE },
                        children: [
                            new Paragraph({
                                children: [new TextRun({ text: "Question", bold: true })],
                            }),
                        ],
                    }),
                    new TableCell({
                        width: { size: 70, type: WidthType.PERCENTAGE },
                        children: [
                            new Paragraph({
                                children: [new TextRun({ text: "Answer", bold: true })],
                            }),
                        ],
                    }),
                ],
            }),
            ...Array.from({ length: totalQuestions }, (_, idx) => {
                const qNum = idx + 1;
                const sampleOpt = validOptions[idx % validOptions.length];
                return new TableRow({
                    children: [
                        new TableCell({
                            children: [
                                new Paragraph({
                                    children: [new TextRun(String(qNum))],
                                }),
                            ],
                        }),
                        new TableCell({
                            children: [
                                new Paragraph({
                                    children: [new TextRun(sampleOpt)],
                                }),
                            ],
                        }),
                    ],
                });
            }),
        ];

        const doc = new Document({
            sections: [
                {
                    children: [
                        new Paragraph({
                            children: [
                                new TextRun({
                                    text: `GenAlpha OMR — Answer Key Template`,
                                    bold: true,
                                    size: 28,
                                }),
                            ],
                        }),
                        new Paragraph({
                            children: [
                                new TextRun({
                                    text: `${input.title} (${input.examCode}) • ${totalQuestions} Questions (${validOptions.join("/")})`,
                                    size: 20,
                                }),
                            ],
                        }),
                        new Paragraph({
                            children: [
                                new TextRun({
                                    text: `Fill in the Answer column in the table below with valid option letters (${validOptions.join("/")}) and upload this document.`,
                                    italics: true,
                                    size: 18,
                                }),
                            ],
                        }),
                        new Table({
                            width: { size: 100, type: WidthType.PERCENTAGE },
                            rows: tableRows,
                        }),
                    ],
                },
            ],
        });

        const dbuf: Buffer = await Packer.toBuffer(doc);
        return {
            fileName: `${safeCode}-answer-key-sample.docx`,
            mimeType:
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            base64: Buffer.from(dbuf).toString("base64"),
        };
    }

    throw new Error("Unsupported sample format requested.");
}

/**
 * Parses an uploaded answer key buffer (.xlsx, .xls, .docx, .doc, .txt, .csv).
 */
export async function parseAnswerKeyUploadBuffer(input: {
    fileName: string;
    buffer: Buffer;
    totalQuestions: number;
    optionsCount: number;
}): Promise<{
    answerKey: Record<string, string[]>;
    matchedCount: number;
    totalQuestions: number;
    missingQuestions: number[];
}> {
    const totalQuestions = Number(input.totalQuestions) || 50;
    const validOptions = normalizeValidOptions(input.optionsCount);
    const validSet = new Set(validOptions);
    const lowerName = (input.fileName || "").toLowerCase();
    const { buffer } = input;

    let parsedKey: Record<string, string[]> = {};

    if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
        const xlsxMod: any = await import("xlsx");
        const XLSX = xlsxMod?.utils ? xlsxMod : xlsxMod?.default;
        const wb = XLSX.read(buffer, { type: "buffer" });
        const firstSheetName = wb.SheetNames?.[0];
        if (!firstSheetName) {
            throw new Error("The uploaded Excel workbook contains no sheets.");
        }
        const sheet = wb.Sheets[firstSheetName];
        const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });

        const textLines: string[] = [];
        let sequentialCandidateIndex = 1;
        const sequentialFallback: Record<string, string[]> = {};

        for (const row of rows) {
            const cells = (row || [])
                .map((c) => String(c ?? "").trim())
                .filter((c) => c.length > 0);
            if (cells.length === 0) continue;

            if (cells.length >= 2) {
                let matchedInRow = false;
                for (let i = 0; i + 1 < cells.length; i += 2) {
                    const cellLeft = cells[i] || "";
                    const cellRight = cells[i + 1] || "";
                    const c1 = cellLeft
                        .replace(/^(?:q(?:uestion)?\s*#?\s*)/i, "")
                        .replace(/[.):\-]+$/, "")
                        .trim();
                    const qNum = Number(c1);
                    const rawAns = cellRight
                        .replace(/^(?:option|ans(?:wer)?)\s*/i, "")
                        .split(/[,/\s]+/)
                        .map((s) => s.trim().toUpperCase())
                        .filter((s) => validSet.has(s));

                    if (
                        Number.isInteger(qNum) &&
                        qNum >= 1 &&
                        qNum <= totalQuestions &&
                        rawAns.length > 0
                    ) {
                        parsedKey[String(qNum)] = Array.from(new Set(rawAns));
                        matchedInRow = true;
                    } else {
                        textLines.push(`${cellLeft} ${cellRight}`);
                    }
                }

                if (!matchedInRow && cells.length >= 3) {
                    const qCandidate = (cells[0] || "")
                        .replace(/^(?:q(?:uestion)?\s*#?\s*)/i, "")
                        .replace(/[.):\-]+$/, "")
                        .trim();
                    const qNum = Number(qCandidate);
                    if (Number.isInteger(qNum) && qNum >= 1 && qNum <= totalQuestions) {
                        for (let j = cells.length - 1; j >= 1; j--) {
                            const tokens = (cells[j] || "")
                                .replace(/^(?:option|ans(?:wer)?)\s*/i, "")
                                .split(/[,/\s]+/)
                                .map((s) => s.trim().toUpperCase())
                                .filter(Boolean);
                            if (tokens.length > 0 && tokens.every((t) => validSet.has(t))) {
                                parsedKey[String(qNum)] = Array.from(new Set(tokens));
                                matchedInRow = true;
                                break;
                            }
                        }
                    }
                    if (!matchedInRow) {
                        textLines.push(cells.join(" "));
                    }
                }
            } else if (cells.length === 1) {
                const single = cells[0] || "";
                if (
                    validSet.has(single.toUpperCase()) &&
                    sequentialCandidateIndex <= totalQuestions
                ) {
                    sequentialFallback[String(sequentialCandidateIndex)] = [
                        single.toUpperCase(),
                    ];
                    sequentialCandidateIndex++;
                } else if (single) {
                    textLines.push(single);
                }
            }
        }

        if (Object.keys(parsedKey).length === 0 && textLines.length > 0) {
            parsedKey = parseAnswerKeyFromText(
                textLines.join("\n"),
                totalQuestions,
                validOptions
            );
        }
        if (
            Object.keys(parsedKey).length === 0 &&
            Object.keys(sequentialFallback).length > 0
        ) {
            parsedKey = sequentialFallback;
        }
    } else if (lowerName.endsWith(".docx") || lowerName.endsWith(".doc")) {
        let extractedText = "";
        const isZip =
            buffer.length >= 4 &&
            buffer[0] === 0x50 &&
            buffer[1] === 0x4b &&
            buffer[2] === 0x03 &&
            buffer[3] === 0x04;

        if (isZip) {
            const jszipMod: any = await import("jszip");
            const JSZip = jszipMod?.default ?? jszipMod;
            const zip = await JSZip.loadAsync(buffer);
            const docXmlFile = zip.file("word/document.xml");
            if (!docXmlFile) {
                throw new Error("Invalid .docx file (missing word/document.xml).");
            }
            const xml = await docXmlFile.async("string");
            extractedText = xml
                .replace(/<\/w:p>\s*<\/w:tc>/g, "\t")
                .replace(/<\/w:tc>/g, "\t")
                .replace(/<\/w:p>|<\/w:tr>|<w:br[^/>]*\/>/g, "\n")
                .replace(/<[^>]+>/g, "")
                .replace(/&amp;/g, "&")
                .replace(/&lt;/g, "<")
                .replace(/&gt;/g, ">")
                .replace(/&quot;/g, '"')
                .replace(/&apos;/g, "'");
        } else {
            const rawUtf8 = buffer.toString("utf-8");
            if (rawUtf8.trimStart().startsWith("{\\rtf")) {
                extractedText = rawUtf8
                    .replace(/\\cell\b/gi, "\t")
                    .replace(/\\(?:row|par|line)\b/gi, "\n")
                    .replace(/\\tab\b/gi, "\t")
                    .replace(/\\'[0-9a-fA-F]{2}/g, " ")
                    .replace(/\\[a-zA-Z]+-?\d*\s?/g, "")
                    .replace(/[{}]/g, "");
            } else {
                const utf8Printable = rawUtf8
                    .replace(/\x07/g, "\t")
                    .replace(/\r\n|\r/g, "\n")
                    .replace(/[^\x09\x0A\x20-\x7E]/g, "\n");
                const utf16Printable = buffer
                    .toString("utf16le")
                    .replace(/\x07/g, "\t")
                    .replace(/\r\n|\r/g, "\n")
                    .replace(/[^\x09\x0A\x20-\x7E]/g, "\n");
                extractedText = `${utf8Printable}\n${utf16Printable}`;
            }
        }

        parsedKey = parseAnswerKeyFromText(extractedText, totalQuestions, validOptions);
    } else if (lowerName.endsWith(".txt") || lowerName.endsWith(".csv")) {
        const rawText = buffer.toString("utf-8");
        parsedKey = parseAnswerKeyFromText(rawText, totalQuestions, validOptions);
    } else {
        throw new Error(
            "Unsupported file type. Please upload a .txt, .csv, .xlsx, .xls, .doc, or .docx file."
        );
    }

    const matchedCount = Object.keys(parsedKey).length;
    if (matchedCount === 0) {
        throw new Error(
            `Could not detect any valid question-answer pairs (Questions 1–${totalQuestions}, Options ${validOptions.join("/")}) in "${input.fileName}". Please check the sample template format.`
        );
    }

    const missingQuestions: number[] = [];
    for (let q = 1; q <= totalQuestions; q++) {
        const ansList = parsedKey[String(q)];
        if (!ansList || ansList.length === 0) {
            missingQuestions.push(q);
        }
    }

    return {
        answerKey: parsedKey,
        matchedCount,
        totalQuestions,
        missingQuestions,
    };
}

