import type {
    CampusOption,
    Examiner,
    OnboardingState,
    SavedAccountRecord,
    SchoolConfig,
} from "./auth";
import type { LocalGradedSheetRecord, OmrExamPackage } from "./omr/ScoringEngine";

type SqlDbHandle = {
    execute: (query: string, bindValues?: unknown[]) => Promise<unknown>;
    select: <T = Record<string, unknown>>(
        query: string,
        bindValues?: unknown[]
    ) => Promise<T[]>;
};

let dbPromise: Promise<SqlDbHandle | null> | null = null;
const migratedSchools = new Set<string>();
const kvMemCache = new Map<string, string>();
let schoolConfigMemCache: SchoolConfig | null | undefined = undefined;
const examPackagesMemCache = new Map<string, OmrExamPackage[]>();
const gradedSheetsMemCache = new Map<string, LocalGradedSheetRecord[]>();
const rejectedScriptsMemCache = new Map<string, RejectedCloudScriptRecord[]>();

function isTauriRuntime(): boolean {
    return typeof window !== "undefined" && Boolean((window as any).__TAURI_INTERNALS__);
}

async function getSqliteDb(): Promise<SqlDbHandle | null> {
    if (!isTauriRuntime()) return null;
    if (!dbPromise) {
        dbPromise = (async () => {
            try {
                const mod = await import("@tauri-apps/plugin-sql");
                const Database = mod.default;
                const db = await Database.load("sqlite:omr_engine.db");
                await initSchema(db);
                return db;
            } catch (err) {
                console.warn("[OMR-DB] Falling back from SQLite plugin:", err);
                return null;
            }
        })();
    }
    return dbPromise;
}

async function initSchema(db: SqlDbHandle) {
    // Enable WAL & memory temp store so bulk exam/student syncs avoid repeated flash fsync stalls
    try {
        await db.select(`PRAGMA journal_mode = WAL`);
    } catch {
        // Ignore on read-only or restricted SQLite environments
    }
    for (const pragmaSql of [
        `PRAGMA synchronous = NORMAL`,
        `PRAGMA temp_store = MEMORY`,
        `PRAGMA cache_size = -8000`,
    ]) {
        try {
            await db.execute(pragmaSql);
        } catch {
            // Ignore unsupported pragma
        }
    }

    await db.execute(`
        CREATE TABLE IF NOT EXISTS schools (
            subdomain TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            logo_url TEXT,
            theme_primary TEXT,
            theme_secondary TEXT,
            is_multi_campus INTEGER DEFAULT 0,
            campuses_json TEXT,
            campus_id TEXT,
            updated_at TEXT NOT NULL
        );
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS examiner_sessions (
            user_id TEXT PRIMARY KEY,
            school_id TEXT NOT NULL,
            examiner_code TEXT,
            name TEXT NOT NULL,
            email TEXT,
            role TEXT,
            school_name TEXT,
            campus_name TEXT,
            token TEXT NOT NULL,
            offline_pin_hash TEXT,
            offline_pin_salt TEXT,
            last_login_at TEXT NOT NULL
        );
    `);

    for (const columnDef of [
        "group_id TEXT",
        "subdomain TEXT",
        "campuses_json TEXT",
        "theme_primary TEXT",
        "theme_secondary TEXT",
    ]) {
        try {
            await db.execute(`ALTER TABLE examiner_sessions ADD COLUMN ${columnDef}`);
        } catch {
            // Column already exists
        }
    }

    await db.execute(`
        CREATE TABLE IF NOT EXISTS app_kv (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS exams (
            id TEXT PRIMARY KEY,
            school_id TEXT NOT NULL,
            exam_code TEXT NOT NULL,
            title TEXT NOT NULL,
            status TEXT,
            marking_mode TEXT,
            assignment_scope TEXT,
            is_assigned_to_me INTEGER DEFAULT 0,
            assigned_examiner_id TEXT,
            assigned_examiner_name TEXT,
            session_name TEXT,
            term_name TEXT,
            duration_minutes INTEGER DEFAULT 60,
            subject_name TEXT,
            subject_code TEXT,
            class_name TEXT,
            class_arm_name TEXT,
            total_questions INTEGER NOT NULL,
            options_count INTEGER NOT NULL,
            total_marks REAL NOT NULL,
            passing_score REAL DEFAULT 50,
            scoring_type TEXT,
            negative_mark_value REAL DEFAULT 0,
            multiple_bubble_rule TEXT,
            unanswered_rule TEXT,
            answer_key_json TEXT NOT NULL,
            layout_config_json TEXT,
            grade_rules_json TEXT,
            graded_sheets_count INTEGER DEFAULT 0,
            graded_student_identifiers_json TEXT,
            rejected_scripts_count INTEGER DEFAULT 0,
            grading_closed INTEGER DEFAULT 0,
            package_version INTEGER DEFAULT 1,
            package_hash TEXT,
            signature TEXT,
            updated_at TEXT NOT NULL
        );
    `);

    for (const columnDef of [
        "graded_student_identifiers_json TEXT",
        "rejected_scripts_count INTEGER DEFAULT 0",
        "grading_closed INTEGER DEFAULT 0",
    ]) {
        try {
            await db.execute(`ALTER TABLE exams ADD COLUMN ${columnDef}`);
        } catch {
            // Column already exists
        }
    }

    await db.execute(`
        CREATE TABLE IF NOT EXISTS exam_candidates (
            id TEXT PRIMARY KEY,
            exam_id TEXT NOT NULL,
            school_id TEXT NOT NULL,
            full_name TEXT NOT NULL,
            admission_number TEXT NOT NULL,
            sheet_barcode TEXT,
            UNIQUE(exam_id, admission_number)
        );
    `);

    await db.execute(`
        CREATE INDEX IF NOT EXISTS idx_cand_barcode
        ON exam_candidates(exam_id, sheet_barcode);
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS graded_sheets (
            id TEXT PRIMARY KEY,
            exam_id TEXT NOT NULL,
            exam_code TEXT NOT NULL,
            exam_title TEXT NOT NULL,
            school_id TEXT NOT NULL,
            student_id TEXT,
            student_identifier TEXT NOT NULL,
            student_name TEXT NOT NULL,
            sheet_barcode TEXT,
            answers_json TEXT NOT NULL,
            extracted_answers_json TEXT,
            raw_score REAL NOT NULL,
            total_marks REAL NOT NULL,
            max_score REAL,
            percentage REAL NOT NULL,
            grade TEXT,
            correct_count INTEGER DEFAULT 0,
            wrong_count INTEGER DEFAULT 0,
            blank_count INTEGER DEFAULT 0,
            invalid_count INTEGER DEFAULT 0,
            confidence REAL DEFAULT 1,
            flagged_for_review INTEGER DEFAULT 0,
            flag_reasons_json TEXT,
            scan_metadata_json TEXT,
            average_confidence REAL,
            flagged_questions_json TEXT,
            is_manual_override INTEGER DEFAULT 0,
            synced INTEGER DEFAULT 0,
            conflict_flagged INTEGER DEFAULT 0,
            sync_error TEXT,
            scanned_at TEXT NOT NULL,
            synced_at TEXT
        );
    `);

    await db.execute(`
        CREATE INDEX IF NOT EXISTS idx_sheets_school_sync
        ON graded_sheets(school_id, synced);
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            school_id TEXT,
            user_id TEXT,
            action TEXT NOT NULL,
            details_json TEXT,
            created_at TEXT NOT NULL
        );
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS rejected_scripts (
            id TEXT PRIMARY KEY,
            school_id TEXT NOT NULL,
            exam_id TEXT NOT NULL,
            exam_code TEXT NOT NULL,
            exam_title TEXT NOT NULL,
            subject_name TEXT,
            student_id TEXT,
            student_identifier TEXT NOT NULL,
            student_name TEXT NOT NULL,
            sheet_barcode TEXT,
            answers_json TEXT,
            raw_score REAL NOT NULL,
            total_marks REAL NOT NULL,
            percentage REAL NOT NULL,
            grade TEXT,
            correct_count INTEGER DEFAULT 0,
            wrong_count INTEGER DEFAULT 0,
            blank_count INTEGER DEFAULT 0,
            invalid_count INTEGER DEFAULT 0,
            rejection_reason TEXT NOT NULL,
            rejected_by_name TEXT,
            rejected_at TEXT NOT NULL,
            synced_at TEXT
        );
    `);
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
    if (typeof raw !== "string" || !raw.trim()) return fallback;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

export async function sha256Hex(input: string): Promise<string> {
    if (typeof crypto !== "undefined" && crypto.subtle) {
        const bytes = new TextEncoder().encode(input);
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        return Array.from(new Uint8Array(digest))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
    }
    // Minimal deterministic fallback if crypto.subtle unavailable
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * Migrate existing settings.json data (exams & pending sheets) into SQLite once per schoolId.
 */
async function ensureLegacyMigrationForSchool(db: SqlDbHandle, schoolId: string) {
    if (migratedSchools.has(schoolId)) return;
    migratedSchools.add(schoolId);

    try {
        const existingFlag = await db.select<{ id: number }>(
            `SELECT id FROM audit_logs WHERE school_id = ? AND action = ? LIMIT 1`,
            [schoolId, "MIGRATED_LEGACY_STORE"]
        );
        if (existingFlag.length > 0) return;

        const { Store } = await import("@tauri-apps/plugin-store");
        const store = await Store.load("settings.json");

        const legacyExams = await store.get<OmrExamPackage[]>(`local_exams_${schoolId}`);
        if (Array.isArray(legacyExams) && legacyExams.length > 0) {
            await upsertExamPackages(schoolId, legacyExams);
        }

        const legacySheets = await store.get<LocalGradedSheetRecord[]>(
            `graded_sheets_${schoolId}`
        );
        if (Array.isArray(legacySheets) && legacySheets.length > 0) {
            for (const sheet of legacySheets) {
                await upsertGradedSheetRow(db, schoolId, sheet);
            }
        }

        await db.execute(
            `INSERT INTO audit_logs (school_id, action, details_json, created_at) VALUES (?, ?, ?, ?)`,
            [
                schoolId,
                "MIGRATED_LEGACY_STORE",
                JSON.stringify({
                    exams: legacyExams?.length || 0,
                    sheets: legacySheets?.length || 0,
                }),
                new Date().toISOString(),
            ]
        );
    } catch {
        // Legacy store not present or unreadable
    }
}

// ============================================================================
// SCHOOL CONFIG STORAGE
// ============================================================================

export async function dbSaveSchoolConfig(config: SchoolConfig): Promise<void> {
    schoolConfigMemCache = config;
    const db = await getSqliteDb();
    if (!db) {
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            await store.set("schoolConfig", config);
            await store.save();
        } catch {
            localStorage.setItem("omr_school_config", JSON.stringify(config));
        }
        return;
    }

    await db.execute(`DELETE FROM schools`);
    await db.execute(
        `INSERT OR REPLACE INTO schools
        (subdomain, name, logo_url, theme_primary, theme_secondary, is_multi_campus, campuses_json, campus_id, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            config.subdomain,
            config.name,
            config.logoUrl || null,
            config.themePrimary || null,
            config.themeSecondary || null,
            config.isMultiCampus ? 1 : 0,
            config.campuses ? JSON.stringify(config.campuses) : null,
            config.campusId || null,
            new Date().toISOString(),
        ]
    );
}

export async function dbGetSchoolConfig(): Promise<SchoolConfig | null> {
    if (schoolConfigMemCache !== undefined) {
        return schoolConfigMemCache;
    }
    const db = await getSqliteDb();
    if (!db) {
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            const loaded = (await store.get<SchoolConfig>("schoolConfig")) || null;
            schoolConfigMemCache = loaded;
            return loaded;
        } catch {
            const raw = localStorage.getItem("omr_school_config");
            const parsed = raw ? (JSON.parse(raw) as SchoolConfig) : null;
            schoolConfigMemCache = parsed;
            return parsed;
        }
    }

    const rows = await db.select<Record<string, unknown>>(
        `SELECT * FROM schools ORDER BY updated_at DESC LIMIT 1`
    );
    if (rows.length > 0) {
        const r = rows[0]!;
        const cfg: SchoolConfig = {
            subdomain: String(r.subdomain || ""),
            name: String(r.name || ""),
            logoUrl: r.logo_url ? String(r.logo_url) : undefined,
            themePrimary: r.theme_primary ? String(r.theme_primary) : undefined,
            themeSecondary: r.theme_secondary ? String(r.theme_secondary) : undefined,
            isMultiCampus: Boolean(r.is_multi_campus),
            campuses: safeJsonParse(r.campuses_json, undefined),
            campusId: r.campus_id ? String(r.campus_id) : undefined,
        };
        schoolConfigMemCache = cfg;
        return cfg;
    }

    // One-time fallback migrate from plugin-store if SQLite schools table empty
    try {
        const { Store } = await import("@tauri-apps/plugin-store");
        const store = await Store.load("settings.json");
        const legacy = await store.get<SchoolConfig>("schoolConfig");
        if (legacy) {
            await dbSaveSchoolConfig(legacy);
            return legacy;
        }
    } catch {
        // Ignore
    }
    schoolConfigMemCache = null;
    return null;
}

export async function dbClearSchoolConfig(): Promise<void> {
    schoolConfigMemCache = null;
    const db = await getSqliteDb();
    if (db) {
        await db.execute(`DELETE FROM schools`);
    }
    try {
        const { Store } = await import("@tauri-apps/plugin-store");
        const store = await Store.load("settings.json");
        await store.delete("schoolConfig");
        await store.save();
    } catch {
        localStorage.removeItem("omr_school_config");
    }
}

// ============================================================================
// EXAMINER SESSION & OFFLINE PIN VERIFIER
// ============================================================================

let volatileSession: {
    examiner: Examiner;
    token: string;
    hasOfflinePin: boolean;
} | null = null;

async function readAppKv<T>(key: string, fallback: T): Promise<T> {
    if (kvMemCache.has(key)) {
        return safeJsonParse<T>(kvMemCache.get(key)!, fallback);
    }
    const db = await getSqliteDb();
    if (db) {
        try {
            const rows = await db.select<{ value: string }>(
                `SELECT value FROM app_kv WHERE key = ? LIMIT 1`,
                [key]
            );
            if (rows.length > 0 && rows[0]?.value) {
                kvMemCache.set(key, rows[0].value);
                return safeJsonParse<T>(rows[0].value, fallback);
            }
        } catch {
            // Fall back to Store/localStorage
        }
    }
    try {
        const { Store } = await import("@tauri-apps/plugin-store");
        const store = await Store.load("settings.json");
        const val = await store.get<T>(key);
        if (val !== null && val !== undefined) {
            kvMemCache.set(key, JSON.stringify(val));
            return val;
        }
    } catch {
        // Ignore Store fallback error
    }
    if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem(`genalpha_kv_${key}`);
        if (raw) {
            kvMemCache.set(key, raw);
            return safeJsonParse<T>(raw, fallback);
        }
    }
    return fallback;
}

async function writeAppKv(key: string, value: unknown): Promise<void> {
    const serialized = JSON.stringify(value);
    kvMemCache.set(key, serialized);
    const db = await getSqliteDb();
    if (db) {
        try {
            await db.execute(
                `INSERT OR REPLACE INTO app_kv (key, value, updated_at) VALUES (?, ?, ?)`,
                [key, serialized, new Date().toISOString()]
            );
            return;
        } catch {
            // Fallback below if SQLite write failed
        }
    }
    try {
        const { Store } = await import("@tauri-apps/plugin-store");
        const store = await Store.load("settings.json");
        await store.set(key, value);
        await store.save();
        return;
    } catch {
        // Fallback below
    }
    if (typeof localStorage !== "undefined") {
        try {
            localStorage.setItem(`genalpha_kv_${key}`, serialized);
        } catch {
            // Ignore quota errors
        }
    }
}

export async function dbGetOnboardingState(): Promise<OnboardingState> {
    return readAppKv<OnboardingState>("onboarding_state_v1", { completed: false });
}

export async function dbSaveOnboardingState(state: OnboardingState): Promise<void> {
    return writeAppKv("onboarding_state_v1", state);
}

export async function dbGetSavedAccounts(): Promise<SavedAccountRecord[]> {
    const list = await readAppKv<SavedAccountRecord[]>("saved_accounts_v1", []);
    return Array.isArray(list) ? list : [];
}

export async function dbUpsertSavedAccount(account: SavedAccountRecord): Promise<SavedAccountRecord[]> {
    const current = await dbGetSavedAccounts();
    const filtered = current.filter(
        (a) => !(a.userId === account.userId && a.schoolId === account.schoolId)
    );
    const next = [account, ...filtered].slice(0, 8);
    await writeAppKv("saved_accounts_v1", next);
    return next;
}

export async function dbRemoveSavedAccount(
    userId: string,
    schoolId?: string
): Promise<SavedAccountRecord[]> {
    const current = await dbGetSavedAccounts();
    const next = current.filter((a) =>
        schoolId ? !(a.userId === userId && a.schoolId === schoolId) : a.userId !== userId
    );
    await writeAppKv("saved_accounts_v1", next);
    return next;
}

export async function dbSaveSession(
    examiner: Examiner,
    token: string,
    persistOnDisk: boolean = true
): Promise<void> {
    volatileSession = { examiner, token, hasOfflinePin: false };

    if (!persistOnDisk) {
        const db = await getSqliteDb();
        if (db) {
            await db.execute(`DELETE FROM examiner_sessions`);
        }
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            await store.delete("examiner");
            await store.delete("token");
            await store.save();
        } catch {
            // Ignore
        }
        if (typeof localStorage !== "undefined") {
            localStorage.removeItem("omr_examiner_auth");
        }
        return;
    }

    const db = await getSqliteDb();
    if (!db) {
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            await store.set("examiner", examiner);
            await store.set("token", token);
            await store.save();
        } catch {
            localStorage.setItem("omr_examiner_auth", JSON.stringify({ examiner, token }));
        }
        return;
    }

    const existing = await db.select<{ offline_pin_hash: string | null; offline_pin_salt: string | null }>(
        `SELECT offline_pin_hash, offline_pin_salt FROM examiner_sessions WHERE user_id = ? LIMIT 1`,
        [examiner.userId]
    );

    await db.execute(`DELETE FROM examiner_sessions WHERE user_id != ?`, [examiner.userId]);
    await db.execute(
        `INSERT OR REPLACE INTO examiner_sessions
        (user_id, school_id, examiner_code, name, email, role, school_name, campus_name, token, offline_pin_hash, offline_pin_salt, last_login_at, group_id, subdomain, campuses_json, theme_primary, theme_secondary)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            examiner.userId,
            examiner.schoolId,
            examiner.examinerCode,
            examiner.name,
            examiner.email,
            examiner.role,
            examiner.schoolName,
            examiner.campusName || null,
            token,
            existing[0]?.offline_pin_hash || null,
            existing[0]?.offline_pin_salt || null,
            new Date().toISOString(),
            examiner.groupId || null,
            examiner.subdomain || null,
            examiner.campuses ? JSON.stringify(examiner.campuses) : null,
            examiner.themePrimary || null,
            examiner.themeSecondary || null,
        ]
    );
}

export async function dbGetSession(): Promise<{
    examiner: Examiner;
    token: string;
    hasOfflinePin: boolean;
} | null> {
    if (volatileSession) {
        return volatileSession;
    }

    const db = await getSqliteDb();
    if (!db) {
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            const examiner = await store.get<Examiner>("examiner");
            const token = await store.get<string>("token");
            if (examiner && token) return { examiner, token, hasOfflinePin: false };
            return null;
        } catch {
            const raw = localStorage.getItem("omr_examiner_auth");
            if (!raw) return null;
            const parsed = JSON.parse(raw) as { examiner: Examiner; token: string };
            return parsed?.examiner && parsed?.token
                ? { ...parsed, hasOfflinePin: false }
                : null;
        }
    }

    const rows = await db.select<Record<string, unknown>>(
        `SELECT * FROM examiner_sessions ORDER BY last_login_at DESC LIMIT 1`
    );
    if (rows.length > 0) {
        const r = rows[0]!;
        const restored = {
            examiner: {
                id: String(r.user_id),
                userId: String(r.user_id),
                schoolId: String(r.school_id),
                groupId: r.group_id ? String(r.group_id) : null,
                subdomain: r.subdomain ? String(r.subdomain) : undefined,
                examinerCode: String(r.examiner_code || ""),
                name: String(r.name || ""),
                email: String(r.email || ""),
                role: String(r.role || "EXAMINER"),
                schoolName: String(r.school_name || ""),
                campusName: r.campus_name ? String(r.campus_name) : null,
                campuses: safeJsonParse<CampusOption[] | undefined>(r.campuses_json, undefined),
                themePrimary: r.theme_primary ? String(r.theme_primary) : null,
                themeSecondary: r.theme_secondary ? String(r.theme_secondary) : null,
            },
            token: String(r.token),
            hasOfflinePin: Boolean(r.offline_pin_hash),
        };
        volatileSession = restored;
        return restored;
    }

    // Migrate legacy auth once if present
    try {
        const { Store } = await import("@tauri-apps/plugin-store");
        const store = await Store.load("settings.json");
        const examiner = await store.get<Examiner>("examiner");
        const token = await store.get<string>("token");
        if (examiner && token) {
            await dbSaveSession(examiner, token);
            return { examiner, token, hasOfflinePin: false };
        }
    } catch {
        // Ignore
    }
    return null;
}

export async function dbClearSession(): Promise<void> {
    volatileSession = null;
    const db = await getSqliteDb();
    if (db) {
        await db.execute(`DELETE FROM examiner_sessions`);
    }
    try {
        const { Store } = await import("@tauri-apps/plugin-store");
        const store = await Store.load("settings.json");
        await store.delete("examiner");
        await store.delete("token");
        await store.save();
    } catch {
        if (typeof localStorage !== "undefined") {
            localStorage.removeItem("omr_examiner_auth");
        }
    }
}

export async function dbSetOfflinePin(userId: string, pin: string): Promise<void> {
    const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const hash = await sha256Hex(`${salt}:${pin.trim()}`);
    const db = await getSqliteDb();
    if (db) {
        await db.execute(
            `UPDATE examiner_sessions SET offline_pin_hash = ?, offline_pin_salt = ? WHERE user_id = ?`,
            [hash, salt, userId]
        );
    } else {
        localStorage.setItem(`omr_offline_pin_${userId}`, JSON.stringify({ hash, salt }));
    }
}

export async function dbVerifyOfflinePin(userId: string, pin: string): Promise<boolean> {
    const db = await getSqliteDb();
    if (db) {
        const rows = await db.select<{ offline_pin_hash: string | null; offline_pin_salt: string | null }>(
            `SELECT offline_pin_hash, offline_pin_salt FROM examiner_sessions WHERE user_id = ? LIMIT 1`,
            [userId]
        );
        const rec = rows[0];
        if (!rec?.offline_pin_hash || !rec.offline_pin_salt) return false;
        const candidateHash = await sha256Hex(`${rec.offline_pin_salt}:${pin.trim()}`);
        return candidateHash === rec.offline_pin_hash;
    }
    const raw = localStorage.getItem(`omr_offline_pin_${userId}`);
    if (!raw) return false;
    const { hash, salt } = JSON.parse(raw) as { hash: string; salt: string };
    return (await sha256Hex(`${salt}:${pin.trim()}`)) === hash;
}

// ============================================================================
// EXAM PACKAGES & CANDIDATES
// ============================================================================

function mapGradedSheetRow(r: Record<string, unknown>): LocalGradedSheetRecord {
    return {
        id: String(r.id),
        examId: String(r.exam_id),
        examCode: String(r.exam_code),
        examTitle: String(r.exam_title),
        studentId: r.student_id ? String(r.student_id) : undefined,
        studentIdentifier: String(r.student_identifier),
        studentName: String(r.student_name),
        sheetBarcode: r.sheet_barcode ? String(r.sheet_barcode) : undefined,
        answers: safeJsonParse(r.answers_json, {}),
        extractedAnswers: safeJsonParse(r.extracted_answers_json, undefined),
        rawScore: Number(r.raw_score || 0),
        totalMarks: Number(r.total_marks || 100),
        maxScore: r.max_score != null ? Number(r.max_score) : undefined,
        percentage: Number(r.percentage || 0),
        grade: r.grade ? String(r.grade) : undefined,
        correctCount: Number(r.correct_count || 0),
        wrongCount: Number(r.wrong_count || 0),
        blankCount: Number(r.blank_count || 0),
        invalidCount: Number(r.invalid_count || 0),
        confidence: Number(r.confidence ?? 1),
        flaggedForReview: Boolean(r.flagged_for_review),
        flagReasons: safeJsonParse(r.flag_reasons_json, undefined),
        scanMetadata: safeJsonParse(r.scan_metadata_json, undefined),
        averageConfidence: r.average_confidence != null ? Number(r.average_confidence) : undefined,
        flaggedQuestions: safeJsonParse(r.flagged_questions_json, undefined),
        isManualOverride: Boolean(r.is_manual_override),
        synced: Boolean(r.synced),
        conflictFlagged: Boolean(r.conflict_flagged),
        syncError: r.sync_error ? String(r.sync_error) : null,
        scannedAt: String(r.scanned_at),
        syncedAt: r.synced_at ? String(r.synced_at) : null,
    };
}

function areRejectedListsEqual(
    a: RejectedCloudScriptRecord[],
    b: RejectedCloudScriptRecord[]
): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        const x = a[i]!;
        const y = b[i]!;
        if (
            x.id !== y.id ||
            x.examId !== y.examId ||
            x.rejectionReason !== y.rejectionReason ||
            x.rejectedAt !== y.rejectedAt ||
            x.syncedAt !== y.syncedAt
        ) {
            return false;
        }
    }
    return true;
}

export async function upsertExamPackages(
    schoolId: string,
    packages: OmrExamPackage[]
): Promise<boolean> {
    examPackagesMemCache.set(schoolId, packages);
    const db = await getSqliteDb();
    if (!db) {
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            await store.set(`local_exams_${schoolId}`, packages);
            await store.save();
        } catch {
            localStorage.setItem(`omr_local_exams_${schoolId}`, JSON.stringify(packages));
        }
        return true;
    }

    const now = new Date().toISOString();
    const keepIds = packages.map((p) => p.id);
    const keepSet = new Set(keepIds);

    // Check existing package hashes, mutable sync metadata, and candidate counts to skip unchanged writes
    const [existingExamRows, existingCountRows] = await Promise.all([
        db.select<{
            id: string;
            status: string | null;
            assignment_scope: string | null;
            is_assigned_to_me: number | null;
            assigned_examiner_id: string | null;
            assigned_examiner_name: string | null;
            graded_sheets_count: number | null;
            graded_student_identifiers_json: string | null;
            rejected_scripts_count: number | null;
            grading_closed: number | null;
            package_hash: string | null;
            package_version: number | null;
            marking_mode: string | null;
        }>(
            `SELECT id, status, assignment_scope, is_assigned_to_me, assigned_examiner_id,
                    assigned_examiner_name, graded_sheets_count, graded_student_identifiers_json,
                    rejected_scripts_count, grading_closed, package_hash, package_version, marking_mode
             FROM exams WHERE school_id = ?`,
            [schoolId]
        ),
        db.select<{ exam_id: string; cnt: number }>(
            `SELECT exam_id, COUNT(*) as cnt FROM exam_candidates WHERE school_id = ? GROUP BY exam_id`,
            [schoolId]
        ),
    ]);

    const existingExamMeta = new Map(existingExamRows.map((r) => [r.id, r]));
    const existingCandidateCount = new Map(
        existingCountRows.map((r) => [r.exam_id, Number(r.cnt || 0)])
    );

    // 160 rows * 6 columns = 960 bound parameters (safely below SQLite's 999 variable limit)
    const CANDIDATE_BATCH_SIZE = 160;
    let mutated = false;

    for (const pkg of packages) {
        const existing = existingExamMeta.get(pkg.id);
        const students = pkg.students || [];
        const existingCount = existingCandidateCount.get(pkg.id) ?? 0;
        const hashMatches =
            Boolean(existing) &&
            String(existing?.package_hash || "") === String(pkg.packageHash || "") &&
            Number(existing?.package_version || 1) === Number(pkg.packageVersion || 1) &&
            String(existing?.marking_mode || "MANUAL") === String(pkg.markingMode || "MANUAL") &&
            existingCount === students.length;

        const nextGradedIdentsJson = JSON.stringify(pkg.gradedStudentIdentifiers || []);
        if (hashMatches) {
            const metadataUnchanged =
                String(existing?.status || "") === String(pkg.status || "") &&
                String(existing?.assignment_scope || "OPEN_CAMPUS") ===
                    String(pkg.assignmentScope || "OPEN_CAMPUS") &&
                Boolean(existing?.is_assigned_to_me) === Boolean(pkg.isAssignedToMe) &&
                (existing?.assigned_examiner_id || null) === (pkg.assignedExaminerId || null) &&
                (existing?.assigned_examiner_name || null) ===
                    (pkg.assignedExaminerName || null) &&
                Number(existing?.graded_sheets_count || 0) === Number(pkg.gradedSheetsCount || 0) &&
                String(existing?.graded_student_identifiers_json || "[]") ===
                    nextGradedIdentsJson &&
                Number(existing?.rejected_scripts_count || 0) ===
                    Number(pkg.rejectedScriptsCount || 0) &&
                Boolean(existing?.grading_closed) === Boolean(pkg.gradingClosed);

            if (metadataUnchanged) {
                continue;
            }

            mutated = true;
            await db.execute(
                `UPDATE exams
                 SET status = ?, assignment_scope = ?, is_assigned_to_me = ?,
                     assigned_examiner_id = ?, assigned_examiner_name = ?,
                     graded_sheets_count = ?, graded_student_identifiers_json = ?,
                     rejected_scripts_count = ?, grading_closed = ?, updated_at = ?
                 WHERE id = ? AND school_id = ?`,
                [
                    pkg.status,
                    pkg.assignmentScope || "OPEN_CAMPUS",
                    pkg.isAssignedToMe ? 1 : 0,
                    pkg.assignedExaminerId || null,
                    pkg.assignedExaminerName || null,
                    pkg.gradedSheetsCount || 0,
                    nextGradedIdentsJson,
                    pkg.rejectedScriptsCount || 0,
                    pkg.gradingClosed ? 1 : 0,
                    now,
                    pkg.id,
                    schoolId,
                ]
            );
            continue;
        }

        mutated = true;
        await db.execute(
            `INSERT OR REPLACE INTO exams
            (id, school_id, exam_code, title, status, marking_mode, assignment_scope, is_assigned_to_me, assigned_examiner_id, assigned_examiner_name, session_name, term_name, duration_minutes, subject_name, subject_code, class_name, class_arm_name, total_questions, options_count, total_marks, passing_score, scoring_type, negative_mark_value, multiple_bubble_rule, unanswered_rule, answer_key_json, layout_config_json, grade_rules_json, graded_sheets_count, graded_student_identifiers_json, rejected_scripts_count, grading_closed, package_version, package_hash, signature, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                pkg.id,
                schoolId,
                pkg.examCode,
                pkg.title,
                pkg.status,
                pkg.markingMode || "MANUAL",
                pkg.assignmentScope || "OPEN_CAMPUS",
                pkg.isAssignedToMe ? 1 : 0,
                pkg.assignedExaminerId || null,
                pkg.assignedExaminerName || null,
                pkg.sessionName || null,
                pkg.termName || null,
                pkg.durationMinutes ?? 60,
                pkg.subjectName,
                pkg.subjectCode,
                pkg.className,
                pkg.classArmName || null,
                pkg.totalQuestions,
                pkg.optionsCount,
                pkg.totalMarks,
                pkg.passingScore,
                pkg.scoringType,
                pkg.negativeMarkValue || 0,
                pkg.multipleBubbleRule,
                pkg.unansweredRule,
                JSON.stringify(pkg.answerKey || {}),
                JSON.stringify(pkg.layoutConfig || {}),
                JSON.stringify(pkg.gradeRules || []),
                pkg.gradedSheetsCount || 0,
                nextGradedIdentsJson,
                pkg.rejectedScriptsCount || 0,
                pkg.gradingClosed ? 1 : 0,
                pkg.packageVersion || 1,
                pkg.packageHash || "",
                pkg.signature || "",
                now,
            ]
        );

        await db.execute(`DELETE FROM exam_candidates WHERE exam_id = ?`, [pkg.id]);
        for (let offset = 0; offset < students.length; offset += CANDIDATE_BATCH_SIZE) {
            const batch = students.slice(offset, offset + CANDIDATE_BATCH_SIZE);
            const placeholders = batch.map(() => `(?, ?, ?, ?, ?, ?)`).join(", ");
            const values: unknown[] = [];
            for (const st of batch) {
                values.push(
                    `${pkg.id}_${st.id}`,
                    pkg.id,
                    schoolId,
                    st.fullName,
                    st.admissionNumber,
                    st.sheetBarcode || null
                );
            }
            await db.execute(
                `INSERT OR REPLACE INTO exam_candidates
                (id, exam_id, school_id, full_name, admission_number, sheet_barcode)
                VALUES ${placeholders}`,
                values
            );
        }
    }

    // Only delete removed exams if any stale local exam ID exists
    const staleIds = existingExamRows
        .map((r) => r.id)
        .filter((id) => !keepSet.has(id));
    if (staleIds.length > 0) {
        mutated = true;
        if (keepIds.length > 0) {
            const placeholders = keepIds.map(() => "?").join(",");
            await Promise.all([
                db.execute(
                    `DELETE FROM exams WHERE school_id = ? AND id NOT IN (${placeholders})`,
                    [schoolId, ...keepIds]
                ),
                db.execute(
                    `DELETE FROM exam_candidates WHERE school_id = ? AND exam_id NOT IN (${placeholders})`,
                    [schoolId, ...keepIds]
                ),
            ]);
        } else {
            await Promise.all([
                db.execute(`DELETE FROM exams WHERE school_id = ?`, [schoolId]),
                db.execute(`DELETE FROM exam_candidates WHERE school_id = ?`, [schoolId]),
            ]);
        }
    }
    return mutated;
}

export async function loadExamPackages(schoolId: string): Promise<OmrExamPackage[]> {
    const cached = examPackagesMemCache.get(schoolId);
    if (cached) return cached;

    const db = await getSqliteDb();
    if (!db) {
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            const exams = await store.get<OmrExamPackage[]>(`local_exams_${schoolId}`);
            const resolved = Array.isArray(exams) ? exams : [];
            examPackagesMemCache.set(schoolId, resolved);
            return resolved;
        } catch {
            const raw = localStorage.getItem(`omr_local_exams_${schoolId}`);
            const resolved = raw ? (JSON.parse(raw) as OmrExamPackage[]) : [];
            examPackagesMemCache.set(schoolId, resolved);
            return resolved;
        }
    }

    await ensureLegacyMigrationForSchool(db, schoolId);

    const [examRows, candRows] = await Promise.all([
        db.select<Record<string, unknown>>(
            `SELECT * FROM exams WHERE school_id = ? ORDER BY updated_at DESC`,
            [schoolId]
        ),
        db.select<Record<string, unknown>>(
            `SELECT * FROM exam_candidates WHERE school_id = ?`,
            [schoolId]
        ),
    ]);

    const candsByExam = new Map<string, OmrExamPackage["students"]>();
    for (const c of candRows) {
        const examId = String(c.exam_id);
        const list = candsByExam.get(examId) || [];
        const compositeId = String(c.id);
        const rawStudentId = compositeId.startsWith(`${examId}_`)
            ? compositeId.slice(examId.length + 1)
            : compositeId;
        list.push({
            id: rawStudentId,
            fullName: String(c.full_name || ""),
            admissionNumber: String(c.admission_number || ""),
            sheetBarcode: c.sheet_barcode ? String(c.sheet_barcode) : undefined,
        });
        candsByExam.set(examId, list);
    }

    const mapped = examRows.map((r) => ({
        id: String(r.id),
        examCode: String(r.exam_code),
        title: String(r.title),
        status: String(r.status || "PUBLISHED"),
        markingMode: String(r.marking_mode || "MANUAL"),
        assignmentScope: (r.assignment_scope as OmrExamPackage["assignmentScope"]) || "OPEN_CAMPUS",
        isAssignedToMe: Boolean(r.is_assigned_to_me),
        assignedExaminerId: r.assigned_examiner_id ? String(r.assigned_examiner_id) : null,
        assignedExaminerName: r.assigned_examiner_name ? String(r.assigned_examiner_name) : null,
        sessionName: r.session_name ? String(r.session_name) : null,
        termName: r.term_name ? String(r.term_name) : null,
        durationMinutes: Number(r.duration_minutes || 60),
        subjectName: String(r.subject_name || "General"),
        subjectCode: String(r.subject_code || "GEN"),
        className: String(r.class_name || ""),
        classArmName: r.class_arm_name ? String(r.class_arm_name) : null,
        totalQuestions: Number(r.total_questions || 50),
        optionsCount: Number(r.options_count || 4),
        totalMarks: Number(r.total_marks || 100),
        passingScore: Number(r.passing_score || 50),
        scoringType: String(r.scoring_type || "EXACT_MATCH"),
        negativeMarkValue: Number(r.negative_mark_value || 0),
        multipleBubbleRule: String(r.multiple_bubble_rule || "INVALIDATE"),
        unansweredRule: String(r.unanswered_rule || "ZERO"),
        answerKey: safeJsonParse(r.answer_key_json, {}),
        layoutConfig: safeJsonParse(r.layout_config_json, {}),
        gradeRules: safeJsonParse(r.grade_rules_json, []),
        gradedSheetsCount: Number(r.graded_sheets_count || 0),
        gradedStudentIdentifiers: safeJsonParse<string[]>(r.graded_student_identifiers_json, []),
        rejectedScriptsCount: Number(r.rejected_scripts_count || 0),
        gradingClosed: Boolean(r.grading_closed),
        packageVersion: Number(r.package_version || 1),
        packageHash: String(r.package_hash || ""),
        signature: String(r.signature || ""),
        students: candsByExam.get(String(r.id)) || [],
    }));
    examPackagesMemCache.set(schoolId, mapped);
    return mapped;
}

// ============================================================================
// GRADED SHEETS VAULT (OFFLINE QUEUE & HISTORY)
// ============================================================================

async function upsertGradedSheetRow(
    db: SqlDbHandle,
    schoolId: string,
    sheet: LocalGradedSheetRecord
) {
    await db.execute(
        `INSERT OR REPLACE INTO graded_sheets
        (id, exam_id, exam_code, exam_title, school_id, student_id, student_identifier, student_name, sheet_barcode, answers_json, extracted_answers_json, raw_score, total_marks, max_score, percentage, grade, correct_count, wrong_count, blank_count, invalid_count, confidence, flagged_for_review, flag_reasons_json, scan_metadata_json, average_confidence, flagged_questions_json, is_manual_override, synced, conflict_flagged, sync_error, scanned_at, synced_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            sheet.id,
            sheet.examId,
            sheet.examCode,
            sheet.examTitle,
            schoolId,
            sheet.studentId || null,
            sheet.studentIdentifier,
            sheet.studentName,
            sheet.sheetBarcode || null,
            JSON.stringify(sheet.answers || {}),
            sheet.extractedAnswers ? JSON.stringify(sheet.extractedAnswers) : null,
            sheet.rawScore,
            sheet.totalMarks,
            sheet.maxScore ?? sheet.totalMarks,
            sheet.percentage,
            sheet.grade || null,
            sheet.correctCount,
            sheet.wrongCount,
            sheet.blankCount,
            sheet.invalidCount,
            sheet.confidence ?? sheet.averageConfidence ?? 1,
            sheet.flaggedForReview ? 1 : 0,
            sheet.flagReasons ? JSON.stringify(sheet.flagReasons) : null,
            sheet.scanMetadata ? JSON.stringify(sheet.scanMetadata) : null,
            sheet.averageConfidence ?? sheet.confidence ?? 1,
            sheet.flaggedQuestions ? JSON.stringify(sheet.flaggedQuestions) : null,
            sheet.isManualOverride ? 1 : 0,
            sheet.synced ? 1 : 0,
            sheet.conflictFlagged ? 1 : 0,
            sheet.syncError || null,
            sheet.scannedAt,
            sheet.syncedAt || null,
        ]
    );
}

export async function saveGradedSheetRecord(
    schoolId: string,
    sheet: LocalGradedSheetRecord
): Promise<LocalGradedSheetRecord[]> {
    const db = await getSqliteDb();
    if (!db) {
        const list = await loadGradedSheets(schoolId);
        const filtered = list.filter((s) => s.id !== sheet.id);
        const updated = [sheet, ...filtered];
        gradedSheetsMemCache.set(schoolId, updated);
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            await store.set(`graded_sheets_${schoolId}`, updated);
            await store.save();
        } catch {
            localStorage.setItem(`omr_graded_sheets_${schoolId}`, JSON.stringify(updated));
        }
        return updated;
    }

    await upsertGradedSheetRow(db, schoolId, sheet);
    const cached = gradedSheetsMemCache.get(schoolId);
    if (cached) {
        const updated = [sheet, ...cached.filter((s) => s.id !== sheet.id)];
        gradedSheetsMemCache.set(schoolId, updated);
        return updated;
    }
    return loadGradedSheets(schoolId);
}

export async function loadPendingGradedSheets(
    schoolId: string
): Promise<LocalGradedSheetRecord[]> {
    const cached = gradedSheetsMemCache.get(schoolId);
    if (cached) {
        return cached.filter((s) => !s.synced);
    }

    const db = await getSqliteDb();
    if (!db) {
        return (await loadGradedSheets(schoolId)).filter((s) => !s.synced);
    }

    await ensureLegacyMigrationForSchool(db, schoolId);
    const rows = await db.select<Record<string, unknown>>(
        `SELECT * FROM graded_sheets WHERE school_id = ? AND synced = 0 ORDER BY scanned_at DESC`,
        [schoolId]
    );
    return rows.map(mapGradedSheetRow);
}

export async function loadGradedSheets(
    schoolId: string
): Promise<LocalGradedSheetRecord[]> {
    const cached = gradedSheetsMemCache.get(schoolId);
    if (cached) return cached;

    const db = await getSqliteDb();
    if (!db) {
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            const list = await store.get<LocalGradedSheetRecord[]>(
                `graded_sheets_${schoolId}`
            );
            const resolved = Array.isArray(list) ? list : [];
            gradedSheetsMemCache.set(schoolId, resolved);
            return resolved;
        } catch {
            const raw = localStorage.getItem(`omr_graded_sheets_${schoolId}`);
            const resolved = raw ? (JSON.parse(raw) as LocalGradedSheetRecord[]) : [];
            gradedSheetsMemCache.set(schoolId, resolved);
            return resolved;
        }
    }

    await ensureLegacyMigrationForSchool(db, schoolId);

    const rows = await db.select<Record<string, unknown>>(
        `SELECT * FROM graded_sheets WHERE school_id = ? ORDER BY scanned_at DESC`,
        [schoolId]
    );

    const mapped = rows.map(mapGradedSheetRow);
    gradedSheetsMemCache.set(schoolId, mapped);
    return mapped;
}

export async function markSheetsSyncOutcome(
    schoolId: string,
    syncedIds: string[],
    conflictIds: string[] = [],
    errorMsg?: string | null,
    failedIds: string[] = []
): Promise<void> {
    const db = await getSqliteDb();
    const now = new Date().toISOString();
    const conflictSet = new Set(conflictIds);
    const syncedSet = new Set(syncedIds);
    const failedSet = new Set(failedIds);

    const cached = gradedSheetsMemCache.get(schoolId);
    if (cached) {
        gradedSheetsMemCache.set(
            schoolId,
            cached.map((s) => {
                if (syncedSet.has(s.id)) {
                    return {
                        ...s,
                        synced: true,
                        syncedAt: now,
                        syncError: null,
                        conflictFlagged: conflictSet.has(s.id) || s.conflictFlagged,
                    };
                }
                if (failedSet.has(s.id)) {
                    return { ...s, syncError: errorMsg || "Sync failed" };
                }
                return s;
            })
        );
    }

    if (!db) {
        const list = cached || (await loadGradedSheets(schoolId));
        const updated = list.map((s) => {
            if (syncedSet.has(s.id)) {
                return {
                    ...s,
                    synced: true,
                    syncedAt: now,
                    syncError: null,
                    conflictFlagged: conflictSet.has(s.id) || s.conflictFlagged,
                };
            }
            if (failedSet.has(s.id)) {
                return { ...s, syncError: errorMsg || "Sync failed" };
            }
            return s;
        });
        gradedSheetsMemCache.set(schoolId, updated);
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            await store.set(`graded_sheets_${schoolId}`, updated);
            await store.save();
        } catch {
            localStorage.setItem(`omr_graded_sheets_${schoolId}`, JSON.stringify(updated));
        }
        return;
    }

    const cleanSyncedIds = syncedIds.filter((id) => !conflictSet.has(id));
    const cleanConflictIds = syncedIds.filter((id) => conflictSet.has(id));
    const ops: Promise<unknown>[] = [];
    if (cleanSyncedIds.length > 0) {
        const placeholders = cleanSyncedIds.map(() => "?").join(",");
        ops.push(
            db.execute(
                `UPDATE graded_sheets SET synced = 1, conflict_flagged = 0, sync_error = NULL, synced_at = ? WHERE school_id = ? AND id IN (${placeholders})`,
                [now, schoolId, ...cleanSyncedIds]
            )
        );
    }
    if (cleanConflictIds.length > 0) {
        const placeholders = cleanConflictIds.map(() => "?").join(",");
        ops.push(
            db.execute(
                `UPDATE graded_sheets SET synced = 1, conflict_flagged = 1, sync_error = NULL, synced_at = ? WHERE school_id = ? AND id IN (${placeholders})`,
                [now, schoolId, ...cleanConflictIds]
            )
        );
    }
    if (errorMsg && failedIds.length > 0) {
        const placeholders = failedIds.map(() => "?").join(",");
        ops.push(
            db.execute(
                `UPDATE graded_sheets SET sync_error = ? WHERE school_id = ? AND id IN (${placeholders})`,
                [errorMsg, schoolId, ...failedIds]
            )
        );
    }
    if (ops.length > 0) {
        await Promise.all(ops);
    }
}

export async function deleteGradedSheetRecord(
    schoolId: string,
    sheetId: string
): Promise<LocalGradedSheetRecord[]> {
    const cached = gradedSheetsMemCache.get(schoolId);
    const db = await getSqliteDb();
    if (!db) {
        const list = (await loadGradedSheets(schoolId)).filter((s) => s.id !== sheetId);
        gradedSheetsMemCache.set(schoolId, list);
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            await store.set(`graded_sheets_${schoolId}`, list);
            await store.save();
        } catch {
            localStorage.setItem(`omr_graded_sheets_${schoolId}`, JSON.stringify(list));
        }
        return list;
    }

    await db.execute(`DELETE FROM graded_sheets WHERE id = ? AND school_id = ?`, [
        sheetId,
        schoolId,
    ]);
    if (cached) {
        const updated = cached.filter((s) => s.id !== sheetId);
        gradedSheetsMemCache.set(schoolId, updated);
        return updated;
    }
    return loadGradedSheets(schoolId);
}

export interface RejectedCloudScriptRecord {
    id: string;
    examId: string;
    examCode: string;
    examTitle: string;
    subjectName?: string;
    studentId?: string;
    studentIdentifier: string;
    studentName: string;
    sheetBarcode?: string;
    answers: Record<string, string[]>;
    rawScore: number;
    totalMarks: number;
    percentage: number;
    grade?: string;
    correctCount: number;
    wrongCount: number;
    blankCount: number;
    invalidCount: number;
    rejectionReason: string;
    rejectedByName?: string;
    rejectedAt: string;
    syncedAt?: string;
}

export async function loadRejectedScripts(
    schoolId: string
): Promise<RejectedCloudScriptRecord[]> {
    const cached = rejectedScriptsMemCache.get(schoolId);
    if (cached) return cached;

    const db = await getSqliteDb();
    if (!db) {
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            const raw = await store.get<RejectedCloudScriptRecord[]>(
                `rejected_scripts_${schoolId}`
            );
            const resolved = Array.isArray(raw) ? raw : [];
            rejectedScriptsMemCache.set(schoolId, resolved);
            return resolved;
        } catch {
            const resolved = safeJsonParse<RejectedCloudScriptRecord[]>(
                typeof localStorage !== "undefined"
                    ? localStorage.getItem(`omr_rejected_scripts_${schoolId}`)
                    : null,
                []
            );
            rejectedScriptsMemCache.set(schoolId, resolved);
            return resolved;
        }
    }

    const rows = await db.select<any>(
        `SELECT * FROM rejected_scripts WHERE school_id = ? ORDER BY rejected_at DESC`,
        [schoolId]
    );
    const mapped = rows.map((r) => ({
        id: String(r.id),
        examId: String(r.exam_id),
        examCode: String(r.exam_code),
        examTitle: String(r.exam_title),
        subjectName: r.subject_name ? String(r.subject_name) : undefined,
        studentId: r.student_id ? String(r.student_id) : undefined,
        studentIdentifier: String(r.student_identifier),
        studentName: String(r.student_name),
        sheetBarcode: r.sheet_barcode ? String(r.sheet_barcode) : undefined,
        answers: safeJsonParse<Record<string, string[]>>(r.answers_json, {}),
        rawScore: Number(r.raw_score || 0),
        totalMarks: Number(r.total_marks || 100),
        percentage: Number(r.percentage || 0),
        grade: r.grade ? String(r.grade) : undefined,
        correctCount: Number(r.correct_count || 0),
        wrongCount: Number(r.wrong_count || 0),
        blankCount: Number(r.blank_count || 0),
        invalidCount: Number(r.invalid_count || 0),
        rejectionReason: String(r.rejection_reason || ""),
        rejectedByName: r.rejected_by_name ? String(r.rejected_by_name) : undefined,
        rejectedAt: String(r.rejected_at),
        syncedAt: r.synced_at ? String(r.synced_at) : undefined,
    }));
    rejectedScriptsMemCache.set(schoolId, mapped);
    return mapped;
}

export async function saveRejectedScripts(
    schoolId: string,
    items: RejectedCloudScriptRecord[]
): Promise<RejectedCloudScriptRecord[]> {
    const existing = rejectedScriptsMemCache.get(schoolId) ?? (await loadRejectedScripts(schoolId));
    if (areRejectedListsEqual(existing, items)) {
        return existing;
    }

    rejectedScriptsMemCache.set(schoolId, items);
    const db = await getSqliteDb();
    if (!db) {
        try {
            const { Store } = await import("@tauri-apps/plugin-store");
            const store = await Store.load("settings.json");
            await store.set(`rejected_scripts_${schoolId}`, items);
            await store.save();
        } catch {
            if (typeof localStorage !== "undefined") {
                localStorage.setItem(
                    `omr_rejected_scripts_${schoolId}`,
                    JSON.stringify(items)
                );
            }
        }
        return items;
    }

    await db.execute(`DELETE FROM rejected_scripts WHERE school_id = ?`, [schoolId]);
    const REJECTED_BATCH_SIZE = 35;
    for (let offset = 0; offset < items.length; offset += REJECTED_BATCH_SIZE) {
        const batch = items.slice(offset, offset + REJECTED_BATCH_SIZE);
        const placeholders = batch
            .map(() => `(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .join(", ");
        const values: unknown[] = [];
        for (const r of batch) {
            values.push(
                r.id,
                schoolId,
                r.examId,
                r.examCode,
                r.examTitle,
                r.subjectName || null,
                r.studentId || null,
                r.studentIdentifier,
                r.studentName,
                r.sheetBarcode || null,
                JSON.stringify(r.answers || {}),
                r.rawScore,
                r.totalMarks,
                r.percentage,
                r.grade || null,
                r.correctCount,
                r.wrongCount,
                r.blankCount,
                r.invalidCount,
                r.rejectionReason,
                r.rejectedByName || null,
                r.rejectedAt,
                r.syncedAt || null
            );
        }
        await db.execute(
            `INSERT INTO rejected_scripts (
                id, school_id, exam_id, exam_code, exam_title, subject_name,
                student_id, student_identifier, student_name, sheet_barcode,
                answers_json, raw_score, total_marks, percentage, grade,
                correct_count, wrong_count, blank_count, invalid_count,
                rejection_reason, rejected_by_name, rejected_at, synced_at
            ) VALUES ${placeholders}`,
            values
        );
    }
    return items;
}

export async function removeRejectedScriptForCandidate(
    schoolId: string,
    examId: string,
    studentIdentifier: string,
    sheetBarcode?: string
): Promise<RejectedCloudScriptRecord[]> {
    const current = await loadRejectedScripts(schoolId);
    const cleanIdent = studentIdentifier.trim().toLowerCase();
    const cleanBc = (sheetBarcode || "").trim().toUpperCase();
    const filtered = current.filter((r) => {
        if (r.examId !== examId) return true;
        if (cleanIdent && r.studentIdentifier.trim().toLowerCase() === cleanIdent) {
            return false;
        }
        if (cleanBc && (r.sheetBarcode || "").trim().toUpperCase() === cleanBc) {
            return false;
        }
        return true;
    });
    if (filtered.length === current.length) return current;
    return saveRejectedScripts(schoolId, filtered);
}

export async function appendLocalAuditLog(
    schoolId: string | null,
    userId: string | null,
    action: string,
    details: Record<string, unknown> = {}
): Promise<void> {
    const db = await getSqliteDb();
    if (!db) return;
    try {
        await db.execute(
            `INSERT INTO audit_logs (school_id, user_id, action, details_json, created_at) VALUES (?, ?, ?, ?, ?)`,
            [schoolId, userId, action, JSON.stringify(details), new Date().toISOString()]
        );
    } catch {
        // Ignore audit log failure
    }
}

