import { logger } from '@/utils/logger';

const log = logger.create('GlobalErrorHandler');

/**
 * Register global crash hooks for uncaught exceptions or promises.
 * Ensure it runs early in the app layout file.
 */
export function registerGlobalErrorHandler(): void {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Promise = require('promise/setimmediate/rejection-tracking');
  
  Promise.enable({
    allRejections: true,
    onUnhandled: (id: string, error: unknown) => {
      log.error(`Uncaught Promise Rejection (id: ${id})`, error);
    },
    onHandled: (id: string) => {
      log.info(`Handled Promise Rejection (id: ${id})`);
    },
  });

  // Handle global JS errors (e.g. out of memory, thread blocks)
  const originalHandler = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error: Error, isFatal?: boolean) => {
    log.error(`Global unhandled error caught (Fatal: ${!!isFatal})`, error);
    
    // Pass execution back to standard overlay or crash boundary
    if (originalHandler) {
      originalHandler(error, isFatal);
    }
  });
  
  log.info('Global error exception trackers attached');
}
