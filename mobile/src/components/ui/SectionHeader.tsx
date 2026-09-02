import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { TYPOGRAPHY } from '@/theme';

interface SectionHeaderProps {
  title: string;
  action?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({ title, action, style }: SectionHeaderProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, style]}>
      <Text
        style={[
          styles.title,
          {
            color: colors.onSurface,
            fontSize: TYPOGRAPHY.titleSmall.fontSize,
            fontWeight: TYPOGRAPHY.titleSmall.fontWeight,
          },
        ]}
      >
        {title}
      </Text>
      {action && <View style={styles.action}>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    width: '100%',
  },
  title: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  action: {
    marginLeft: 8,
  },
});
