import { AppConfig } from '@/config/env';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const LEVEL_COLOR: Record<LogLevel, string> = {
  debug: '\x1b[36m', // Cyan
  info: '\x1b[32m',  // Green
  warn: '\x1b[33m',  // Yellow
  error: '\x1b[31m', // Red
};

const RESET = '\x1b[0m';

function shouldLog(level: LogLevel): boolean {
  return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[AppConfig.logLevel];
}

function formatMessage(module: string, level: LogLevel, message: string): string {
  const ts = new Date().toISOString();
  const isDev = AppConfig.environment === 'development';

  if (isDev) {
    const color = LEVEL_COLOR[level];
    return `${color}[${level.toUpperCase()}]${RESET} ${RESET}[${module}] ${message}`;
  }

  // Production: structured JSON
  return JSON.stringify({ ts, level, module, message });
}

export interface Logger {
  debug: (message: string, ...args: unknown[]) => void;
  info: (message: string, ...args: unknown[]) => void;
  warn: (message: string, ...args: unknown[]) => void;
  error: (message: string, ...args: unknown[]) => void;
  create: (submodule: string) => Logger;
}

function createLogger(module: string): Logger {
  const log =
    (level: LogLevel) =>
    (message: string, ...args: unknown[]) => {
      if (!shouldLog(level)) return;
      const formatted = formatMessage(module, level, message);
      if (level === 'error') {
        console.error(formatted, ...args); // eslint-disable-line no-console
      } else if (level === 'warn') {
        console.warn(formatted, ...args); // eslint-disable-line no-console
      } else {
        // eslint-disable-next-line no-console
        console.log(formatted, ...args);
      }
    };

  return {
    debug: log('debug'),
    info: log('info'),
    warn: log('warn'),
    error: log('error'),
    create: (submodule: string) => createLogger(`${module}:${submodule}`),
  };
}

/** Root logger — use logger.create('ModuleName') in each file */
export const logger = createLogger('GenAlphaOMR');
