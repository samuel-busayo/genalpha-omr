import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useConnectivityStore } from '@/store/connectivityStore';
import { useTheme } from '@/providers/ThemeProvider';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';

interface NetworkGuardProps {
  children: React.ReactNode;
  /** If true, show an offline warning banner but still render children (degraded mode) */
  allowOffline?: boolean;
  /** Custom message when offline */
  offlineMessage?: string;
}

/**
 * NetworkGuard — Shows an offline banner or blocks rendering when no connectivity.
 * By default in offline mode it blocks rendering. Set allowOffline=true for degraded mode.
 */
export function NetworkGuard({
  children,
  allowOffline = false,
  offlineMessage = 'You are offline. Some features are unavailable.',
}: NetworkGuardProps) {
  const { isOnline } = useConnectivityStore();
  const { colors } = useTheme();

  if (!isOnline && !allowOffline) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.banner, { backgroundColor: colors.errorContainer }]}>
          <Text style={[styles.text, { color: colors.onErrorContainer }]}>
            {offlineMessage}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <>
      {!isOnline && allowOffline && (
        <View style={[styles.banner, { backgroundColor: colors.errorContainer }]}>
          <Text style={[styles.text, { color: colors.onErrorContainer }]}>
            {offlineMessage}
          </Text>
        </View>
      )}
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  banner: {
    padding: 12,
    alignItems: 'center',
    width: '100%',
  },
  text: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
  },
});
