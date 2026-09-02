import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { AppConfig } from '@/config/env';

/**
 * Global QueryClient with production configurations:
 * - 3 retry attempts on retryable network/server errors
 * - 5 min default staleTime to avoid spamming the backend
 * - offline mutation cache support placeholders
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
        if (failureCount >= AppConfig.maxRetryAttempts) return false;
        // Check if error is custom ApiError and is retryable
        return error?.retryable ?? true;
      },
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 10 * 60 * 1000,   // 10 minutes
      refetchOnWindowFocus: false,
      refetchOnReconnect: 'always',
    },
  },
});

export function QueryProvider({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}

export { queryClient };
