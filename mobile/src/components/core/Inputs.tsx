// ============================================================
// Inputs — Standardized text inputs, search boxes, OTP, radios, switches, checkboxes
// WCAG AA compliant labels, margins, and focus states
// ============================================================

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput as RNTextInput,
  StyleSheet,
  TouchableOpacity,
  Switch as RNSwitch,
  StyleProp,
  ViewStyle,
  TextStyle,
  TextInputProps as RNTextInputProps,
} from 'react-native';
import { Eye, EyeOff, Search, ChevronDown, Plus, Minus } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

// ─── TEXT INPUT ──────────────────────────────────────────────────────────────
export interface TextInputProps extends RNTextInputProps {
  label: string;
  error?: string;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const TextInput = React.forwardRef<RNTextInput, TextInputProps>((props, ref) => {
  const { label, error, containerStyle, inputStyle, leftIcon, rightIcon, onFocus, onBlur, ...rest } = props;
  const { colors } = useTheme();
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[styles.fieldContainer, containerStyle]}>
      <Text style={[styles.fieldLabel, { color: error ? colors.error : colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
        {label}
      </Text>
      <View
        style={[
          styles.fieldWrapper,
          {
            borderColor: error ? colors.error : isFocused ? colors.primary : colors.outline,
            backgroundColor: colors.surface,
          },
        ]}
      >
        {leftIcon && <View style={styles.leftIconWrapper}>{leftIcon}</View>}
        <RNTextInput
          ref={ref}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          placeholderTextColor={colors.onSurfaceVariant + '7f'}
          style={[
            styles.input,
            {
              color: colors.onSurface,
              fontFamily: FONT_FAMILY.regular,
            },
            inputStyle,
          ]}
          {...rest}
        />
        {rightIcon && <View style={styles.rightIconWrapper}>{rightIcon}</View>}
      </View>
      {error && (
        <Text style={[styles.fieldError, { color: colors.error, fontFamily: FONT_FAMILY.regular }]}>
          {error}
        </Text>
      )}
    </View>
  );
});

TextInput.displayName = 'TextInput';

// ─── PASSWORD INPUT ──────────────────────────────────────────────────────────
export const PasswordInput = React.forwardRef<RNTextInput, TextInputProps>((props, ref) => {
  const [secure, setSecure] = useState(true);
  const { colors } = useTheme();

  return (
    <TextInput
      ref={ref}
      secureTextEntry={secure}
      autoCapitalize="none"
      autoCorrect={false}
      rightIcon={
        <TouchableOpacity onPress={() => setSecure(!secure)} activeOpacity={0.7}>
          {secure ? (
            <Eye size={20} color={colors.onSurfaceVariant} />
          ) : (
            <EyeOff size={20} color={colors.onSurfaceVariant} />
          )}
        </TouchableOpacity>
      }
      {...props}
    />
  );
});

PasswordInput.displayName = 'PasswordInput';

// ─── SEARCH INPUT ────────────────────────────────────────────────────────────
export const SearchInput = React.forwardRef<RNTextInput, TextInputProps>((props, ref) => {
  const { colors } = useTheme();

  return (
    <TextInput
      ref={ref}
      leftIcon={<Search size={20} color={colors.onSurfaceVariant} />}
      {...props}
    />
  );
});

SearchInput.displayName = 'SearchInput';

// ─── OTP INPUT ───────────────────────────────────────────────────────────────
interface OTPInputProps {
  value: string;
  onChange: (val: string) => void;
  length?: number;
  error?: string;
}

export function OTPInput({ value, _onChange, length = 6, error }: OTPInputProps & { _onChange?: (val: string) => void }) {
  const { colors } = useTheme();
  const digits = value.split('');

  return (
    <View style={styles.fieldContainer}>
      <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
        ENTER VERIFICATION CODE
      </Text>
      <View style={styles.otpGrid}>
        {Array.from({ length }).map((_, i) => {
          const digit = digits[i] || '';
          return (
            <View
              key={i}
              style={[
                styles.otpBox,
                {
                  borderColor: error ? colors.error : digit ? colors.primary : colors.outline,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              <Text style={[styles.otpDigit, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {digit}
              </Text>
            </View>
          );
        })}
      </View>
      {error && (
        <Text style={[styles.fieldError, { color: colors.error, fontFamily: FONT_FAMILY.regular }]}>
          {error}
        </Text>
      )}
    </View>
  );
}

// ─── DROPDOWN ────────────────────────────────────────────────────────────────
interface DropdownProps {
  label: string;
  value: string;
  options: { label: string; value: string }[];
  onSelect: (val: string) => void;
  error?: string;
}

export function Dropdown({ label, value, options, onSelect, error }: DropdownProps) {
  const { colors } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const selectedOption = options.find((opt) => opt.value === value);

  return (
    <View style={styles.fieldContainer}>
      <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
        {label}
      </Text>
      <TouchableOpacity
        onPress={() => setIsOpen(!isOpen)}
        style={[
          styles.fieldWrapper,
          {
            borderColor: error ? colors.error : colors.outline,
            backgroundColor: colors.surface,
          },
        ]}
      >
        <Text style={[styles.input, { color: colors.onSurface, fontFamily: FONT_FAMILY.regular }]}>
          {selectedOption ? selectedOption.label : 'Select an option...'}
        </Text>
        <ChevronDown size={20} color={colors.onSurfaceVariant} />
      </TouchableOpacity>

      {isOpen && (
        <View style={[styles.dropdownList, { backgroundColor: colors.surface, borderColor: colors.outline }]}>
          {options.map((opt) => (
            <TouchableOpacity
              key={opt.value}
              onPress={() => {
                onSelect(opt.value);
                setIsOpen(false);
              }}
              style={[
                styles.dropdownItem,
                { backgroundColor: opt.value === value ? colors.primaryContainer : 'transparent' },
              ]}
            >
              <Text style={{ color: opt.value === value ? colors.onPrimaryContainer : colors.onSurface }}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {error && <Text style={[styles.fieldError, { color: colors.error }]}>{error}</Text>}
    </View>
  );
}

// ─── CHECKBOX / RADIO / SWITCH ────────────────────────────────────────────────
interface SelectionProps {
  label: string;
  checked: boolean;
  onPress: () => void;
}

export function Checkbox({ label, checked, onPress }: SelectionProps) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity onPress={onPress} style={styles.checkRow} accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <View
        style={[
          styles.checkbox,
          {
            borderColor: checked ? colors.primary : colors.outline,
            backgroundColor: checked ? colors.primary : 'transparent',
          },
        ]}
      >
        {checked && <Text style={{ color: colors.onPrimary, fontSize: 10 }}>✓</Text>}
      </View>
      <Text style={[styles.selectionLabel, { color: colors.onSurface, fontFamily: FONT_FAMILY.regular }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export function Radio({ label, checked, onPress }: SelectionProps) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity onPress={onPress} style={styles.checkRow} accessibilityRole="radio" accessibilityState={{ checked }}>
      <View
        style={[
          styles.radio,
          {
            borderColor: checked ? colors.primary : colors.outline,
          },
        ]}
      >
        {checked && <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />}
      </View>
      <Text style={[styles.selectionLabel, { color: colors.onSurface, fontFamily: FONT_FAMILY.regular }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export interface SwitchProps {
  label: string;
  checked: boolean;
  onPress: (checked: boolean) => void;
}

export function Switch({ label, checked, onPress }: SwitchProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.switchRow}>
      <Text style={[styles.selectionLabel, { color: colors.onSurface, fontFamily: FONT_FAMILY.regular, flex: 1 }]}>
        {label}
      </Text>
      <RNSwitch
        value={checked}
        onValueChange={onPress}
        trackColor={{ false: colors.surfaceVariant, true: colors.primaryContainer }}
        thumbColor={checked ? colors.primary : colors.onSurfaceVariant}
      />
    </View>
  );
}

// ─── STEPPER ─────────────────────────────────────────────────────────────────
interface StepperProps {
  label: string;
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
}

export function Stepper({ label, value, onChange, min = 0, max = 99 }: StepperProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.stepperRow}>
      <Text style={[styles.selectionLabel, { color: colors.onSurface, fontFamily: FONT_FAMILY.regular, flex: 1 }]}>
        {label}
      </Text>
      <View style={[styles.stepperControls, { borderColor: colors.outline }]}>
        <TouchableOpacity
          onPress={() => onChange(Math.max(min, value - 1))}
          style={[styles.stepperBtn, { borderRightWidth: 1, borderRightColor: colors.outline }]}
        >
          <Minus size={16} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.stepperValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
          {value}
        </Text>
        <TouchableOpacity
          onPress={() => onChange(Math.min(max, value + 1))}
          style={[styles.stepperBtn, { borderLeftWidth: 1, borderLeftColor: colors.outline }]}
        >
          <Plus size={16} color={colors.onSurface} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  fieldContainer: {
    width: '100%',
    marginBottom: 16,
  },
  fieldLabel: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    fontWeight: TYPOGRAPHY.labelSmall.fontWeight,
    lineHeight: 16,
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  fieldWrapper: {
    height: 48,
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  leftIconWrapper: {
    marginRight: 8,
  },
  rightIconWrapper: {
    marginLeft: 8,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    padding: 0,
  },
  fieldError: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 4,
    lineHeight: 16,
  },
  // OTP
  otpGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  otpBox: {
    width: 48,
    height: 56,
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  otpDigit: {
    fontSize: 20,
  },
  // Dropdown
  dropdownList: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    marginTop: 4,
    maxHeight: 200,
    overflow: 'scroll',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  dropdownItem: {
    padding: 12,
  },
  // Selection
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 12,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderRadius: RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radio: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  selectionLabel: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  // Stepper
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    height: 36,
  },
  stepperBtn: {
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignItems: 'center',
    height: '100%',
  },
  stepperValue: {
    paddingHorizontal: 16,
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    textAlign: 'center',
    minWidth: 40,
  },
});
