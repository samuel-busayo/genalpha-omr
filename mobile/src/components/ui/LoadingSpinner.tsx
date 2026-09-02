import React from 'react';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { TYPOGRAPHY } from '@/theme';

interface LoadingSpinnerProps {
  label?: string;
  size?: 'small' | 'large';
  overlay?: boolean;
}

export function LoadingSpinner({
  label,
  size = 'large',
  overlay = false,
}: LoadingSpinnerProps) {
  const { colors } = useTheme();

  const content = (
    <View style={styles.content}>
      <ActivityIndicator size={size} color={colors.primary} />
      {label && (
        <Text
          style={[
            styles.label,
            {
              color: colors.onSurfaceVariant,
              fontSize: TYPOGRAPHY.bodyMedium.fontSize,
              fontWeight: TYPOGRAPHY.bodyMedium.fontWeight,
            },
          ]}
        >
          {label}
        </Text>
      )}
    </View>
  );

  if (overlay) {
    return (
      <View style={[styles.overlay, { backgroundColor: colors.scrim }]}>
        <View style={[styles.overlayCard, { backgroundColor: colors.surface }]}>
          {content}
        </View>
      </View>
    );
  }

  return <View style={styles.container}>{content}</View>;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  overlayCard: {
    padding: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    marginTop: 12,
    textAlign: 'center',
  },
});
