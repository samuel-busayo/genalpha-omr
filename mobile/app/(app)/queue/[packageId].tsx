import React, { useEffect, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  SafeAreaView,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import {
  Search, Users, CheckCircle2, Clock,
  UserX, ArrowLeft, BarChart2,
} from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { useQueueStore } from '@/store/queueStore';
import { useAnalyticsStore } from '@/store/analyticsStore';
import { queueWorkflow } from '@/workflows/QueueWorkflow';
import { Card } from '@/components/core/Containers';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { QueueFilterOption, StudentQueueStatus } from '@/types/workspace';
import type { EnrichedStudent } from '@/services/QueueManager';

// ── Status helpers ────────────────────────────────────────────────────────────
const STATUS_LABELS: Record<StudentQueueStatus, string> = {
  not_started: 'Not Started',
  ready: 'Ready',
  in_progress: 'In Progress',
  paused: 'Paused',
  completed: 'Completed',
  locked: 'Locked',
  absent: 'Absent',
  replacement: 'Replacement',
  requires_review: 'Review Required',
};

const STATUS_CHIP_VARIANT: Record<StudentQueueStatus, 'success' | 'warning' | 'error' | 'info'> = {
  not_started: 'info',
  ready: 'info',
  in_progress: 'warning',
  paused: 'warning',
  completed: 'success',
  locked: 'success',
  absent: 'error',
  replacement: 'warning',
  requires_review: 'error',
};

const FILTER_TABS: { label: string; value: QueueFilterOption }[] = [
  { label: 'All', value: 'all' },
  { label: 'In Progress', value: 'incomplete' },
  { label: 'Paused', value: 'paused' },
  { label: 'Completed', value: 'completed' },
  { label: 'Absent', value: 'absent' },
  { label: 'Review', value: 'requires_review' },
];

// ── Student Row ───────────────────────────────────────────────────────────────
function StudentRow({ student, onPress }: { student: EnrichedStudent; onPress: () => void }) {
  const { colors } = useTheme();

  return (
    <Animated.View entering={FadeInDown.springify().damping(15)}>
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Open student ${student.name}`}
      >
        <Card style={styles.studentRow} outlined>
          {/* Avatar */}
          <View style={[styles.avatar, { backgroundColor: colors.primaryContainer }]}>
            <Text style={[styles.avatarText, { color: colors.onPrimaryContainer, fontFamily: FONT_FAMILY.bold }]}>
              {student.name.charAt(0).toUpperCase()}
            </Text>
          </View>

          {/* Info */}
          <View style={styles.studentInfo}>
            <Text style={[styles.studentName, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {student.name}
            </Text>
            <Text style={[styles.studentMeta, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              {student.admissionNumber}  ·  OMR: {student.omrId}
            </Text>
            {student.flags.length > 0 && (
              <View style={styles.flagRow}>
                {student.flags.slice(0, 2).map((f) => (
                  <View key={f.id} style={[styles.flagBadge, { backgroundColor: colors.errorContainer }]}>
                    <Text style={[styles.flagText, { color: colors.onErrorContainer }]}>
                      {f.flag.replace('_', ' ').toUpperCase()}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Status + Timer */}
          <View style={styles.studentRight}>
            <StatusChip
              label={STATUS_LABELS[student.queueStatus]}
              status={STATUS_CHIP_VARIANT[student.queueStatus]}
            />
            {student.sessionDurationSeconds > 0 && (
              <Text style={[styles.timerText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                {Math.floor(student.sessionDurationSeconds / 60)}m
              </Text>
            )}
          </View>
        </Card>
      </TouchableOpacity>
    </Animated.View>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function QueueScreen() {
  const { packageId } = useLocalSearchParams<{ packageId: string }>();
  const { colors } = useTheme();

  const filteredStudents = useQueueStore((s) => s.filteredStudents);
  const isLoading = useQueueStore((s) => s.isLoading);
  const searchQuery = useQueueStore((s) => s.searchQuery);
  const activeFilter = useQueueStore((s) => s.activeFilter);
  const stats = useAnalyticsStore((s) => s.statsByPackage[packageId ?? '']);

  useEffect(() => {
    if (packageId) queueWorkflow.loadQueue(packageId);
  }, [packageId]);

  const handleSearch = useCallback((q: string) => {
    queueWorkflow.applySearch(q);
  }, []);

  const handleFilter = useCallback((f: QueueFilterOption) => {
    queueWorkflow.applyFilter(f);
  }, []);

  const handleOpenStudent = (student: EnrichedStudent) => {
    router.push(`/student-profile/${student.id}?packageId=${packageId}`);
  };

  const completionPct = stats?.completionPercent ?? 0;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
            STUDENT QUEUE
          </Text>
          <Text style={[styles.headerSub, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            {filteredStudents.length} students
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push(`/queue-analytics/${packageId}`)}
          style={styles.analyticsBtn}
          accessibilityLabel="View queue analytics"
        >
          <BarChart2 size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Progress Summary Bar */}
      {stats && (
        <View style={[styles.progressBar, { backgroundColor: colors.surfaceContainer }]}>
          <View style={[styles.progressFill, { backgroundColor: colors.primary, width: `${completionPct}%` as unknown as number }]} />
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <CheckCircle2 size={14} color={colors.success} />
              <Text style={[styles.statText, { color: colors.onSurface }]}>{stats.completed} done</Text>
            </View>
            <View style={styles.statItem}>
              <Clock size={14} color={colors.warning} />
              <Text style={[styles.statText, { color: colors.onSurface }]}>{stats.inProgress + stats.paused} active</Text>
            </View>
            <View style={styles.statItem}>
              <UserX size={14} color={colors.error} />
              <Text style={[styles.statText, { color: colors.onSurface }]}>{stats.absent} absent</Text>
            </View>
            <Text style={[styles.pctText, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
              {completionPct.toFixed(0)}%
            </Text>
          </View>
        </View>
      )}

      {/* Search */}
      <View style={[styles.searchContainer, { backgroundColor: colors.surfaceContainerHigh }]}>
        <Search size={18} color={colors.onSurfaceVariant} />
        <TextInput
          style={[styles.searchInput, { color: colors.onSurface, fontFamily: FONT_FAMILY.regular }]}
          placeholder="Search name, admission, OMR ID..."
          placeholderTextColor={colors.onSurfaceVariant}
          value={searchQuery}
          onChangeText={handleSearch}
          accessibilityLabel="Search students"
        />
      </View>

      {/* Filter Tabs */}
      <FlatList
        horizontal
        data={FILTER_TABS}
        keyExtractor={(i) => i.value}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterList}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => handleFilter(item.value)}
            style={[
              styles.filterTab,
              {
                backgroundColor: activeFilter === item.value ? colors.primary : colors.surfaceContainerHigh,
                borderColor: activeFilter === item.value ? colors.primary : colors.outline,
              },
            ]}
            accessibilityLabel={`Filter: ${item.label}`}
          >
            <Text
              style={[
                styles.filterTabText,
                {
                  color: activeFilter === item.value ? colors.onPrimary : colors.onSurface,
                  fontFamily: FONT_FAMILY.medium,
                },
              ]}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        )}
      />

      {/* Student List */}
      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={filteredStudents}
          keyExtractor={(s) => s.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <StudentRow student={item} onPress={() => handleOpenStudent(item)} />
          )}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Users size={48} color={colors.onSurfaceVariant} />
              <Text style={[styles.emptyTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                No students found
              </Text>
              <Text style={[styles.emptyDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                Try adjusting your search or filter criteria.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerCenter: { flex: 1 },
  headerTitle: { fontSize: TYPOGRAPHY.titleMedium.fontSize },
  headerSub: { fontSize: TYPOGRAPHY.bodySmall.fontSize },
  analyticsBtn: { padding: 8 },
  progressBar: { marginHorizontal: 16, borderRadius: RADIUS.md, overflow: 'hidden', marginBottom: 12 },
  progressFill: { height: 4, borderRadius: RADIUS.full },
  statsRow: { flexDirection: 'row', alignItems: 'center', padding: 10, gap: 16 },
  statItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statText: { fontSize: 12 },
  pctText: { marginLeft: 'auto', fontSize: 16 },
  searchContainer: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginHorizontal: 16, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10,
    marginBottom: 10,
  },
  searchInput: { flex: 1, fontSize: TYPOGRAPHY.bodyMedium.fontSize, padding: 0 },
  filterList: { paddingHorizontal: 16, gap: 8, paddingBottom: 10 },
  filterTab: {
    paddingVertical: 6, paddingHorizontal: 14, borderRadius: RADIUS.full, borderWidth: 1,
  },
  filterTabText: { fontSize: 13 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  studentRow: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 18 },
  studentInfo: { flex: 1 },
  studentName: { fontSize: TYPOGRAPHY.bodyLarge.fontSize, marginBottom: 2 },
  studentMeta: { fontSize: 12 },
  flagRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  flagBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: RADIUS.sm },
  flagText: { fontSize: 10, fontFamily: FONT_FAMILY.medium },
  studentRight: { alignItems: 'flex-end', gap: 4 },
  timerText: { fontSize: 11 },
  loader: { marginTop: 60 },
  emptyState: { alignItems: 'center', marginTop: 80, gap: 12 },
  emptyTitle: { fontSize: TYPOGRAPHY.titleMedium.fontSize },
  emptyDesc: { fontSize: TYPOGRAPHY.bodySmall.fontSize, textAlign: 'center' },
});
