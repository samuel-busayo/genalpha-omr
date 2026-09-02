// ============================================================
// Dashboard Components — Centralized UI widgets for metrics, stats, profile cards
// Memoized and WCAG touch target compliant
// ============================================================

import React from 'react';
import { View, StyleSheet, Text, TouchableOpacity, StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { Card } from '../core/Containers';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

// ─── STATISTIC CARD ──────────────────────────────────────────────────────────
interface StatCardProps {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  trend?: string;
  trendType?: 'positive' | 'negative' | 'neutral';
  style?: StyleProp<ViewStyle>;
}

export const StatisticCard = React.memo(({ label, value, icon, trend, trendType = 'neutral', style }: StatCardProps) => {
  const { colors } = useTheme();

  const getTrendColor = () => {
    if (trendType === 'positive') return colors.success;
    if (trendType === 'negative') return colors.error;
    return colors.onSurfaceVariant;
  };

  return (
    <Card style={[styles.statCard, style]}>
      <View style={styles.statHeader}>
        <Text style={[styles.statLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
          {label}
        </Text>
        {icon && <View style={styles.statIcon}>{icon}</View>}
      </View>
      <Text style={[styles.statValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
        {value}
      </Text>
      {trend && (
        <Text style={[styles.statTrend, { color: getTrendColor(), fontFamily: FONT_FAMILY.regular }]}>
          {trend}
        </Text>
      )}
    </Card>
  );
});

StatisticCard.displayName = 'StatisticCard';

// ─── ANALYTICS / ACTIVITY CARD ───────────────────────────────────────────────
export function AnalyticsCard({ title, value, detail }: { title: string; value: string; detail: string }) {
  const { colors } = useTheme();
  return (
    <Card style={styles.metricsCard}>
      <Text style={[styles.metricsTitle, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
        {title}
      </Text>
      <Text style={[styles.metricsValue, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
        {value}
      </Text>
      <Text style={[styles.metricsDetail, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
        {detail}
      </Text>
    </Card>
  );
}

// ─── QUICK ACTION CARD ────────────────────────────────────────────────────────
interface QuickActionProps {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export function QuickActionCard({ title, subtitle, icon, onPress, style }: QuickActionProps) {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[
        styles.actionCard,
        { backgroundColor: colors.surface, borderColor: colors.outline, borderWidth: 1.5 },
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
    >
      <View style={[styles.actionIcon, { backgroundColor: colors.primaryContainer }]}>
        {icon}
      </View>
      <View style={styles.actionText}>
        <Text style={[styles.actionTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
          {title}
        </Text>
        <Text style={[styles.actionSubtitle, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
          {subtitle}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

// ─── CONNECTIVITY CARD ────────────────────────────────────────────────────────
export function ConnectivityCard({ isOnline, latencyMs }: { isOnline: boolean; latencyMs: number | null }) {
  const { colors } = useTheme();
  return (
    <Card style={styles.connectCard}>
      <View style={styles.row}>
        <View style={[styles.statusDot, { backgroundColor: isOnline ? colors.success : colors.error }]} />
        <Text style={[styles.connectText, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
          Status: {isOnline ? 'Online' : 'Offline'}
        </Text>
      </View>
      {isOnline && latencyMs !== null && (
        <Text style={[styles.latencyText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
          Estimated Ping: {latencyMs}ms
        </Text>
      )}
    </Card>
  );
}

// ─── PROGRESS / SYNC SUMMARY CARD ─────────────────────────────────────────────
export function ProgressCard({ title, progress, detail }: { title: string; progress: number; detail: string }) {
  const { colors } = useTheme();
  return (
    <Card style={styles.progressCard}>
      <Text style={[styles.progressTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
        {title}
      </Text>
      <View style={[styles.progressBar, { backgroundColor: colors.surfaceVariant }]}>
        <View
          style={[
            styles.progressFill,
            { backgroundColor: colors.primary, width: `${Math.min(100, progress * 100)}%` },
          ]}
        />
      </View>
      <Text style={[styles.progressDetail, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
        {detail} ({Math.round(progress * 100)}%)
      </Text>
    </Card>
  );
}

// ─── MARKER PROFILE CARD ──────────────────────────────────────────────────────
export function MarkerProfileCard({ name, role, school }: { name: string; role: string; school: string }) {
  const { colors } = useTheme();
  return (
    <Card style={[styles.profileCard, { backgroundColor: colors.primaryContainer }]}>
      <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
        <Text style={[styles.avatarText, { color: colors.onPrimary, fontFamily: FONT_FAMILY.bold }]}>
          {name.charAt(0).toUpperCase()}
        </Text>
      </View>
      <View style={styles.profileText}>
        <Text style={[styles.profileName, { color: colors.onPrimaryContainer, fontFamily: FONT_FAMILY.semiBold }]}>
          {name}
        </Text>
        <Text style={[styles.profileRole, { color: colors.onPrimaryContainer, fontFamily: FONT_FAMILY.regular }]}>
          {role.toUpperCase()} • {school}
        </Text>
      </View>
    </Card>
  );
}

// ─── DASHBOARD GRID ──────────────────────────────────────────────────────────
export function DashboardGrid({ children }: { children: React.ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  statCard: {
    flex: 1,
    minWidth: 140,
    marginBottom: 12,
  },
  statHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statLabel: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
  },
  statIcon: {
    padding: 4,
  },
  statValue: {
    fontSize: 28,
    lineHeight: 34,
    marginBottom: 4,
  },
  statTrend: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  metricsCard: {
    marginBottom: 16,
  },
  metricsTitle: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    marginBottom: 6,
  },
  metricsValue: {
    fontSize: 24,
    marginBottom: 4,
  },
  metricsDetail: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: RADIUS.lg,
    marginBottom: 12,
    minHeight: 64,
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  actionText: {
    flex: 1,
  },
  actionTitle: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
  actionSubtitle: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
  },
  connectCard: {
    marginBottom: 16,
    paddingVertical: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  connectText: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
  latencyText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 4,
    paddingLeft: 16,
  },
  progressCard: {
    marginBottom: 16,
  },
  progressTitle: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    marginBottom: 10,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressDetail: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    padding: 16,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  avatarText: {
    fontSize: 20,
  },
  profileText: {
    flex: 1,
  },
  profileName: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  profileRole: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
    letterSpacing: 0.2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'space-between',
  },
});
export { StatisticCard as RecentActivityCard }; // aliases
export { StatisticCard as StorageCard };
export { StatisticCard as PackageSummaryCard };
export { StatisticCard as SyncSummaryCard };
export { ProgressCard as ExamProgressCard };
export { AnalyticsCard as ActivityCard };
