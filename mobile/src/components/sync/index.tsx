// ============================================================
// Sync Components — upload progress rings, sync item cards, retry indicators
// Optimized for quick list rendering and metadata layouts
// ============================================================

import React from 'react';
import { View, StyleSheet, Text, StyleProp, ViewStyle } from 'react-native';
import { RotateCw, AlertTriangle } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { Card } from '../core/Containers';
import { Button } from '../core/Button';
import { StatusChip } from '../core/Badges';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';

export interface SyncItem {
  id: string;
  examName: string;
  studentName: string;
  status: 'pending' | 'success' | 'failed' | 'conflict';
  updatedAt: number;
}

// ─── SYNC CARD / QUEUE ITEM ──────────────────────────────────────────────────
export function SyncCard({ item, onRetry, style }: { item: SyncItem; onRetry?: (item: SyncItem) => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();

  return (
    <Card style={[styles.card, style]} outlined>
      <View style={styles.header}>
        <View style={styles.info}>
          <Text style={[styles.exam, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
            {item.examName}
          </Text>
          <Text style={[styles.student, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            Student: {item.studentName}
          </Text>
        </View>
        <ConflictBadge status={item.status} />
      </View>

      <View style={styles.footer}>
        <Text style={[styles.time, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
          Logged: {new Date(item.updatedAt).toLocaleTimeString()}
        </Text>
        {item.status === 'failed' && onRetry && (
          <RetryButton onPress={() => onRetry(item)} />
        )}
      </View>
    </Card>
  );
}

// ─── CONFLICT / STATUS BADGE ─────────────────────────────────────────────────
export function ConflictBadge({ status }: { status: 'pending' | 'success' | 'failed' | 'conflict' }) {
  const label = status.toUpperCase();
  const statusType =
    status === 'success'
      ? 'success'
      : status === 'failed' || status === 'conflict'
      ? 'error'
      : 'warning';
  return <StatusChip label={label} status={statusType} />;
}

// ─── RETRY BUTTON ────────────────────────────────────────────────────────────
export function RetryButton({ onPress, loading = false }: { onPress: () => void; loading?: boolean }) {
  const { colors } = useTheme();
  return (
    <Button
      label={loading ? 'Retrying...' : 'Retry'}
      onPress={onPress}
      disabled={loading}
      loading={loading}
      variant="outlined"
      icon={<RotateCw size={16} color={colors.primary} />}
      style={styles.retryBtn}
      labelStyle={styles.retryLabel}
    />
  );
}

// ─── UPLOAD / DOWNLOAD PROGRESS ──────────────────────────────────────────────
export function UploadProgress({ progress, label = 'Uploading Sheets' }: { progress: number; label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.progressContainer}>
      <View style={styles.progressLabels}>
        <Text style={[styles.progressLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
          {label.toUpperCase()}
        </Text>
        <Text style={[styles.progressVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          {Math.round(progress * 100)}%
        </Text>
      </View>
      <View style={[styles.bar, { backgroundColor: colors.surfaceVariant }]}>
        <View style={[styles.fill, { backgroundColor: colors.primary, width: `${progress * 100}%` }]} />
      </View>
    </View>
  );
}

// ─── CONFLICT RESOLUTION CARD ────────────────────────────────────────────────
export function ConflictCard({ examName, onResolve }: { examName: string; onResolve: () => void }) {
  const { colors } = useTheme();

  return (
    <Card style={[styles.conflictCard, { backgroundColor: colors.errorContainer }]} outlined>
      <View style={styles.conflictHeader}>
        <AlertTriangle size={24} color={colors.onErrorContainer} />
        <Text style={[styles.conflictTitle, { color: colors.onErrorContainer, fontFamily: FONT_FAMILY.semiBold }]}>
          Marking Conflict Detected
        </Text>
      </View>
      <Text style={[styles.conflictDesc, { color: colors.onErrorContainer, fontFamily: FONT_FAMILY.regular }]}>
        The exam sheet for "{examName}" has conflicting answers stored on the server.
      </Text>
      <Button label="Resolve Conflict" onPress={onResolve} style={{ backgroundColor: colors.error }} />
    </Card>
  );
}

// ─── SYNC STATISTICS ─────────────────────────────────────────────────────────
export function SyncStatistics({ label, value }: { label: string; value: string | number }) {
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
  card: {
    marginBottom: 12,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  info: {
    flex: 1,
    marginRight: 8,
  },
  exam: {
    fontSize: TYPOGRAPHY.bodyLarge.fontSize,
  },
  student: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  time: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  retryBtn: {
    minHeight: 32,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  retryLabel: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
  },
  progressContainer: {
    marginBottom: 16,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
  },
  progressVal: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  bar: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
  conflictCard: {
    padding: 16,
    marginBottom: 16,
    gap: 8,
  },
  conflictHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  conflictTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  conflictDesc: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    lineHeight: 18,
    marginBottom: 8,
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
export { SyncCard as SyncQueueItem }; // aliases
export { UploadProgress as DownloadProgress };
export { SyncStatistics as SyncTimeline };
