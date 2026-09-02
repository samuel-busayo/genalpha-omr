import React, { useEffect, useState } from 'react';
import {
  View, StyleSheet, Text, ScrollView, TouchableOpacity, SafeAreaView,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import {
  ArrowLeft, CheckCircle2, Clock, Users, AlertCircle,
  UserX, RefreshCw, TrendingUp, BarChart2,
} from 'lucide-react-native';
import Animated, { FadeInDown, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { analyticsWorkflow } from '@/workflows/AnalyticsWorkflow';
import { useAnalyticsStore } from '@/store/analyticsStore';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

// ── Completion Ring ───────────────────────────────────────────────────────────
function CompletionRing({ percent }: { percent: number }) {
  const { colors } = useTheme();
  const prog = useSharedValue(0);

  useEffect(() => {
    prog.value = withTiming(percent / 100, { duration: 900 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [percent]);

  return (
    <View style={styles.ringContainer}>
      <View style={[styles.ringOuter, { borderColor: colors.surfaceContainerHigh }]}>
        <View style={[styles.ringInner, { backgroundColor: colors.primaryContainer }]}>
          <Text style={[styles.ringPct, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
            {percent.toFixed(0)}%
          </Text>
          <Text style={[styles.ringLabel, { color: colors.onSurfaceVariant }]}>DONE</Text>
        </View>
      </View>
    </View>
  );
}

// ── Stat Tile ─────────────────────────────────────────────────────────────────
function StatTile({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  color: string;
}) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeInDown.springify()} style={[styles.statTile, { backgroundColor: colors.surfaceContainer }]}>
      <View style={[styles.statIconBox, { backgroundColor: `${color}22` }]}>{icon}</View>
      <Text style={[styles.statValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.onSurfaceVariant }]}>{label}</Text>
    </Animated.View>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function QueueAnalyticsScreen() {
  const { packageId } = useLocalSearchParams<{ packageId: string }>();
  const { colors } = useTheme();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const stats = useAnalyticsStore((s) => s.statsByPackage[packageId ?? '']);

  useEffect(() => {
    if (packageId) analyticsWorkflow.getStatsForPackage(packageId);
  }, [packageId]);

  const handleRefresh = async () => {
    if (!packageId) return;
    setIsRefreshing(true);
    await analyticsWorkflow.refreshStats(packageId);
    setIsRefreshing(false);
  };

  const formatAvgTime = (secs: number) => {
    if (secs === 0) return '—';
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}m ${s}s`;
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          QUEUE ANALYTICS
        </Text>
        <TouchableOpacity onPress={handleRefresh} style={styles.refreshBtn} accessibilityLabel="Refresh stats">
          <RefreshCw size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {!stats ? (
          <Card style={styles.emptyCard} outlined>
            <BarChart2 size={40} color={colors.onSurfaceVariant} />
            <Text style={[styles.emptyTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              No data yet
            </Text>
            <Text style={[styles.emptyDesc, { color: colors.onSurfaceVariant }]}>
              Queue statistics will appear after the first student session begins.
            </Text>
          </Card>
        ) : (
          <>
            {/* Completion Ring */}
            <Animated.View entering={FadeInDown.duration(400)} style={styles.ringSection}>
              <CompletionRing percent={stats.completionPercent} />
              <Text style={[styles.totalStudentsText, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {stats.totalStudents} Students
              </Text>
              <Text style={[styles.totalStudentsSub, { color: colors.onSurfaceVariant }]}>
                in this examination package
              </Text>
            </Animated.View>

            {/* Stat Grid */}
            <View style={styles.statGrid}>
              <StatTile
                icon={<CheckCircle2 size={20} color={colors.success} />}
                label="Completed"
                value={stats.completed}
                color={colors.success}
              />
              <StatTile
                icon={<TrendingUp size={20} color={colors.warning} />}
                label="In Progress"
                value={stats.inProgress}
                color={colors.warning}
              />
              <StatTile
                icon={<Clock size={20} color={colors.primary} />}
                label="Paused"
                value={stats.paused}
                color={colors.primary}
              />
              <StatTile
                icon={<UserX size={20} color={colors.error} />}
                label="Absent"
                value={stats.absent}
                color={colors.error}
              />
              <StatTile
                icon={<AlertCircle size={20} color={colors.error} />}
                label="Review Needed"
                value={stats.requiresReview}
                color={colors.error}
              />
              <StatTile
                icon={<Users size={20} color={colors.onSurfaceVariant} />}
                label="Not Started"
                value={stats.notStarted}
                color={colors.onSurfaceVariant}
              />
            </View>

            {/* Performance Card */}
            <Animated.View entering={FadeInDown.delay(200).duration(400)}>
              <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
                PERFORMANCE METRICS
              </Text>
              <Card style={styles.perfCard} outlined>
                <View style={styles.perfRow}>
                  <Text style={[styles.perfLabel, { color: colors.onSurfaceVariant }]}>Average Marking Time</Text>
                  <Text style={[styles.perfValue, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
                    {formatAvgTime(stats.averageTimeSeconds)}
                  </Text>
                </View>
                <View style={[styles.perfSep, { backgroundColor: colors.outlineVariant }]} />
                <View style={styles.perfRow}>
                  <Text style={[styles.perfLabel, { color: colors.onSurfaceVariant }]}>Replacement Sheets</Text>
                  <Text style={[styles.perfValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                    {stats.replacement}
                  </Text>
                </View>
                <View style={[styles.perfSep, { backgroundColor: colors.outlineVariant }]} />
                <View style={styles.perfRow}>
                  <Text style={[styles.perfLabel, { color: colors.onSurfaceVariant }]}>Last Updated</Text>
                  <Text style={[styles.perfValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                    {new Date(stats.updatedAt).toLocaleTimeString()}
                  </Text>
                </View>
              </Card>
            </Animated.View>

            <Button
              label={isRefreshing ? 'Refreshing...' : 'Refresh Analytics'}
              variant="outlined"
              loading={isRefreshing}
              icon={<RefreshCw size={18} color={colors.primary} />}
              onPress={handleRefresh}
              style={{ marginTop: 8, marginBottom: 32 }}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: TYPOGRAPHY.titleMedium.fontSize },
  refreshBtn: { padding: 8 },
  content: { paddingHorizontal: 16 },
  ringSection: { alignItems: 'center', marginVertical: 24 },
  ringContainer: { marginBottom: 12 },
  ringOuter: { width: 160, height: 160, borderRadius: 80, borderWidth: 12, alignItems: 'center', justifyContent: 'center' },
  ringInner: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center' },
  ringPct: { fontSize: 32 },
  ringLabel: { fontSize: 11, letterSpacing: 1 },
  totalStudentsText: { fontSize: TYPOGRAPHY.titleLarge.fontSize },
  totalStudentsSub: { fontSize: TYPOGRAPHY.bodySmall.fontSize },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 20 },
  statTile: { width: '47%', borderRadius: RADIUS.lg, padding: 16, alignItems: 'center', gap: 6 },
  statIconBox: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 28 },
  statLabel: { fontSize: 12 },
  sectionTitle: { fontSize: TYPOGRAPHY.labelSmall.fontSize, letterSpacing: 0.5, marginBottom: 8 },
  perfCard: { padding: 0, marginBottom: 20 },
  perfRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  perfLabel: { fontSize: TYPOGRAPHY.bodyMedium.fontSize },
  perfValue: { fontSize: TYPOGRAPHY.bodyLarge.fontSize },
  perfSep: { height: 1 },
  emptyCard: { padding: 40, alignItems: 'center', gap: 12 },
  emptyTitle: { fontSize: TYPOGRAPHY.titleMedium.fontSize },
  emptyDesc: { fontSize: TYPOGRAPHY.bodySmall.fontSize, textAlign: 'center' },
});
