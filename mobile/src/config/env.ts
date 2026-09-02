import { z } from 'zod';

/**
 * Typed, validated environment configuration.
 * All EXPO_PUBLIC_ variables are inlined at build time.
 */

const envSchema = z.object({
  apiBaseUrl: z.string().url(),
  syncUrl: z.string().min(1),
  visionProvider: z.enum(['local', 'cloud']),
  environment: z.enum(['development', 'production', 'test']),
  buildMode: z.enum(['debug', 'release']),
  logLevel: z.enum(['debug', 'info', 'warn', 'error']),
  appVersion: z.string().min(1),
  buildNumber: z.string().min(1),
  requestTimeoutMs: z.number().int().positive(),
  maxRetryAttempts: z.number().int().nonnegative(),
});

export type AppConfig = z.infer<typeof envSchema>;

function parseConfig(): AppConfig {
  const raw = {
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:8000',
    syncUrl: process.env.EXPO_PUBLIC_SYNC_URL ?? 'ws://localhost:8000/ws/sync',
    visionProvider: process.env.EXPO_PUBLIC_VISION_PROVIDER ?? 'local',
    environment: process.env.EXPO_PUBLIC_ENVIRONMENT ?? 'development',
    buildMode: process.env.EXPO_PUBLIC_BUILD_MODE ?? 'debug',
    logLevel: process.env.EXPO_PUBLIC_LOG_LEVEL ?? 'debug',
    appVersion: process.env.EXPO_PUBLIC_APP_VERSION ?? '1.0.0',
    buildNumber: process.env.EXPO_PUBLIC_BUILD_NUMBER ?? '1',
    requestTimeoutMs: Number(process.env.EXPO_PUBLIC_REQUEST_TIMEOUT_MS ?? 30000),
    maxRetryAttempts: Number(process.env.EXPO_PUBLIC_MAX_RETRY_ATTEMPTS ?? 3),
  };

  const result = envSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`[Config] Invalid environment configuration:\n${result.error.message}`);
  }
  return result.data;
}

export const AppConfig = parseConfig();

export const isDev = AppConfig.environment === 'development';
export const isProd = AppConfig.environment === 'production';
export const isDebug = AppConfig.buildMode === 'debug';
