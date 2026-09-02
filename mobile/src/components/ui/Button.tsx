import React from 'react';
import {
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  ViewStyle,
  TextStyle,
  StyleProp,
} from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { COMPONENT_PADDING, RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

export interface ButtonProps {
  label?: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'outlined' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  iconPosition = 'left',
  style,
  labelStyle,
  accessibilityLabel,
  accessibilityHint,
}: ButtonProps) {
  const { colors } = useTheme();

  // ─── Styles Resolution ──────────────────────────────────────────────────────
  const getVariantStyles = (): { button: ViewStyle; text: TextStyle } => {
    switch (variant) {
      case 'secondary':
        return {
          button: {
            backgroundColor: colors.secondary,
            borderWidth: 0,
          },
          text: {
            color: colors.onSecondary,
          },
        };
      case 'outlined':
        return {
          button: {
            backgroundColor: 'transparent',
            borderWidth: 1.5,
            borderColor: colors.outline,
          },
          text: {
            color: colors.primary,
          },
        };
      case 'ghost':
        return {
          button: {
            backgroundColor: 'transparent',
            borderWidth: 0,
          },
          text: {
            color: colors.primary,
          },
        };
      case 'primary':
      default:
        return {
          button: {
            backgroundColor: colors.primary,
            borderWidth: 0,
          },
          text: {
            color: colors.onPrimary,
          },
        };
    }
  };

  const variantStyles = getVariantStyles();

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.button,
        {
          borderRadius: RADIUS.md,
          paddingVertical: COMPONENT_PADDING.button.vertical,
          paddingHorizontal: COMPONENT_PADDING.button.horizontal,
          opacity: disabled ? 0.38 : 1,
        },
        variantStyles.button,
        style,
      ]}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'outlined' || variant === 'ghost' ? colors.primary : colors.onPrimary}
        />
      ) : (
        <>
          {icon && iconPosition === 'left' && icon}
          {label ? (
            <Text
              style={[
                styles.text,
                {
                  fontFamily: FONT_FAMILY.medium,
                  fontSize: TYPOGRAPHY.labelLarge.fontSize,
                  fontWeight: TYPOGRAPHY.labelLarge.fontWeight,
                  lineHeight: TYPOGRAPHY.labelLarge.lineHeight,
                  marginHorizontal: icon ? 8 : 0,
                },
                variantStyles.text,
                labelStyle,
              ]}
            >
              {label}
            </Text>
          ) : null}
          {icon && iconPosition === 'right' && icon}
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44, // Touch target guideline compliant
  },
  text: {
    textAlign: 'center',
  },
});
