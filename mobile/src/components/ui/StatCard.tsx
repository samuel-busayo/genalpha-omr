import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { TYPOGRAPHY } from '@/theme';
import { Card } from './Card';

interface StatCardProps {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  trend?: string;
  trendType?: 'positive' | 'negative' | 'neutral';
  style?: StyleProp<ViewStyle>;
}

export function StatCard({
  label,
  value,
  icon,
  trend,
  trendType = 'neutral',
  style,
}: StatCardProps) {
  const { colors } = useTheme();

  const getTrendColor = () => {
    if (trendType === 'positive') return colors.success;
    if (trendType === 'negative') return colors.error;
    return colors.onSurfaceVariant;
  };

  return (
    <Card style={[styles.container, style]}>
      <View style={styles.header}>
        <Text
          style={[
            styles.label,
            {
              color: colors.onSurfaceVariant,
              fontSize: TYPOGRAPHY.labelMedium.fontSize,
              fontWeight: TYPOGRAPHY.labelMedium.fontWeight,
            },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
        {icon && <View style={styles.iconContainer}>{icon}</View>}
      </View>
      
      <Text
        style={[
          styles.value,
          {
            color: colors.onSurface,
            fontSize: TYPOGRAPHY.headlineLarge.fontSize,
            fontWeight: TYPOGRAPHY.headlineLarge.fontWeight,
          },
        ]}
      >
        {value}
      </Text>
      
      {trend && (
        <Text
          style={[
            styles.trend,
            {
              color: getTrendColor(),
              fontSize: TYPOGRAPHY.bodySmall.fontSize,
            },
          ]}
        >
          {trend}
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minWidth: 120,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: {
    flex: 1,
    textTransform: 'uppercase',
  },
  iconContainer: {
    marginLeft: 8,
  },
  value: {
    marginBottom: 4,
  },
  trend: {
    fontWeight: '500',
  },
});
