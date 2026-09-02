import React from 'react';
import { View, ViewStyle, StyleProp } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';

interface DividerProps {
  orientation?: 'horizontal' | 'vertical';
  thickness?: number;
  style?: StyleProp<ViewStyle>;
}

export function Divider({
  orientation = 'horizontal',
  thickness = 1,
  style,
}: DividerProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        orientation === 'horizontal'
          ? { width: '100%', height: thickness }
          : { width: thickness, height: '100%' },
        {
          backgroundColor: colors.outlineVariant,
        },
        style,
      ]}
    />
  );
}
