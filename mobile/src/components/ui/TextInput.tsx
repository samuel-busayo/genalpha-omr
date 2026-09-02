import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput as RNTextInput,
  StyleSheet,
  ViewStyle,
  TextStyle,
  StyleProp,
  TextInputProps as RNTextInputProps,
} from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { COMPONENT_PADDING, RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

export interface TextInputProps extends RNTextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

export const TextInput = React.forwardRef<RNTextInput, TextInputProps>(
  (
    {
      label,
      error,
      helperText,
      leftIcon,
      rightIcon,
      containerStyle,
      inputStyle,
      onFocus,
      onBlur,
      ...rest
    },
    ref,
  ) => {
    const { colors } = useTheme();
    const [isFocused, setIsFocused] = useState(false);

    const handleFocus = (e: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      setIsFocused(true);
      if (onFocus) onFocus(e);
    };

    const handleBlur = (e: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      setIsFocused(false);
      if (onBlur) onBlur(e);
    };

    const getBorderColor = () => {
      if (error) return colors.error;
      if (isFocused) return colors.primary;
      return colors.outlineVariant;
    };

    return (
      <View style={[styles.container, containerStyle]}>
        {label && (
          <Text
            style={[
              styles.label,
              {
                color: error ? colors.error : colors.onSurface,
                fontSize: TYPOGRAPHY.labelMedium.fontSize,
                fontWeight: TYPOGRAPHY.labelMedium.fontWeight,
              },
            ]}
          >
            {label}
          </Text>
        )}
        
        <View
          style={[
            styles.inputWrapper,
            {
              borderColor: getBorderColor(),
              backgroundColor: colors.surface,
              borderRadius: RADIUS.md,
              paddingVertical: COMPONENT_PADDING.input.vertical,
              paddingHorizontal: COMPONENT_PADDING.input.horizontal,
              borderWidth: isFocused || error ? 2 : 1,
            },
          ]}
        >
          {leftIcon && <View style={styles.leftIcon}>{leftIcon}</View>}
          
          <RNTextInput
            ref={ref}
            style={[
              styles.input,
              {
                color: colors.onSurface,
                fontSize: TYPOGRAPHY.bodyLarge.fontSize,
                fontFamily: FONT_FAMILY.regular,
              },
              inputStyle,
            ]}
            placeholderTextColor={colors.onSurfaceVariant}
            onFocus={handleFocus}
            onBlur={handleBlur}
            accessibilityState={{ disabled: rest.editable === false }}
            {...rest}
          />
          
          {rightIcon && <View style={styles.rightIcon}>{rightIcon}</View>}
        </View>
        
        {(error || helperText) && (
          <Text
            style={[
              styles.helperText,
              {
                color: error ? colors.error : colors.onSurfaceVariant,
                fontSize: TYPOGRAPHY.labelSmall.fontSize,
              },
            ]}
          >
            {error ?? helperText}
          </Text>
        )}
      </View>
    );
  },
);

TextInput.displayName = 'TextInput';

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 16,
  },
  label: {
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  input: {
    flex: 1,
    padding: 0, // Reset default padding
    textAlignVertical: 'center',
  },
  leftIcon: {
    marginRight: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rightIcon: {
    marginLeft: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  helperText: {
    marginTop: 4,
  },
});
