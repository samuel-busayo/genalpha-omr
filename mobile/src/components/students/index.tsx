// ============================================================
// Student Components — Student metrics, queue items, cards, badges
// Optimized for quick list rendering and metadata layouts
// ============================================================

import React from 'react';
import { View, StyleSheet, Text, TextInput, TouchableOpacity, StyleProp, ViewStyle } from 'react-native';
import { Search } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { Card } from '../core/Containers';
import { StatusChip } from '../core/Badges';
import { Avatar } from '../ui/Avatar';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

export interface StudentRecord {
  id: string;
  name: string;
  rollNumber: string;
  status: 'scanned' | 'pending' | 'conflict';
  score?: number;
  totalScore?: number;
}

// ─── STUDENT CARD ────────────────────────────────────────────────────────────
export function StudentCard({ student, onSelect, style }: { student: StudentRecord; onSelect: (std: StudentRecord) => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();

  return (
    <Card style={[styles.stdCard, style]} outlined>
      <View style={styles.header}>
        <StudentAvatar name={student.name} />
        <View style={styles.info}>
          <Text style={[styles.name, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
            {student.name}
          </Text>
          <Text style={[styles.roll, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            Roll: {student.rollNumber}
          </Text>
        </View>
        <StudentStatusBadge status={student.status} />
      </View>

      <View style={styles.footer}>
        {student.score !== undefined && student.totalScore !== undefined && (
          <Text style={[styles.score, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
            Score: {student.score} / {student.totalScore}
          </Text>
        )}
        <TouchableOpacity
          onPress={() => onSelect(student)}
          style={[styles.reviewBtn, { backgroundColor: colors.surfaceVariant }]}
          accessibilityRole="button"
          accessibilityLabel={`Review ${student.name}`}
        >
          <Text style={[styles.reviewBtnText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
            Review
          </Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}

// ─── STUDENT AVATAR ──────────────────────────────────────────────────────────
export function StudentAvatar({ name }: { name: string }) {
  return <Avatar name={name} size={40} />;
}

// ─── STUDENT STATUS BADGE ────────────────────────────────────────────────────
export function StudentStatusBadge({ status }: { status: 'scanned' | 'pending' | 'conflict' }) {
  const label = status.toUpperCase();
  const statusType = status === 'scanned' ? 'success' : status === 'conflict' ? 'error' : 'warning';
  return <StatusChip label={label} status={statusType} />;
}

// ─── STUDENT SEARCH ROW ──────────────────────────────────────────────────────
export function StudentSearchRow({ value, onChange }: { value: string; onChange: (val: string) => void }) {
  const { colors } = useTheme();

  return (
    <View style={[styles.searchRow, { borderColor: colors.outline, backgroundColor: colors.surface }]}>
      <Search size={20} color={colors.onSurfaceVariant} style={styles.searchIcon} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Search student name or roll number..."
        placeholderTextColor={colors.onSurfaceVariant + '7f'}
        style={[styles.searchInput, { color: colors.onSurface, fontFamily: FONT_FAMILY.regular }]}
      />
    </View>
  );
}

// ─── STUDENT LIST HEADER ─────────────────────────────────────────────────────
export function StudentListHeader({ title, count }: { title: string; count: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.listHeader}>
      <Text style={[styles.headerTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.semiBold }]}>
        {title}
      </Text>
      <View style={[styles.badge, { backgroundColor: colors.primaryContainer }]}>
        <Text style={[styles.badgeText, { color: colors.onPrimaryContainer, fontFamily: FONT_FAMILY.bold }]}>
          {count}
        </Text>
      </View>
    </View>
  );
}

// ─── STUDENT METRICS / PROGRESS ──────────────────────────────────────────────
export function StudentProgress({ label, value }: { label: string; value: string | number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.metricItem}>
      <Text style={[styles.metricLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
        {label.toUpperCase()}
      </Text>
      <Text style={[styles.metricValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
        {value}
      </Text>
    </View>
  );
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  stdCard: {
    marginBottom: 16,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  info: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  name: {
    fontSize: TYPOGRAPHY.bodyLarge.fontSize,
  },
  roll: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  score: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
  reviewBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reviewBtnText: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    height: 44,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    padding: 0,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  badge: {
    marginLeft: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  badgeText: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
  },
  metricItem: {
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricLabel: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
});
export { StudentCard as StudentQueueItem }; // aliases
export { StudentCard as StudentProfileCard };
export { StudentProgress as StudentMetrics };
export { StudentProgress as StudentAvatarList };
