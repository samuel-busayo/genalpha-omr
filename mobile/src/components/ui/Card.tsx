import React from 'react';
import { View, StyleSheet, ViewStyle, StyleProp } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { COMPONENT_PADDING, ELEVATION, RADIUS } from '@/theme';

interface CardProps {
  children: React.ReactNode;
  elevation?: 0 | 1 | 2 | 3 | 4 | 5;
  outlined?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Card({
  children,
  elevation = 1,
  outlined = false,
  style,
}: CardProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderRadius: RADIUS.lg,
          paddingVertical: COMPONENT_PADDING.card.vertical,
          paddingHorizontal: COMPONENT_PADDING.card.horizontal,
          borderColor: colors.outlineVariant,
          borderWidth: outlined ? 1 : 0,
        },
        !outlined && ELEVATION[elevation === 1 ? 'low' : elevation === 2 ? 'medium' : elevation === 3 ? 'high' : elevation === 4 ? 'higher' : elevation === 5 ? 'highest' : 'none'],
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
  },
});
