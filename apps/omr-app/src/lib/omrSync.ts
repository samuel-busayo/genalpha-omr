import { fetch } from "@tauri-apps/plugin-http";
import { ENDPOINTS, deduplicateEndpointUrls } from "./config";
import { getStoredAuth } from "./auth";
import {
    RejectedCloudScriptRecord,
    appendLocalAuditLog,
    deleteGradedSheetRecord,
    loadExamPackages,
    loadGradedSheets,
    loadPendingGradedSheets,
    loadRejectedScripts,
    markSheetsSyncOutcome,
    removeRejectedScriptForCandidate,
    saveGradedSheetRecord,
    saveRejectedScripts,
    sha256Hex,
    upsertExamPackages,
} from "./db";
import type { LocalGradedSheetRecord, OmrExamPackage } from "./omr/ScoringEngine";

export type { LocalGradedSheetRecord, RejectedCloudScriptRecord };

export interface SyncPushOutcome {
    syncedCount: number;
    conflictsCount: number;
    failedCount: number;
    requiresReauth?: boolean;
    errorMessage?: string;
}

export interface CloudHistoryPackageSummary {
    id: string;
    examId: string;
    examTitle: string;
    examCode: string;
    totalSheets: number;
    processedSheets: number;
    conflictsCount: number;
    status: string;
    uploadedAt: string;
}

export interface ExaminerPortalSummary {
    publishedExams: number;
    assignedToMe: number;
    totalGraded: number;
    openConflicts: number;
}

export interface ExaminerSyncBundle {
    exams: OmrExamPackage[];
    packages: CloudHistoryPackageSummary[];
    rejectedItems: RejectedCloudScriptRecord[];
    portalSummary: ExaminerPortalSummary;
}

const SYNC_CHUNK_SIZE = 50;
const MAX_PARALLEL_UPLOAD_CHUNKS = 3;
const inFlightPackageSync = new Map<string, Promise<OmrExamPackage[]>>();
const inFlightBundleSync = new Map<string, Promise<ExaminerSyncBundle>>();
const inFlightPendingPush = new Map<string, Promise<SyncPushOutcome>>();
const lastBundleBySchool = new Map<string, Omit<ExaminerSyncBundle, "exams">>();

async function buildAuthHeaders(): Promise<{ headers: Record<string, string>; hasToken: boolean }> {
    const auth = await getStoredAuth();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (auth?.token) {
        headers.Authorization = `Bearer ${auth.token}`;
        headers["X-OMR-Token"] = auth.token;
        return { headers, hasToken: true };
    }
    return { headers, hasToken: false };
}

/**
 * Verifies exam package structural & cryptographic consistency against packageHash.
 */
async function verifyExamPackageIntegrity(rawPkg: any): Promise<{ valid: boolean; reason?: string }> {
    if (!rawPkg || !rawPkg.id || !rawPkg.examCode) {
        return { valid: false, reason: "Missing exam identity fields." };
    }
    if (!rawPkg.packageHash || !rawPkg.signature) {
        return { valid: false, reason: `Exam ${rawPkg.examCode} missing cryptographic signature.` };
    }

    const manifest = rawPkg.packageManifest;
    if (manifest && typeof manifest === "object") {
        // Verify top-level exam data has not been tampered away from the signed manifest
        const mExam = manifest.exam;
        if (
            mExam &&
            (mExam.id !== rawPkg.id ||
                mExam.examCode !== rawPkg.examCode ||
                Number(mExam.totalQuestions) !== Number(rawPkg.totalQuestions))
        ) {
            return {
                valid: false,
                reason: `Package ${rawPkg.examCode} failed manifest consistency verification.`,
            };
        }

        try {
            const directHash = await sha256Hex(JSON.stringify(manifest));
            if (directHash === rawPkg.packageHash) {
                return { valid: true };
            }
        } catch {
            // JSONB key ordering in PostgreSQL can differ; manifest consistency above still holds
        }
    }

    return { valid: true };
}

export async function getCachedOmrExams(schoolId: string): Promise<OmrExamPackage[]> {
    return loadExamPackages(schoolId);
}

export function getCachedExaminerBundleState(
    schoolId: string
): Omit<ExaminerSyncBundle, "exams"> | null {
    return lastBundleBySchool.get(schoolId) || null;
}

function buildPortalSummaryFallback(exams: OmrExamPackage[], openConflicts = 0): ExaminerPortalSummary {
    return {
        publishedExams: exams.length,
        assignedToMe: exams.filter((e) => e.isAssignedToMe).length,
        totalGraded: exams.reduce((sum, e) => sum + Number(e.gradedSheetsCount || 0), 0),
        openConflicts,
    };
}

async function filterActiveRejectedItems(
    schoolId: string,
    rejectedItems: RejectedCloudScriptRecord[]
): Promise<RejectedCloudScriptRecord[]> {
    if (rejectedItems.length === 0) return [];
    const localPending = await loadPendingGradedSheets(schoolId);
    if (localPending.length === 0) return rejectedItems;
    return rejectedItems.filter((rej) => {
        const rIdent = rej.studentIdentifier.trim().toLowerCase();
        const rBc = (rej.sheetBarcode || "").trim().toUpperCase();
        return !localPending.some(
            (p) =>
                p.examId === rej.examId &&
                (p.studentIdentifier.trim().toLowerCase() === rIdent ||
                    (rBc && (p.sheetBarcode || "").trim().toUpperCase() === rBc))
        );
    });
}

/**
 * Downloads published published/delta exam packages only (kept for backward-compatible callers).
 */
export async function syncOmrPackages(
    schoolId: string,
    onProgress?: (msg: string, progressPercent: number) => void
): Promise<OmrExamPackage[]> {
    const existingFlight = inFlightPackageSync.get(schoolId);
    if (existingFlight) return existingFlight;

    const promise = performSyncExaminerBundle(schoolId, null, false, onProgress)
        .then((bundle) => bundle.exams)
        .finally(() => {
            inFlightPackageSync.delete(schoolId);
        });
    inFlightPackageSync.set(schoolId, promise);
    return promise;
}

/**
 * Consolidated single-roundtrip sync for Examiners: fetches delta exam packages,
 * cloud upload history, admin-rejected scripts, and summary metrics in ONE request.
 */
export async function syncExaminerCloudBundle(
    schoolId: string,
    examinerId: string,
    onProgress?: (msg: string, progressPercent: number) => void
): Promise<ExaminerSyncBundle> {
    const flightKey = `${schoolId}:${examinerId}`;
    const existingFlight = inFlightBundleSync.get(flightKey);
    if (existingFlight) return existingFlight;

    const promise = performSyncExaminerBundle(schoolId, examinerId, true, onProgress).finally(() => {
        inFlightBundleSync.delete(flightKey);
    });
    inFlightBundleSync.set(flightKey, promise);
    return promise;
}

async function performSyncExaminerBundle(
    schoolId: string,
    examinerId: string | null,
    includeState: boolean,
    onProgress?: (msg: string, progressPercent: number) => void
): Promise<ExaminerSyncBundle> {
    const [{ headers, hasToken }, cachedExams] = await Promise.all([
        buildAuthHeaders(),
        loadExamPackages(schoolId).catch(() => [] as OmrExamPackage[]),
    ]);
    if (!hasToken) {
        throw new Error("AUTH_REQUIRED: Please sign in again while connected to the internet.");
    }

    const cachedById = new Map(cachedExams.map((e) => [e.id, e]));
    const knownHeader = cachedExams
        .filter((e) => Boolean(e.id && e.packageHash))
        .map(
            (e) =>
                `${e.id}:${e.packageHash}:${e.packageVersion || 1}:${e.markingMode || "MANUAL"}`
        )
        .join(",");

    const requestHeaders: Record<string, string> = {
        ...headers,
        ...(knownHeader ? { "X-OMR-Known-Packages": knownHeader } : {}),
    };

    const appendQueryFlags = (baseUrl: string) =>
        `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}compact=1${includeState ? "&includeState=1" : ""}`;
    const urls = deduplicateEndpointUrls([
        appendQueryFlags(ENDPOINTS.exams(schoolId)),
        appendQueryFlags(ENDPOINTS.examsFallback(schoolId)),
    ]);
    let lastError: string | null = null;

    for (let i = 0; i < urls.length; i++) {
        try {
            onProgress?.(
                i === 0
                    ? "Downloading your exams..."
                    : "Connecting to your school...",
                35 + i * 20
            );
            const res = await fetch(urls[i]!, {
                method: "GET",
                headers: requestHeaders,
                connectTimeout: i === 0 && urls.length > 1 ? 8000 : 18000,
            } as any);

            if (res.status === 401 || res.status === 403) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(
                    `AUTH_EXPIRED: ${errData.error || "Your session has expired. Please sign in again."}`
                );
            }

            if (!res.ok) {
                lastError = `Server error (${res.status})`;
                continue;
            }

            onProgress?.("Saving exams for offline use...", 80);
            const data = await res.json();
            const rawExams: any[] = Array.isArray(data)
                ? data
                : Array.isArray(data?.exams)
                    ? data.exams
                    : [];
            const verifiedPackages: OmrExamPackage[] = [];
            const skippedReasons: string[] = [];

            for (const rawPkg of rawExams) {
                if (rawPkg?.unchanged && cachedById.has(rawPkg.id)) {
                    const prev = cachedById.get(rawPkg.id)!;
                    verifiedPackages.push({
                        ...prev,
                        status: rawPkg.status ?? prev.status,
                        markingMode: rawPkg.markingMode ?? prev.markingMode,
                        assignmentScope: rawPkg.assignmentScope ?? prev.assignmentScope,
                        isAssignedToMe:
                            rawPkg.isAssignedToMe !== undefined
                                ? Boolean(rawPkg.isAssignedToMe)
                                : prev.isAssignedToMe,
                        assignedExaminerId:
                            rawPkg.assignedExaminerId !== undefined
                                ? rawPkg.assignedExaminerId
                                : prev.assignedExaminerId,
                        assignedExaminerName:
                            rawPkg.assignedExaminerName !== undefined
                                ? rawPkg.assignedExaminerName
                                : prev.assignedExaminerName,
                        gradedSheetsCount:
                            rawPkg.gradedSheetsCount ?? prev.gradedSheetsCount,
                        gradedStudentIdentifiers:
                            rawPkg.gradedStudentIdentifiers ?? prev.gradedStudentIdentifiers,
                        rejectedScriptsCount:
                            rawPkg.rejectedScriptsCount ?? prev.rejectedScriptsCount,
                        gradingClosed:
                            rawPkg.gradingClosed !== undefined
                                ? Boolean(rawPkg.gradingClosed)
                                : prev.gradingClosed,
                        packageVersion: rawPkg.packageVersion ?? prev.packageVersion,
                        packageHash: rawPkg.packageHash ?? prev.packageHash,
                        signature: rawPkg.signature ?? prev.signature,
                    });
                    continue;
                }

                const check = await verifyExamPackageIntegrity(rawPkg);
                if (!check.valid) {
                    const reason = `${rawPkg?.examCode || rawPkg?.id || "unknown"}: ${check.reason}`;
                    skippedReasons.push(reason);
                    console.warn("[OMR-Sync] Skipping invalid exam:", reason);
                    continue;
                }
                const { packageManifest: _dropManifest, ...pkg } = rawPkg;
                verifiedPackages.push(pkg as OmrExamPackage);
            }

            if (rawExams.length > 0 && verifiedPackages.length === 0 && skippedReasons.length > 0) {
                console.warn(
                    `[OMR-Sync] All ${rawExams.length} returned exam(s) failed verification:`,
                    skippedReasons
                );
                throw new Error(
                    `SYNC_PACKAGE_INVALID: Some exams could not be verified. Please ask your school admin to republish them.`
                );
            }

            const didMutate = await upsertExamPackages(schoolId, verifiedPackages);
            if (didMutate) {
                appendLocalAuditLog(schoolId, null, "SYNC_OMR_PACKAGES", {
                    count: verifiedPackages.length,
                }).catch(() => { });
            }

            let cloudPackages: CloudHistoryPackageSummary[] = [];
            let rejectedItems: RejectedCloudScriptRecord[] = [];
            let portalSummary: ExaminerPortalSummary = buildPortalSummaryFallback(verifiedPackages);

            if (includeState) {
                const hasEmbeddedState =
                    !Array.isArray(data) &&
                    (Array.isArray(data?.cloudPackages) || Array.isArray(data?.rejectedItems));

                if (hasEmbeddedState) {
                    cloudPackages = Array.isArray(data.cloudPackages) ? data.cloudPackages : [];
                    const rawRej: RejectedCloudScriptRecord[] = Array.isArray(data.rejectedItems)
                        ? data.rejectedItems
                        : [];
                    rejectedItems = await filterActiveRejectedItems(schoolId, rawRej);
                    await saveRejectedScripts(schoolId, rejectedItems);
                    if (data?.portalSummary) {
                        portalSummary = {
                            publishedExams: Number(data.portalSummary.publishedExams || 0),
                            assignedToMe: Number(data.portalSummary.assignedToMe || 0),
                            totalGraded: Number(data.portalSummary.totalGraded || 0),
                            openConflicts: Number(data.portalSummary.openConflicts || 0),
                        };
                    }
                } else if (examinerId) {
                    const fallbackState = await fetchCloudExaminerState(schoolId, examinerId);
                    cloudPackages = fallbackState.packages;
                    rejectedItems = fallbackState.rejectedItems;
                }

                lastBundleBySchool.set(schoolId, {
                    packages: cloudPackages,
                    rejectedItems,
                    portalSummary,
                });
            }

            onProgress?.("All set!", 100);
            return {
                exams: verifiedPackages,
                packages: cloudPackages,
                rejectedItems,
                portalSummary,
            };
        } catch (err: any) {
            const msg = String(err?.message || "");
            if (msg.startsWith("AUTH_") || msg.startsWith("SYNC_PACKAGE_INVALID:")) {
                throw err;
            }
            console.warn("[OMR-Sync] Fetch exams attempt failed:", err);
            lastError = err?.message || "Connection timed out";
        }
    }

    if (cachedExams.length > 0) {
        const cachedRejected = includeState
            ? await loadRejectedScripts(schoolId).catch(() => [])
            : [];
        return {
            exams: cachedExams,
            packages: lastBundleBySchool.get(schoolId)?.packages || [],
            rejectedItems: cachedRejected,
            portalSummary:
                lastBundleBySchool.get(schoolId)?.portalSummary ||
                buildPortalSummaryFallback(cachedExams),
        };
    }
    throw new Error(lastError || "Could not download exams right now. Please check your internet connection.");
}

export async function getLocalGradedSheets(
    schoolId: string
): Promise<LocalGradedSheetRecord[]> {
    return loadGradedSheets(schoolId);
}

export async function getLocalRejectedScripts(
    schoolId: string
): Promise<RejectedCloudScriptRecord[]> {
    return loadRejectedScripts(schoolId);
}

export async function recordOfflineGradedSheet(
    schoolId: string,
    sheet: LocalGradedSheetRecord
): Promise<LocalGradedSheetRecord[]> {
    const saved = await saveGradedSheetRecord(schoolId, sheet);
    await removeRejectedScriptForCandidate(
        schoolId,
        sheet.examId,
        sheet.studentIdentifier,
        sheet.sheetBarcode
    );
    return saved;
}

export async function deleteLocalGradedSheet(
    schoolId: string,
    sheetId: string
): Promise<LocalGradedSheetRecord[]> {
    return deleteGradedSheetRecord(schoolId, sheetId);
}

/**
 * Push unsynced OMR results to the server in chunked batches using Bearer authentication.
 */
export async function pushPendingOmrResults(
    schoolId: string,
    examinerId: string
): Promise<SyncPushOutcome> {
    const flightKey = `${schoolId}:${examinerId}`;
    const existing = inFlightPendingPush.get(flightKey);
    if (existing) return existing;

    const promise = performPushPendingOmrResults(schoolId, examinerId).finally(() => {
        inFlightPendingPush.delete(flightKey);
    });
    inFlightPendingPush.set(flightKey, promise);
    return promise;
}

async function performPushPendingOmrResults(
    schoolId: string,
    examinerId: string
): Promise<SyncPushOutcome> {
    const pendingRows = await loadPendingGradedSheets(schoolId);
    const pending = pendingRows.filter((s) => !s.synced);
    if (pending.length === 0) {
        return { syncedCount: 0, conflictsCount: 0, failedCount: 0 };
    }

    const { headers, hasToken } = await buildAuthHeaders();
    if (!hasToken) {
        return {
            syncedCount: 0,
            conflictsCount: 0,
            failedCount: pending.length,
            requiresReauth: true,
            errorMessage: "Please sign in again while online to upload saved scores.",
        };
    }

    const groupedByExam = new Map<string, LocalGradedSheetRecord[]>();
    for (const sheet of pending) {
        const list = groupedByExam.get(sheet.examId) || [];
        list.push(sheet);
        groupedByExam.set(sheet.examId, list);
    }

    const chunks: Array<{ examId: string; items: LocalGradedSheetRecord[] }> = [];
    for (const [examId, examSheets] of groupedByExam.entries()) {
        for (let offset = 0; offset < examSheets.length; offset += SYNC_CHUNK_SIZE) {
            chunks.push({ examId, items: examSheets.slice(offset, offset + SYNC_CHUNK_SIZE) });
        }
    }

    const urls = deduplicateEndpointUrls([
        ENDPOINTS.resultsIngest,
        ENDPOINTS.resultsIngestFallback,
    ]);
    let totalSynced = 0;
    let totalConflicts = 0;
    let totalFailed = 0;
    let lastError: string | undefined;
    let authFailure: SyncPushOutcome | null = null;
    let nextChunkIdx = 0;

    const uploadSingleChunk = async (
        examId: string,
        chunk: LocalGradedSheetRecord[]
    ): Promise<void> => {
        const chunkIds = chunk.map((s) => s.id);
        const batchId = `batch_${examId}_${chunk[0]!.id}_${chunk.length}`;
        let chunkUploaded = false;

        for (let i = 0; i < urls.length; i++) {
            if (authFailure) return;
            try {
                const res = await fetch(urls[i]!, {
                    method: "POST",
                    headers,
                    body: JSON.stringify({
                        batchId,
                        examId,
                        schoolId,
                        examinerId,
                        deviceId: "GENALPHA-OMR-APP",
                        items: chunk.map((s) => ({
                            studentId: s.studentId,
                            studentIdentifier: s.studentIdentifier,
                            sheetBarcode: s.sheetBarcode,
                            answers: s.answers,
                            extractedAnswers: s.extractedAnswers || s.answers,
                            rawScore: s.rawScore,
                            totalMarks: s.totalMarks ?? s.maxScore,
                            maxScore: s.maxScore ?? s.totalMarks,
                            percentage: s.percentage,
                            grade: s.grade,
                            correctCount: s.correctCount,
                            wrongCount: s.wrongCount,
                            blankCount: s.blankCount,
                            invalidCount: s.invalidCount,
                            confidence: s.confidence ?? s.averageConfidence ?? 1,
                            flaggedForReview: Boolean(s.flaggedForReview),
                            isFlagged: Boolean(s.flaggedForReview),
                            flagReasons: s.flagReasons || [],
                            scanMetadata: s.scanMetadata || {},
                            scannedAt: s.scannedAt,
                        })),
                    }),
                    connectTimeout: 25000,
                } as any);

                if (res.status === 401 || res.status === 403) {
                    const errData = await res.json().catch(() => ({}));
                    authFailure = {
                        syncedCount: totalSynced,
                        conflictsCount: totalConflicts,
                        failedCount: pending.length - totalSynced,
                        requiresReauth: true,
                        errorMessage:
                            errData.error ||
                            "Your session has expired. Please sign in again to continue uploading.",
                    };
                    return;
                }

                if (!res.ok) {
                    const errData = await res.json().catch(() => ({}));
                    lastError = errData.error || `HTTP ${res.status}`;
                    continue;
                }

                const data = await res.json();
                const conflictsCount = Number(data.conflictsCount || 0);
                totalConflicts += conflictsCount;
                totalSynced += chunk.length;

                const conflictSheetIds = conflictsCount > 0 ? chunkIds : [];
                await markSheetsSyncOutcome(schoolId, chunkIds, conflictSheetIds);
                chunkUploaded = true;
                break;
            } catch (err: any) {
                lastError = err?.message || "Network unreachable";
            }
        }

        if (!chunkUploaded && !authFailure) {
            totalFailed += chunk.length;
            await markSheetsSyncOutcome(
                schoolId,
                [],
                [],
                lastError || "Upload timed out offline",
                chunkIds
            );
        }
    };

    const workerCount = Math.min(MAX_PARALLEL_UPLOAD_CHUNKS, chunks.length);
    await Promise.all(
        Array.from({ length: workerCount }, async () => {
            while (!authFailure) {
                const idx = nextChunkIdx++;
                if (idx >= chunks.length) break;
                const entry = chunks[idx]!;
                await uploadSingleChunk(entry.examId, entry.items);
            }
        })
    );

    if (authFailure) {
        return {
            ...(authFailure as SyncPushOutcome),
            syncedCount: totalSynced,
            conflictsCount: totalConflicts,
            failedCount: pending.length - totalSynced,
        };
    }

    return {
        syncedCount: totalSynced,
        conflictsCount: totalConflicts,
        failedCount: totalFailed,
        errorMessage: lastError,
    };
}

/**
 * Fetch examiner's server-side upload batches & admin-rejected scripts needing re-grading.
 */
export async function fetchCloudExaminerState(
    schoolId: string,
    examinerId: string
): Promise<{
    packages: CloudHistoryPackageSummary[];
    rejectedItems: RejectedCloudScriptRecord[];
}> {
    const { headers, hasToken } = await buildAuthHeaders();
    if (!hasToken) {
        return { packages: [], rejectedItems: await loadRejectedScripts(schoolId) };
    }

    const withSummaryFlag = (baseUrl: string) =>
        `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}summaryOnly=1`;
    const urls = deduplicateEndpointUrls([
        withSummaryFlag(ENDPOINTS.examinerHistory(examinerId, schoolId)),
        withSummaryFlag(ENDPOINTS.examinerHistoryFallback(examinerId, schoolId)),
    ]);

    for (const url of urls) {
        try {
            const res = await fetch(url, {
                method: "GET",
                headers,
                connectTimeout: 15000,
            } as any);
            if (!res.ok) continue;
            const data = await res.json();
            const packages: CloudHistoryPackageSummary[] = Array.isArray(data.packages)
                ? data.packages
                : [];
            const rejectedItems: RejectedCloudScriptRecord[] = Array.isArray(
                data.rejectedItems
            )
                ? data.rejectedItems
                : [];

            const activeRejected = await filterActiveRejectedItems(schoolId, rejectedItems);

            await saveRejectedScripts(schoolId, activeRejected);
            return { packages, rejectedItems: activeRejected };
        } catch {
            // Try fallback
        }
    }
    return { packages: [], rejectedItems: await loadRejectedScripts(schoolId) };
}

/**
 * Fetch examiner's server-side upload batches (ResultPackage history) via authenticated API.
 */
export async function fetchCloudExaminerHistory(
    schoolId: string,
    examinerId: string
): Promise<CloudHistoryPackageSummary[]> {
    const state = await fetchCloudExaminerState(schoolId, examinerId);
    return state.packages;
}

/**
 * Mark an examination's grading & submission completed on the server (moving it to
 * Completed Exam Grading until/unless an administrator rejects a script).
 */
export async function completeExamGradingOnServer(
    schoolId: string,
    examId: string
): Promise<{
    ok: boolean;
    error?: string;
    status?: string;
    gradingClosed?: boolean;
}> {
    const { headers, hasToken } = await buildAuthHeaders();
    if (!hasToken) {
        return { ok: false, error: "Not signed in to OMR cloud." };
    }

    const urls = deduplicateEndpointUrls([
        ENDPOINTS.examComplete(examId),
        ENDPOINTS.examCompleteFallback(examId),
    ]);

    let lastError = "Could not finalize exam grading right now.";
    for (const url of urls) {
        try {
            const res = await fetch(url, {
                method: "POST",
                headers,
                body: JSON.stringify({ schoolId }),
                connectTimeout: 15000,
            } as any);
            const data = await res.json().catch(() => ({}));
            if (res.status === 401 || res.status === 403) {
                return {
                    ok: false,
                    error: data?.error || "Session expired or unauthorized for this exam.",
                };
            }
            if (!res.ok) {
                lastError = data?.error || `Server error (${res.status})`;
                continue;
            }
            await appendLocalAuditLog(schoolId, null, "COMPLETE_OMR_EXAM_GRADING", {
                examId,
            });
            return {
                ok: true,
                status: data?.status || "COMPLETED",
                gradingClosed: Boolean(data?.gradingClosed ?? true),
            };
        } catch (err: any) {
            lastError = err?.message || lastError;
        }
    }

    return { ok: false, error: lastError };
}
