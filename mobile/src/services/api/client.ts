import axios, { AxiosInstance } from 'axios';
import { Platform } from 'react-native';

import { AppConfig } from '@/config/env';
import { logger } from '@/utils/logger';
import { setupInterceptors } from './interceptors';

const log = logger.create('ApiClient');

/**
 * Base Axios instance.
 *
 * Extended in Phase M2 with:
 * - Device ID header (X-Device-ID)
 * - Tenant ID header (X-Tenant-ID)
 * - Correlation ID header (X-Correlation-ID, per-request UUID)
 * - Platform header (X-Platform)
 * - App Version header (X-App-Version)
 * - Retry strategy is handled in interceptors
 */
function createApiClient(): AxiosInstance {
  const client = axios.create({
    baseURL: AppConfig.apiBaseUrl,
    timeout: AppConfig.requestTimeoutMs,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Platform': Platform.OS,
      'X-App-Version': AppConfig.appVersion,
    },
  });

  // Setup auth / retry interceptors
  setupInterceptors(client);

  log.info(`API client created → ${AppConfig.apiBaseUrl}`);
  return client;
}

export const apiClient = createApiClient();
