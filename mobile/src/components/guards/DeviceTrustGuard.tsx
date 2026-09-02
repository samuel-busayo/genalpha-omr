import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useDeviceStore } from '@/store/deviceStore';
import { useTheme } from '@/providers/ThemeProvider';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';

/**
 * DeviceTrustGuard — Ensures device identity is initialized before rendering.
 * Shows a loading state during initialization.
 */
export function DeviceTrustGuard({ children }: { children: React.ReactNode }) {
  const { isInitialised, device } = useDeviceStore();
  const { colors } = useTheme();

  if (!isInitialised) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={[styles.text, { color: colors.onSurfaceVariant }]}>
          Initialising device...
        </Text>
      </View>
    );
  }

  if (!device) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={[styles.text, { color: colors.error }]}>
          Failed to initialize device identity. Please restart the app.
        </Text>
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  text: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    fontFamily: FONT_FAMILY.regular,
  },
});
