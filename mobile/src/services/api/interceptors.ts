import { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import * as Crypto from 'expo-crypto';

import { useAuthStore } from '@/store/authStore';
import { logger } from '@/utils/logger';
import { ApiError, normaliseError } from './errors';

const log = logger.create('ApiInterceptors');

// Prevent concurrent refreshes by queuing calls
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (token) {
      prom.resolve(token);
    } else {
      prom.reject(error);
    }
  });
  failedQueue = [];
};

/** Generate a UUID v4 correlation ID for request tracing */
async function generateCorrelationId(): Promise<string> {
  try {
    return await Crypto.randomUUID();
  } catch {
    // Fallback for environments without crypto
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

/** Exponential backoff delay */
function backoffDelay(attempt: number): Promise<void> {
  const ms = Math.min(1000 * Math.pow(2, attempt), 8000);
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function setupInterceptors(client: AxiosInstance): void {
  // ─── Request Interceptor: Auth + Device + Tenant + Correlation ──────────────
  client.interceptors.request.use(
    async (config: InternalAxiosRequestConfig) => {
      const { accessToken } = useAuthStore.getState();

      if (accessToken && config.headers) {
        config.headers.Authorization = `Bearer ${accessToken}`;
      }

      // Inject correlation ID for request tracing
      if (config.headers) {
        config.headers['X-Correlation-ID'] = await generateCorrelationId();
      }

      // Inject device/tenant IDs from stores (lazy imports to avoid circular)
      try {
        const { useDeviceStore } = await import('@/store/deviceStore');
        const { device } = useDeviceStore.getState();
        if (device?.uuid && config.headers) {
          config.headers['X-Device-ID'] = device.uuid;
        }
      } catch {
        // Device store may not be initialized yet on first requests
      }

      try {
        const { session } = useAuthStore.getState();
        if (session?.tenantId && config.headers) {
          config.headers['X-Tenant-ID'] = session.tenantId;
        }
      } catch {
        // Session may not be initialized
      }

      log.debug(`→ ${config.method?.toUpperCase()} ${config.url}`);
      return config;
    },
    (error: unknown) => {
      log.error('Request setup failed', error);
      return Promise.reject(normaliseError(error));
    },
  );

  // ─── Response Interceptor: Error Normalisation + Token Refresh ───────────────
  client.interceptors.response.use(
    (response) => {
      log.debug(`← ${response.status} ${response.config.url}`);
      return response;
    },
    async (error: AxiosError) => {
      const originalRequest = error.config as InternalAxiosRequestConfig & {
        _retry?: boolean;
        _retryCount?: number;
      };

      // Network timeout / no response
      if (!error.response) {
        log.warn(`Network error: ${error.message}`);
        return Promise.reject(normaliseError(error));
      }

      // Retry 5xx errors with exponential backoff (max 3 attempts)
      const retryCount = originalRequest._retryCount ?? 0;
      const isServerError = error.response.status >= 500;
      if (isServerError && retryCount < 3 && !originalRequest._retry) {
        originalRequest._retryCount = retryCount + 1;
        log.warn(`Server error ${error.response.status} — retry attempt ${retryCount + 1}/3`);
        await backoffDelay(retryCount);
        return client(originalRequest);
      }

      // 401 — token refresh flow
      if (error.response.status === 401 && originalRequest && !originalRequest._retry) {
        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({
              resolve: (token: string) => {
                if (originalRequest.headers) {
                  originalRequest.headers.Authorization = `Bearer ${token}`;
                }
                resolve(client(originalRequest));
              },
              reject,
            });
          });
        }

        originalRequest._retry = true;
        isRefreshing = true;
        log.info('Access token expired — attempting refresh...');

        const { refreshToken, logout, refreshAccessToken } = useAuthStore.getState();

        if (!refreshToken) {
          log.warn('No refresh token — logging out');
          isRefreshing = false;
          await logout();
          return Promise.reject(
            new ApiError({
              message: 'Session expired. Please log in again.',
              statusCode: 401,
              errorCode: 'SESSION_EXPIRED',
            }),
          );
        }

        try {
          const response = await client.post(
            '/api/v1/auth/refresh',
            { refresh_token: refreshToken },
            { _retry: true } as unknown as InternalAxiosRequestConfig,
          );

          const { access_token, refresh_token } = response.data;
          refreshAccessToken(access_token);
          if (refresh_token) {
            useAuthStore.setState({ refreshToken: refresh_token });
          }

          processQueue(null, access_token);
          isRefreshing = false;

          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${access_token}`;
          }
          return client(originalRequest);
        } catch (refreshErr) {
          log.error('Token refresh failed — logging out', refreshErr);
          processQueue(refreshErr, null);
          isRefreshing = false;
          await logout();
          return Promise.reject(normaliseError(refreshErr));
        }
      }

      return Promise.reject(normaliseError(error));
    },
  );
}
