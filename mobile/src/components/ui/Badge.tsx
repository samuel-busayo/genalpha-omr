import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { COMPONENT_PADDING, RADIUS, TYPOGRAPHY } from '@/theme';

interface BadgeProps {
  label: string | number;
  variant?: 'primary' | 'secondary' | 'error' | 'success';
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, variant = 'primary', style }: BadgeProps) {
  const { colors } = useTheme();

  const getVariantColors = () => {
    switch (variant) {
      case 'secondary':
        return {
          bg: colors.secondaryContainer,
          text: colors.onSecondaryContainer,
        };
      case 'error':
        return {
          bg: colors.errorContainer,
          text: colors.onErrorContainer,
        };
      case 'success':
        return {
          bg: colors.successContainer,
          text: colors.onSuccessContainer,
        };
      case 'primary':
      default:
        return {
          bg: colors.primaryContainer,
          text: colors.onPrimaryContainer,
        };
    }
  };

  const { bg, text } = getVariantColors();

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: bg,
          borderRadius: RADIUS.full,
          paddingVertical: COMPONENT_PADDING.badge.vertical,
          paddingHorizontal: COMPONENT_PADDING.badge.horizontal,
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.text,
          {
            color: text,
            fontSize: TYPOGRAPHY.labelSmall.fontSize,
            fontWeight: TYPOGRAPHY.labelSmall.fontWeight,
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    textAlign: 'center',
  },
});
