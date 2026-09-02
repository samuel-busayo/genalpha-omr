import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { DatabaseProvider, useDatabase } from '@/providers/DatabaseProvider';
import { QueryProvider } from '@/providers/QueryProvider';
import { ThemeProvider, useTheme } from '@/providers/ThemeProvider';
import { FeatureFlagProvider } from '@/providers/FeatureFlagProvider';
import { initFileSystem } from '@/storage/filesystem';
import { useAuthStore } from '@/store/authStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useDeviceStore } from '@/store/deviceStore';
import { useConnectivityStore } from '@/store/connectivityStore';
import { useBiometricStore } from '@/store/biometricStore';
import { usePermissionStore } from '@/store/permissionStore';
import { registerGlobalErrorHandler } from '@/utils/errorHandler';
import { logger } from '@/utils/logger';

const log = logger.create('RootLayout');

// Keep splash screen visible until initialization completes
SplashScreen.preventAutoHideAsync().catch((err) => {
  log.error('Splash screen prevent hide failed', err);
});

// Register global error trackers early
registerGlobalErrorHandler();

function InitialisationGate({ children }: { children: React.ReactNode }) {
  const { isReady: isDatabaseReady } = useDatabase();
  const { isReady: isThemeReady } = useTheme();
  const authStore = useAuthStore();
  const settingsStore = useSettingsStore();
  const deviceStore = useDeviceStore();
  const connectivityStore = useConnectivityStore();
  const biometricStore = useBiometricStore();
  const permissionStore = usePermissionStore();

  const [isFsReady, setIsFsReady] = useState(false);
  const segments = useSegments();
  const router = useRouter();

  // 1. Bootstrap all services and stores in priority order
  useEffect(() => {
    (async () => {
      try {
        // Phase 1: File system
        await initFileSystem();
        setIsFsReady(true);

        // Phase 2: Core stores (auth + settings in parallel)
        await Promise.all([
          authStore.initialise(),
          settingsStore.initialise(),
        ]);

        // Phase 3: Device identity (non-blocking for auth)
        await deviceStore.initialise();

        // Phase 4: Connectivity, biometrics, permissions (parallel — all non-blocking)
        await Promise.all([
          connectivityStore.initialise(),
          biometricStore.initialise(),
          permissionStore.initialise(),
        ]);

      } catch (err) {
        log.error('Bootstrap pipeline failed', err);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isFullyReady =
    isDatabaseReady &&
    isThemeReady &&
    isFsReady &&
    authStore.isInitialised &&
    settingsStore.isInitialised;

  // 2. Control splash screen visibility
  useEffect(() => {
    if (isFullyReady) {
      log.info('System bootstrap complete — hiding splash screen');
      SplashScreen.hideAsync().catch((err) => {
        log.error('Splash screen hide failed', err);
      });
    }
  }, [isFullyReady]);

  // 3. Navigation guard — handles initial route
  useEffect(() => {
    if (!isFullyReady) return;

    const inAuthGroup = segments[0] === '(auth)';
    const authenticated = authStore.isAuthenticated;

    if (!authenticated && !inAuthGroup) {
      log.info('Unauthenticated — redirecting to login');
      router.replace('/(auth)/login');
    } else if (authenticated && inAuthGroup) {
      log.info('Authenticated — redirecting to dashboard');
      router.replace('/(app)/dashboard');
    }
  }, [isFullyReady, authStore.isAuthenticated, segments, router]);

  if (!isFullyReady) {
    return <View style={{ flex: 1, backgroundColor: '#570013' }} />;
  }

  return <>{children}</>;
}
export default function RootLayout() {
  return (
    <ErrorBoundary>
      <QueryProvider>
        <DatabaseProvider>
          <ThemeProvider>
            <FeatureFlagProvider>
              <InitialisationGate>
                <StatusBar style="light" />
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="(auth)" options={{ headerShown: false }} />
                  <Stack.Screen name="(app)" options={{ headerShown: false }} />
                  <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
                  <Stack.Screen name="+not-found" options={{ title: 'Oops!' }} />
                </Stack>
              </InitialisationGate>
            </FeatureFlagProvider>
          </ThemeProvider>
        </DatabaseProvider>
      </QueryProvider>
    </ErrorBoundary>
  );
}
