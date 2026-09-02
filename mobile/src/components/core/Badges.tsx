// ============================================================
// Badges — Informational chips, confidence metrics, priority badges, connection tags
// centralizing colors, typography, margins and alignments
// ============================================================

import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

interface ChipProps {
  label: string;
  style?: StyleProp<ViewStyle>;
}

// ─── STATUS CHIP ─────────────────────────────────────────────────────────────
interface StatusChipProps extends ChipProps {
  status: 'success' | 'warning' | 'error' | 'info';
}

export function StatusChip({ label, status, style }: StatusChipProps) {
  const { colors } = useTheme();

  const getStatusColors = () => {
    switch (status) {
      case 'success':
        return { bg: colors.successContainer, text: colors.onSuccessContainer };
      case 'warning':
        return { bg: colors.warningContainer, text: colors.onWarningContainer };
      case 'error':
        return { bg: colors.errorContainer, text: colors.onErrorContainer };
      case 'info':
      default:
        return { bg: colors.infoContainer, text: colors.onInfoContainer };
    }
  };

  const statusColors = getStatusColors();

  return (
    <View style={[styles.chip, { backgroundColor: statusColors.bg }, style]}>
      <Text style={[styles.chipText, { color: statusColors.text, fontFamily: FONT_FAMILY.medium }]}>
        {label}
      </Text>
    </View>
  );
}

// ─── CONFIDENCE CHIP ─────────────────────────────────────────────────────────
interface ConfidenceChipProps extends ChipProps {
  confidence: number; // 0.0 to 1.0
}

export function ConfidenceChip({ label, confidence, style }: ConfidenceChipProps) {
  const { colors } = useTheme();

  const getConfidenceColors = () => {
    if (confidence >= 0.85) {
      return { bg: colors.successContainer, text: colors.onSuccessContainer, label: 'HIGH' };
    } else if (confidence >= 0.6) {
      return { bg: colors.warningContainer, text: colors.onWarningContainer, label: 'MEDIUM' };
    } else {
      return { bg: colors.errorContainer, text: colors.onErrorContainer, label: 'LOW' };
    }
  };

  const confColors = getConfidenceColors();

  return (
    <View style={[styles.chip, { backgroundColor: confColors.bg }, style]}>
      <Text style={[styles.chipText, { color: confColors.text, fontFamily: FONT_FAMILY.medium }]}>
        {label} ({confColors.label})
      </Text>
    </View>
  );
}

// ─── PRIORITY CHIP ───────────────────────────────────────────────────────────
interface PriorityChipProps extends ChipProps {
  priority: 'high' | 'medium' | 'low';
}

export function PriorityChip({ label, priority, style }: PriorityChipProps) {
  const { colors } = useTheme();

  const getPriorityColors = () => {
    switch (priority) {
      case 'high':
        return { bg: colors.errorContainer, text: colors.onErrorContainer };
      case 'medium':
        return { bg: colors.warningContainer, text: colors.onWarningContainer };
      case 'low':
      default:
        return { bg: colors.successContainer, text: colors.onSuccessContainer };
    }
  };

  const prioColors = getPriorityColors();

  return (
    <View style={[styles.chip, { backgroundColor: prioColors.bg }, style]}>
      <Text style={[styles.chipText, { color: prioColors.text, fontFamily: FONT_FAMILY.medium }]}>
        {label}
      </Text>
    </View>
  );
}

// ─── REVISION CHIP ───────────────────────────────────────────────────────────
export function RevisionChip({ label, style }: ChipProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: colors.surfaceContainerHigh, borderColor: colors.outline, borderWidth: 1 }, style]}>
      <Text style={[styles.chipText, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
        {label}
      </Text>
    </View>
  );
}

// ─── ISSUE CHIP ──────────────────────────────────────────────────────────────
export function IssueChip({ label, style }: ChipProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: colors.errorContainer }, style]}>
      <Text style={[styles.chipText, { color: colors.onErrorContainer, fontFamily: FONT_FAMILY.medium }]}>
        ⚠️ {label}
      </Text>
    </View>
  );
}

// ─── OFFLINE CHIP ────────────────────────────────────────────────────────────
export function OfflineChip({ label = 'OFFLINE', style }: Partial<ChipProps>) {
  const { colors } = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: colors.errorContainer }, style]}>
      <Text style={[styles.chipText, { color: colors.onErrorContainer, fontFamily: FONT_FAMILY.bold }]}>
        ● {label}
      </Text>
    </View>
  );
}

// ─── ONLINE CHIP ─────────────────────────────────────────────────────────────
export function OnlineChip({ label = 'ONLINE', style }: Partial<ChipProps>) {
  const { colors } = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: colors.successContainer }, style]}>
      <Text style={[styles.chipText, { color: colors.onSuccessContainer, fontFamily: FONT_FAMILY.bold }]}>
        ● {label}
      </Text>
    </View>
  );
}

// ─── SYNC CHIP ───────────────────────────────────────────────────────────────
interface SyncChipProps extends ChipProps {
  syncing: boolean;
}

export function SyncChip({ label, syncing, style }: SyncChipProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.chip, { backgroundColor: syncing ? colors.warningContainer : colors.successContainer }, style]}>
      <Text style={[styles.chipText, { color: syncing ? colors.onWarningContainer : colors.onSuccessContainer, fontFamily: FONT_FAMILY.medium }]}>
        {syncing ? '🔄 ' : '✓ '} {label}
      </Text>
    </View>
  );
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  chip: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: RADIUS.full,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipText: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.1,
  },
});

export { SyncChip as SyncIndicator };
