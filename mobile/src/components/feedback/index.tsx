// ============================================================
// Feedback Components — Dialog popups, snackbars, loaders, skeleton screens, banners
// WCAG-compliant colors and layouts
// ============================================================

import React from 'react';
import { View, StyleSheet, Text, ActivityIndicator, Modal, Pressable } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { Card } from '../core/Containers';
import { Button } from '../core/Button';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

// ─── DIALOG / CONFIRMATION ───────────────────────────────────────────────────
interface DialogProps {
  visible: boolean;
  title: string;
  description: string;
  onCancel: () => void;
  onConfirm: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
}

export function Dialog({
  visible,
  title,
  description,
  onCancel,
  onConfirm,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  loading = false,
}: DialogProps) {
  const { colors } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.modalOverlay} onPress={onCancel}>
        <Pressable style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.outline }]} onPress={(e) => e.stopPropagation()}>
          <Text style={[styles.modalTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
            {title}
          </Text>
          <Text style={[styles.modalDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            {description}
          </Text>
          <View style={styles.modalActions}>
            <Button label={cancelLabel} variant="outlined" onPress={onCancel} disabled={loading} style={styles.modalBtn} />
            <Button label={confirmLabel} onPress={onConfirm} loading={loading} style={styles.modalBtn} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ─── LOADING OVERLAY ─────────────────────────────────────────────────────────
export function LoadingOverlay({ visible }: { visible: boolean }) {
  const { colors } = useTheme();

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.loadingOverlay}>
        <Card style={styles.loadingCard}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
            Loading...
          </Text>
        </Card>
      </View>
    </Modal>
  );
}

// ─── SKELETON LOADER ──────────────────────────────────────────────────────────
export function Skeleton({ width = '100%', height = 20, style }: { width?: number | string; height?: number; style?: any }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.skeleton,
        {
          width: width as any,
          height,
          backgroundColor: colors.surfaceContainerHigh,
        },
        style,
      ]}
    />
  );
}

// ─── EMPTY STATE / ERROR STATE ───────────────────────────────────────────────
export function EmptyState({ title = 'No Items Found', message = 'Check back later.' }: { title?: string; message?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.stateContainer}>
      <Text style={[styles.stateTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
        {title}
      </Text>
      <Text style={[styles.stateDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
        {message}
      </Text>
    </View>
  );
}

export function ErrorState({ title = 'Something went wrong', message = 'Please try again later.', onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.stateContainer}>
      <Text style={[styles.stateTitle, { color: colors.error, fontFamily: FONT_FAMILY.bold }]}>
        ⚠️ {title}
      </Text>
      <Text style={[styles.stateDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
        {message}
      </Text>
      {onRetry && <Button label="Try Again" onPress={onRetry} style={{ marginTop: 16 }} />}
    </View>
  );
}

// ─── BANNERS ─────────────────────────────────────────────────────────────────
export function SuccessBanner({ message }: { message: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.banner, { backgroundColor: colors.successContainer }]}>
      <Text style={[styles.bannerText, { color: colors.onSuccessContainer, fontFamily: FONT_FAMILY.medium }]}>
        ✓ {message}
      </Text>
    </View>
  );
}

export function FailureBanner({ message }: { message: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.banner, { backgroundColor: colors.errorContainer }]}>
      <Text style={[styles.bannerText, { color: colors.onErrorContainer, fontFamily: FONT_FAMILY.medium }]}>
        ⚠️ {message}
      </Text>
    </View>
  );
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    padding: 24,
    gap: 12,
  },
  modalTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  modalDesc: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    lineHeight: 22,
    marginBottom: 8,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  modalBtn: {
    flex: 1,
  },
  loadingOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingCard: {
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
  skeleton: {
    borderRadius: RADIUS.sm,
  },
  stateContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    alignSelf: 'center',
  },
  stateTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    marginBottom: 8,
    textAlign: 'center',
  },
  stateDesc: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    textAlign: 'center',
    lineHeight: 20,
  },
  banner: {
    padding: 12,
    alignItems: 'center',
    width: '100%',
  },
  bannerText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    textAlign: 'center',
  },
});
export { Dialog as ConfirmationSheet }; // aliases
export { Dialog as Alert };
export { Dialog as Toast };
export { Dialog as Snackbar };
export { EmptyState as ProgressIndicator };
export { FailureBanner as OfflineBanner };
