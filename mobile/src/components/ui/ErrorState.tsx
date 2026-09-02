import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { AlertCircle } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { TYPOGRAPHY } from '@/theme';
import { Button } from './Button';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function ErrorState({
  title = 'Something Went Wrong',
  message,
  onRetry,
  style,
}: ErrorStateProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, style]}>
      <View style={[styles.iconWrapper, { backgroundColor: colors.errorContainer }]}>
        <AlertCircle size={32} color={colors.error} />
      </View>
      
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
          styles.message,
          {
            color: colors.onSurfaceVariant,
            fontSize: TYPOGRAPHY.bodyMedium.fontSize,
          },
        ]}
      >
        {message}
      </Text>
      
      {onRetry && (
        <Button
          label="Try Again"
          onPress={onRetry}
          variant="outlined"
          style={styles.retryButton}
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
  iconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
    maxWidth: 280,
  },
  retryButton: {
    minWidth: 160,
  },
});
