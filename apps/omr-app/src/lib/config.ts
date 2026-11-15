/**
 * Centralized environment configuration for the GenAlpha OMR Examiner App (Tauri v2).
 */

const DEV_API = "http://localhost:3001";
const PROD_API = "https://genalpha-omr-api.onrender.com";

const DEV_PORTAL = "http://localhost:3000";
const PROD_PORTAL = "https://genalphaomr.com";

/** Base URL of the companion API server (no trailing slash) */
export const API_BASE_URL: string =
    (import.meta.env.VITE_API_BASE_URL as string) ||
    (import.meta.env.DEV ? DEV_API : PROD_API);

/** Base URL of the Next.js web portal (also provides fallback /api/omr/* routes) */
export const PORTAL_BASE_URL: string =
    (import.meta.env.VITE_PORTAL_BASE_URL as string) ||
    (import.meta.env.DEV ? DEV_PORTAL : PROD_PORTAL);

/** Pre-built endpoint constants */
export const ENDPOINTS = {
    auth: `${API_BASE_URL}/api/omr/auth`,
    authFallback: `${PORTAL_BASE_URL}/api/omr/auth`,
    provision: (subdomain: string) => `${API_BASE_URL}/api/omr/provision/${subdomain}`,
    provisionFallback: (subdomain: string) => `${PORTAL_BASE_URL}/api/omr/provision/${subdomain}`,
    exams: (schoolId: string) => `${API_BASE_URL}/api/omr/exams?schoolId=${encodeURIComponent(schoolId)}`,
    examsFallback: (schoolId: string) =>
        `${PORTAL_BASE_URL}/api/omr/exams?schoolId=${encodeURIComponent(schoolId)}`,
    resultsIngest: `${API_BASE_URL}/api/omr/results/ingest`,
    resultsIngestFallback: `${PORTAL_BASE_URL}/api/omr/results/ingest`,
    examinerHistory: (examinerId: string, schoolId: string) =>
        `${API_BASE_URL}/api/omr/examiners/${encodeURIComponent(examinerId)}/history?schoolId=${encodeURIComponent(schoolId)}`,
    examinerHistoryFallback: (examinerId: string, schoolId: string) =>
        `${PORTAL_BASE_URL}/api/omr/examiners/${encodeURIComponent(examinerId)}/history?schoolId=${encodeURIComponent(schoolId)}`,
    examDetail: (examId: string) => `${API_BASE_URL}/api/omr/exams/${examId}`,
    submissions: `${API_BASE_URL}/api/omr/results/ingest`,
    studentHistory: (id: string) => `${API_BASE_URL}/api/omr/examiners/${id}/history`,
    logs: `${API_BASE_URL}/api/omr/logs`,
    version: `${API_BASE_URL}/api/omr/version`,
} as const;

if (import.meta.env.DEV) {
    console.info(`[OMR-App] Running in DEV mode → API: ${API_BASE_URL} | Portal: ${PORTAL_BASE_URL}`);
} else {
    console.info(`[OMR-App] Running in PRODUCTION mode → API: ${API_BASE_URL}`);
}
