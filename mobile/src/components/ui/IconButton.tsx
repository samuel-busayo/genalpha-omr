import React from 'react';
import {
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  ViewStyle,
  StyleProp,
} from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { RADIUS } from '@/theme';

interface IconButtonProps {
  icon: React.ReactNode;
  onPress?: () => void;
  variant?: 'filled' | 'tonal' | 'outlined' | 'standard';
  disabled?: boolean;
  loading?: boolean;
  size?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel: string;
}

export function IconButton({
  icon,
  onPress,
  variant = 'standard',
  disabled = false,
  loading = false,
  size = 44, // Default touch target size
  style,
  accessibilityLabel,
}: IconButtonProps) {
  const { colors } = useTheme();

  const getVariantStyles = (): ViewStyle => {
    switch (variant) {
      case 'filled':
        return {
          backgroundColor: colors.primary,
        };
      case 'tonal':
        return {
          backgroundColor: colors.surfaceVariant,
        };
      case 'outlined':
        return {
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          borderColor: colors.outline,
        };
      case 'standard':
      default:
        return {
          backgroundColor: 'transparent',
        };
    }
  };

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.button,
        {
          width: size,
          height: size,
          borderRadius: RADIUS.full,
          opacity: disabled ? 0.38 : 1,
        },
        getVariantStyles(),
        style,
      ]}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      accessibilityLabel={accessibilityLabel}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'filled' ? colors.onPrimary : colors.primary}
        />
      ) : (
        icon
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
