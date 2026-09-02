// ============================================================
// Button — Reusable primitives for primary, secondary, FAB
// Supports reanimated pressed state and micro-interactions
// ============================================================

import React from 'react';
import {
  Text,
  ActivityIndicator,
  StyleSheet,
  ViewStyle,
  TextStyle,
  StyleProp,
  Pressable,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { COMPONENT_PADDING, RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

export interface ButtonProps {
  label?: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'outlined' | 'ghost' | 'icon' | 'fab';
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
  const { colors, reducedMotion } = useTheme();
  const scale = useSharedValue(1);

  // Animated style for scale on press
  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ scale: scale.value }],
    };
  }, []);

  const handlePressIn = () => {
    if (disabled || loading || reducedMotion) return;
    scale.value = withSpring(0.96, { damping: 10, stiffness: 300 });
  };

  const handlePressOut = () => {
    if (disabled || loading || reducedMotion) return;
    scale.value = withSpring(1, { damping: 10, stiffness: 300 });
  };

  const getVariantStyles = (): { button: ViewStyle; text: TextStyle } => {
    switch (variant) {
      case 'secondary':
        return {
          button: { backgroundColor: colors.secondary, borderWidth: 0 },
          text: { color: colors.onSecondary },
        };
      case 'outlined':
        return {
          button: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.outline },
          text: { color: colors.primary },
        };
      case 'ghost':
        return {
          button: { backgroundColor: 'transparent', borderWidth: 0 },
          text: { color: colors.primary },
        };
      case 'icon':
        return {
          button: { backgroundColor: 'transparent', borderWidth: 0, paddingHorizontal: 8, paddingVertical: 8, minWidth: 44, minHeight: 44 },
          text: { color: colors.primary },
        };
      case 'fab':
        return {
          button: {
            backgroundColor: colors.primary,
            borderWidth: 0,
            borderRadius: 28,
            width: 56,
            height: 56,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 4.65,
            elevation: 8,
          },
          text: { color: colors.onPrimary },
        };
      case 'primary':
      default:
        return {
          button: { backgroundColor: colors.primary, borderWidth: 0 },
          text: { color: colors.onPrimary },
        };
    }
  };

  const variantStyles = getVariantStyles();

  return (
    <Animated.View style={[animatedStyle, variant === 'fab' ? styles.fabContainer : null]}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled || loading}
        style={[
          styles.button,
          {
            borderRadius: variant === 'fab' ? 28 : RADIUS.md,
            paddingVertical: variant === 'fab' || variant === 'icon' ? 0 : COMPONENT_PADDING.button.vertical,
            paddingHorizontal: variant === 'fab' || variant === 'icon' ? 0 : COMPONENT_PADDING.button.horizontal,
            opacity: disabled ? 0.38 : 1,
          },
          variantStyles.button,
          style,
        ]}
        accessibilityRole="button"
        accessibilityState={{ disabled: disabled || loading }}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint}
      >
        {loading ? (
          <ActivityIndicator
            size="small"
            color={variant === 'outlined' || variant === 'ghost' || variant === 'icon' ? colors.primary : colors.onPrimary}
          />
        ) : (
          <>
            {icon && iconPosition === 'left' && icon}
            {label && variant !== 'fab' && variant !== 'icon' ? (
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
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44, // WCAG AA minimum target
  },
  fabContainer: {
    alignSelf: 'center',
  },
  text: {
    textAlign: 'center',
  },
});
