import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { TYPOGRAPHY } from '@/theme';
import { Button } from './Button';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  style,
}: EmptyStateProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, style]}>
      {icon && <View style={styles.iconContainer}>{icon}</View>}
      
      <Text
        style={[
          styles.title,
          {
            color: colors.onSurface,
            fontSize: TYPOGRAPHY.titleMedium.fontSize,
            fontWeight: TYPOGRAPHY.titleMedium.fontWeight,
          },
        ]}
      >
        {title}
      </Text>
      
      <Text
        style={[
          styles.description,
          {
            color: colors.onSurfaceVariant,
            fontSize: TYPOGRAPHY.bodyMedium.fontSize,
          },
        ]}
      >
        {description}
      </Text>
      
      {actionLabel && onAction && (
        <Button
          label={actionLabel}
          onPress={onAction}
          variant="primary"
          style={styles.actionButton}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainer: {
    marginBottom: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
    maxWidth: 280,
  },
  actionButton: {
    minWidth: 160,
  },
});
