/**
 * API client — typed Axios instance for all backend requests.
 *
 * Features:
 * - Base URL from environment variable
 * - Automatic Authorization header injection from local storage
 * - Response unwrapping (extracts `data` from API envelope)
 * - Automatic token refresh on 401 responses
 * - Standardized error shape re-throw
 */

import axios from "axios";
import type {
  AxiosError,
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
} from "axios";

// ── API Response Envelope ─────────────────────────────────────────────────────

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

// ── API Error ─────────────────────────────────────────────────────────────────

export class ApiError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(
    code: string,
    message: string,
    status: number
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

// ── Token management ──────────────────────────────────────────────────────────

const TOKEN_KEY = "omr_access_token";
const REFRESH_TOKEN_KEY = "omr_refresh_token";

export const tokenStorage = {
  getAccessToken: () => localStorage.getItem(TOKEN_KEY),
  setAccessToken: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  setRefreshToken: (token: string) =>
    localStorage.setItem(REFRESH_TOKEN_KEY, token),
  clear: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

// ── Axios instance ────────────────────────────────────────────────────────────

const BASE_URL =
  import.meta.env.VITE_API_URL || "/api/v1";

function createApiClient(): AxiosInstance {
  const instance = axios.create({
    baseURL: BASE_URL,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    timeout: 30_000,
  });

  // ── Request interceptor — inject Bearer token ──────────────────────────────
  instance.interceptors.request.use((config) => {
    const token = tokenStorage.getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  // ── Response interceptor — unwrap envelope, handle 401 ─────────────────────
  instance.interceptors.response.use(
    (response: AxiosResponse<ApiResponse<unknown>>) => {
      // The actual data is nested inside the `data` field of the envelope
      return response;
    },
    async (error: AxiosError<ApiErrorResponse>) => {
      const originalRequest = error.config as (AxiosRequestConfig & {
        _retry?: boolean;
      }) | undefined;

      if (!originalRequest) {
        throw error;
      }

      // Attempt token refresh on 401 (once)
      if (
        error.response?.status === 401 &&
        !originalRequest._retry &&
        !originalRequest.url?.endsWith("/auth/refresh")
      ) {
        originalRequest._retry = true;
        const refreshToken = tokenStorage.getRefreshToken();

        if (refreshToken) {
          try {
            const { data } = await axios.post<
              ApiSuccessResponse<{ access_token: string; refresh_token: string }>
            >(`${BASE_URL}/auth/refresh`, { refresh_token: refreshToken });

            tokenStorage.setAccessToken(data.data.access_token);
            tokenStorage.setRefreshToken(data.data.refresh_token);

            // Retry original request
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${data.data.access_token}`;
            }
            return instance(originalRequest);
          } catch {
            // Refresh failed — clear tokens and redirect to login
            tokenStorage.clear();
            window.location.href = "/login";
          }
        } else {
          tokenStorage.clear();
          window.location.href = "/login";
        }
      }

      // Normalise error
      const apiError = error.response?.data;
      if (apiError && !apiError.success) {
        throw new ApiError(
          apiError.error.code,
          apiError.error.message,
          error.response?.status ?? 0
        );
      }

      throw new ApiError(
        "NETWORK_ERROR",
        error.message || "A network error occurred.",
        0
      );
    }
  );

  return instance;
}

export const apiClient = createApiClient();

// ── Typed request helpers ──────────────────────────────────────────────────────

export async function apiGet<T>(url: string, params?: object): Promise<T> {
  const response = await apiClient.get<any>(url, { params });
  if (response.data && typeof response.data === "object" && "success" in response.data && "data" in response.data) {
    return response.data.data;
  }
  return response.data;
}

export async function apiPost<T>(url: string, body?: unknown): Promise<T> {
  const response = await apiClient.post<any>(url, body);
  if (response.data && typeof response.data === "object" && "success" in response.data && "data" in response.data) {
    return response.data.data;
  }
  return response.data;
}

export async function apiPut<T>(url: string, body?: unknown): Promise<T> {
  const response = await apiClient.put<any>(url, body);
  if (response.data && typeof response.data === "object" && "success" in response.data && "data" in response.data) {
    return response.data.data;
  }
  return response.data;
}

export async function apiPatch<T>(url: string, body?: unknown): Promise<T> {
  const response = await apiClient.patch<any>(url, body);
  if (response.data && typeof response.data === "object" && "success" in response.data && "data" in response.data) {
    return response.data.data;
  }
  return response.data;
}

export async function apiDelete<T>(url: string): Promise<T> {
  const response = await apiClient.delete<any>(url);
  if (response.data && typeof response.data === "object" && "success" in response.data && "data" in response.data) {
    return response.data.data;
  }
  return response.data;
}
