export type MarkingMode = "MANUAL" | "AUTOMATIC";

export type AssignmentScope = "ASSIGNED_TO_YOU" | "OPEN_CAMPUS" | "ASSIGNED_TO_OTHER";

export interface RectMm {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface OmrSheetGeometrySpec {
    paperSize: "A4";
    pageWidthMm: number;
    pageHeightMm: number;
    singlePageGuaranteed: boolean;
    headerTopMm: number;
    headerHeightMm: number;
    metaYMm: number;
    infoYMm: number;
    infoHeightMm: number;
    gridLeftMm: number;
    gridAvailWidthMm: number;
    gridStartYPage1Mm: number;
    availHeightPage1Mm: number;
    footerLimitYMm: number;
    minRowPitchMm: number;
    fiducialSizeMm: number;
    fiducialsMm: {
        topLeft: { x: number; y: number };
        topRight: { x: number; y: number };
        bottomLeft: { x: number; y: number };
        bottomRight: { x: number; y: number };
    };
    barcodeBoxMm: RectMm;
    qrBoxMm: RectMm;
    unifiedQrBoxMm?: RectMm;
    layoutVersion?: number;
}

export interface OmrGradeRuleInput {
    minScore: number;
    maxScore: number;
    grade: string;
    remark?: string;
}

export interface OmrExamStudent {
    id: string;
    admissionNumber: string;
    fullName: string;
    sheetBarcode?: string;
}

export interface OmrExamPackage {
    id: string;
    examCode: string;
    title: string;
    status: string;
    markingMode?: MarkingMode | string;
    assignmentScope?: AssignmentScope;
    isAssignedToMe?: boolean;
    assignedExaminerId?: string | null;
    assignedExaminerName?: string | null;
    sessionName?: string | null;
    termName?: string | null;
    durationMinutes?: number;
    subjectName: string;
    subjectCode: string;
    className: string;
    classArmName: string | null;
    totalQuestions: number;
    optionsCount: number;
    totalMarks: number;
    passingScore: number;
    scoringType: string;
    negativeMarkValue: number;
    multipleBubbleRule: string;
    unansweredRule: string;
    answerKey: Record<string, string[]>;
    layoutConfig: Record<string, unknown> & {
        sheetGeometry?: OmrSheetGeometrySpec;
    };
    gradeRules?: OmrGradeRuleInput[];
    gradedSheetsCount: number;
    gradedStudentIdentifiers?: string[];
    rejectedScriptsCount?: number;
    gradingClosed?: boolean;
    packageVersion: number;
    packageHash: string;
    signature: string;
    students: OmrExamStudent[];
}

export interface GradedSheetResult {
    id: string;
    examId: string;
    examCode: string;
    examTitle: string;
    studentId?: string;
    studentIdentifier: string;
    studentName: string;
    sheetBarcode?: string;
    answers: Record<string, string[]>;
    extractedAnswers?: Record<string, string[]>;
    rawScore: number;
    totalMarks: number;
    maxScore?: number;
    percentage: number;
    grade?: string;
    correctCount: number;
    wrongCount: number;
    blankCount: number;
    invalidCount: number;
    confidence: number;
    flaggedForReview: boolean;
    flagReasons?: string[];
    scanMetadata?: Record<string, unknown>;
    previewImagePath?: string;
    synced: boolean;
    scannedAt: string;
}

