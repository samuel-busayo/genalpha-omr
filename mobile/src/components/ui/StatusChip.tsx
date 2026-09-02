import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { COMPONENT_PADDING, RADIUS, TYPOGRAPHY } from '@/theme';

export type StatusType = 'pending' | 'syncing' | 'completed' | 'failed' | 'neutral';

interface StatusChipProps {
  label: string;
  status: StatusType;
  style?: StyleProp<ViewStyle>;
}

export function StatusChip({ label, status, style }: StatusChipProps) {
  const { colors } = useTheme();

  const getStatusConfig = () => {
    switch (status) {
      case 'pending':
        return {
          bg: colors.warningContainer,
          text: colors.onWarningContainer,
          dotColor: colors.warning,
        };
      case 'syncing':
        return {
          bg: colors.infoContainer,
          text: colors.onInfoContainer,
          dotColor: colors.info,
        };
      case 'completed':
        return {
          bg: colors.successContainer,
          text: colors.onSuccessContainer,
          dotColor: colors.success,
        };
      case 'failed':
        return {
          bg: colors.errorContainer,
          text: colors.onErrorContainer,
          dotColor: colors.error,
        };
      case 'neutral':
      default:
        return {
          bg: colors.surfaceContainer,
          text: colors.onSurfaceVariant,
          dotColor: colors.outline,
        };
    }
  };

  const config = getStatusConfig();

  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: config.bg,
          borderRadius: RADIUS.full,
          paddingVertical: COMPONENT_PADDING.chip.vertical,
          paddingHorizontal: COMPONENT_PADDING.chip.horizontal,
        },
        style,
      ]}
    >
      <View style={[styles.dot, { backgroundColor: config.dotColor }]} />
      <Text
        style={[
          styles.text,
          {
            color: config.text,
            fontSize: TYPOGRAPHY.labelSmall.fontSize,
            fontWeight: TYPOGRAPHY.labelSmall.fontWeight,
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  text: {
    textAlign: 'center',
    textTransform: 'capitalize',
  },
});
