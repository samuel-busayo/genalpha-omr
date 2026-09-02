import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { TYPOGRAPHY } from '@/theme';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  leftAction?: React.ReactNode;
  rightAction?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function PageHeader({
  title,
  subtitle,
  leftAction,
  rightAction,
  style,
}: PageHeaderProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, style]}>
      <View style={styles.topRow}>
        {leftAction && <View style={styles.leftAction}>{leftAction}</View>}
        <View style={styles.titleContainer}>
          <Text
            style={[
              styles.title,
              {
                color: colors.onSurface,
                fontSize: TYPOGRAPHY.headlineSmall.fontSize,
                fontWeight: TYPOGRAPHY.headlineSmall.fontWeight,
              },
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </View>
        {rightAction && <View style={styles.rightAction}>{rightAction}</View>}
      </View>
      
      {subtitle && (
        <Text
          style={[
            styles.subtitle,
            {
              color: colors.onSurfaceVariant,
              fontSize: TYPOGRAPHY.bodyMedium.fontSize,
            },
          ]}
        >
          {subtitle}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  leftAction: {
    marginRight: 12,
  },
  titleContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    textAlign: 'left',
  },
  rightAction: {
    marginLeft: 12,
  },
  subtitle: {
    marginTop: 4,
    lineHeight: 18,
  },
});
