// ============================================================
// Charts — Linear/Circular completion indicators, trend graphs
// Optimized for quick list rendering and metadata layouts
// ============================================================

import React from 'react';
import { View, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';

// ─── CIRCULAR PROGRESS / COMPLETION RING ─────────────────────────────────────
export function CircularProgress({ progress, size = 64, strokeWidth = 6 }: { progress: number; size?: number; strokeWidth?: number }) {
  const { colors } = useTheme();

  return (
    <View style={[styles.circleContainer, { width: size, height: size }]}>
      {/* Fallback to simple styled circles/percent on React Native Web or standard platforms without native svg loaders */}
      <View style={[styles.circleInner, { borderColor: colors.surfaceVariant, borderWidth: strokeWidth, borderRadius: size / 2 }]}>
        <Text style={[styles.circleText, { color: colors.primary, fontFamily: FONT_FAMILY.bold, fontSize: size * 0.22 }]}>
          {Math.round(progress * 100)}%
        </Text>
      </View>
    </View>
  );
}

// ─── LINEAR PROGRESS ─────────────────────────────────────────────────────────
export function LinearProgress({ progress }: { progress: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.linearContainer}>
      <View style={[styles.bar, { backgroundColor: colors.surfaceVariant }]}>
        <View style={[styles.fill, { backgroundColor: colors.primary, width: `${Math.min(100, progress * 100)}%` }]} />
      </View>
    </View>
  );
}

// ─── TREND INDICATOR ──────────────────────────────────────────────────────────
export function TrendIndicator({ value, isPositive = true }: { value: string; isPositive?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.trend}>
      <Text style={[styles.trendText, { color: isPositive ? colors.success : colors.error, fontFamily: FONT_FAMILY.medium }]}>
        {isPositive ? '▲' : '▼'} {value}
      </Text>
    </View>
  );
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  circleContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  circleInner: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  circleText: {
    textAlign: 'center',
  },
  linearContainer: {
    width: '100%',
    marginVertical: 8,
  },
  bar: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  trend: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trendText: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
  },
});
export { CircularProgress as CompletionRing }; // aliases
export { LinearProgress as CompletionBar };
export { LinearProgress as BarChart }; // foundations
export { CircularProgress as PieChart };
export { TrendIndicator as Sparkline };
