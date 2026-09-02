// ============================================================
// Package Components — exam packages status chips, timelines, metrics
// Optimized for quick list rendering and metadata layouts
// ============================================================

import React from 'react';
import { View, StyleSheet, Text, FlatList, StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { Card } from '../core/Containers';
import { Button } from '../core/Button';
import { StatusChip } from '../core/Badges';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';

export interface ExamPackage {
  id: string;
  name: string;
  code: string;
  status: 'downloaded' | 'pending' | 'expired';
  scannedCount: number;
  totalCount: number;
  updatedAt: number;
}

// ─── PACKAGE CARD ────────────────────────────────────────────────────────────
export function PackageCard({ pkg, onSelect, style }: { pkg: ExamPackage; onSelect: (pkg: ExamPackage) => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();

  return (
    <Card style={[styles.pkgCard, style]} outlined>
      <View style={styles.header}>
        <View style={styles.headerTitle}>
          <Text style={[styles.name, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
            {pkg.name}
          </Text>
          <Text style={[styles.code, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            {pkg.code}
          </Text>
        </View>
        <PackageStatus status={pkg.status} />
      </View>

      <View style={styles.progressSection}>
        <PackageProgress scanned={pkg.scannedCount} total={pkg.totalCount} />
      </View>

      <View style={styles.footer}>
        <Text style={[styles.date, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
          Updated: {new Date(pkg.updatedAt).toLocaleDateString()}
        </Text>
        <Button label="Open" variant="outlined" onPress={() => onSelect(pkg)} style={styles.openBtn} />
      </View>
    </Card>
  );
}

// ─── PACKAGE STATUS ──────────────────────────────────────────────────────────
export function PackageStatus({ status }: { status: 'downloaded' | 'pending' | 'expired' }) {
  const label = status.toUpperCase();
  const statusType = status === 'downloaded' ? 'success' : status === 'expired' ? 'error' : 'warning';
  return <StatusChip label={label} status={statusType} />;
}

// ─── PACKAGE PROGRESS ────────────────────────────────────────────────────────
export function PackageProgress({ scanned, total }: { scanned: number; total: number }) {
  const { colors } = useTheme();
  const percent = total > 0 ? scanned / total : 0;

  return (
    <View>
      <View style={styles.progressLabels}>
        <Text style={[styles.progressLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
          SCANNED SHEETS
        </Text>
        <Text style={[styles.progressValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          {scanned} / {total}
        </Text>
      </View>
      <View style={[styles.bar, { backgroundColor: colors.surfaceVariant }]}>
        <View style={[styles.fill, { backgroundColor: colors.primary, width: `${percent * 100}%` }]} />
      </View>
    </View>
  );
}

// ─── PACKAGE LIST ────────────────────────────────────────────────────────────
export function PackageList({ packages, onSelect }: { packages: ExamPackage[]; onSelect: (pkg: ExamPackage) => void }) {
  return (
    <FlatList
      data={packages}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <PackageCard pkg={item} onSelect={onSelect} />}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
    />
  );
}

// ─── PACKAGE HEADER ──────────────────────────────────────────────────────────
export function PackageHeader({ title, subtitle }: { title: string; subtitle: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.pkgHeader, { borderBottomColor: colors.outline, borderBottomWidth: 1.5 }]}>
      <Text style={[styles.headerTitleText, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
        {title}
      </Text>
      <Text style={[styles.headerSubtitleText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
        {subtitle}
      </Text>
    </View>
  );
}

// ─── PACKAGE TIMELINE / ACTION BAR / METRICS ──────────────────────────────────
export function PackageActionBar({ onScan, onSync }: { onScan: () => void; onSync: () => void }) {
  return (
    <View style={styles.actionBar}>
      <Button label="Scan Sheet" onPress={onScan} style={styles.actionBtn} />
      <Button label="Sync Exam" variant="outlined" onPress={onSync} style={styles.actionBtn} />
    </View>
  );
}

export function PackageMetrics({ label, value }: { label: string; value: string | number }) {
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
  pkgCard: {
    marginBottom: 16,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  headerTitle: {
    flex: 1,
    marginRight: 8,
  },
  name: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  code: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
  },
  progressSection: {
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
  progressValue: {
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
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  date: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  openBtn: {
    minHeight: 36,
    paddingVertical: 6,
  },
  listContent: {
    paddingBottom: 24,
  },
  pkgHeader: {
    paddingVertical: 16,
    marginBottom: 16,
  },
  headerTitleText: {
    fontSize: TYPOGRAPHY.titleLarge.fontSize,
  },
  headerSubtitleText: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    marginTop: 4,
  },
  actionBar: {
    flexDirection: 'row',
    gap: 12,
    marginVertical: 16,
  },
  actionBtn: {
    flex: 1,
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
export { PackageMetrics as PackageTimeline }; // aliases
export { PackageMetrics as PackageStatistics };
export { PackageMetrics as PackageMetricsList };
