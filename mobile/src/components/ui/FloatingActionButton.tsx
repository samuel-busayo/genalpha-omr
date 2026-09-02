import React from 'react';
import { StyleSheet, ViewStyle, StyleProp } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { ELEVATION, Z_INDEX } from '@/theme';
import { IconButton } from './IconButton';

interface FloatingActionButtonProps {
  icon: React.ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  size?: number;
}

export function FloatingActionButton({
  icon,
  onPress,
  accessibilityLabel,
  style,
  size = 56, // Standard Fab Size
}: FloatingActionButtonProps) {
  const { colors } = useTheme();

  return (
    <IconButton
      icon={icon}
      onPress={onPress}
      variant="filled"
      size={size}
      style={[
        styles.fab,
        {
          backgroundColor: colors.primary,
          shadowColor: '#000000',
        },
        ELEVATION.high,
        style,
      ]}
      accessibilityLabel={accessibilityLabel}
    />
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    zIndex: Z_INDEX.sticky,
  },
});
