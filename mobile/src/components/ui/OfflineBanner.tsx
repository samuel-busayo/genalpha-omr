import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { WifiOff } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { useNetworkStore } from '@/store/networkStore';
import { COMPONENT_PADDING, TYPOGRAPHY } from '@/theme';

export function OfflineBanner() {
  const { colors } = useTheme();
  const isOnline = useNetworkStore((state) => state.isOnline);

  if (isOnline) return null;

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: colors.errorContainer,
          paddingVertical: COMPONENT_PADDING.badge.vertical * 1.5,
          paddingHorizontal: COMPONENT_PADDING.badge.horizontal,
        },
      ]}
      accessibilityRole="alert"
    >
      <WifiOff size={16} color={colors.onErrorContainer} style={styles.icon} />
      <Text
        style={[
          styles.text,
          {
            color: colors.onErrorContainer,
            fontSize: TYPOGRAPHY.labelSmall.fontSize,
            fontWeight: TYPOGRAPHY.labelSmall.fontWeight,
          },
        ]}
      >
        Offline Mode — Scans will be queued locally for upload
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    marginRight: 8,
  },
  text: {
    textAlign: 'center',
  },
});
