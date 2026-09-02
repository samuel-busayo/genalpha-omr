// ============================================================
// Scanner Components — Viewfinders, lighting alerts, capture buttons, grids
// Match approved Pixel-perfect spacing boundaries and camera overlay guidelines
// ============================================================

import React, { useEffect } from 'react';
import { View, StyleSheet, Text, TouchableOpacity } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Zap, Grid, Sun } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

// ─── SCANNER OVERLAY / VIEWFINDER / ALIGNMENT GUIDE ──────────────────────────
export function ScannerOverlay() {
  return (
    <View style={styles.overlayContainer}>
      <View style={styles.maskRow} />
      <View style={styles.maskMiddle}>
        <View style={styles.maskSide} />
        <View style={styles.viewfinder}>
          <ViewfinderCorners />
          <ScanAnimation />
        </View>
        <View style={styles.maskSide} />
      </View>
      <View style={styles.maskRow} />
    </View>
  );
}

function ViewfinderCorners() {
  const { colors } = useTheme();
  return (
    <View style={styles.corners}>
      <View style={[styles.corner, styles.topLeft, { borderColor: colors.primary }]} />
      <View style={[styles.corner, styles.topRight, { borderColor: colors.primary }]} />
      <View style={[styles.corner, styles.bottomLeft, { borderColor: colors.primary }]} />
      <View style={[styles.corner, styles.bottomRight, { borderColor: colors.primary }]} />
    </View>
  );
}

// ─── SCAN ANIMATION ──────────────────────────────────────────────────────────
export function ScanAnimation() {
  const { colors, reducedMotion } = useTheme();
  const translateY = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;
    translateY.value = withRepeat(
      withTiming(260, { duration: 2500, easing: Easing.bezier(0.4, 0, 0.2, 1) }),
      -1,
      true
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateY: translateY.value }],
    };
  }, []);

  return (
    <Animated.View style={[styles.scanLine, { backgroundColor: colors.primary }, animatedStyle]} />
  );
}

// ─── CAMERA TOOLBAR / BUTTONS ────────────────────────────────────────────────
interface ToolbarProps {
  onBack: () => void;
  torchActive: boolean;
  onToggleTorch: () => void;
  gridActive: boolean;
  onToggleGrid: () => void;
}

export function CameraToolbar({
  onBack,
  torchActive,
  onToggleTorch,
  gridActive,
  onToggleGrid,
}: ToolbarProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.toolbar}>
      <TouchableOpacity
        onPress={onBack}
        style={[styles.toolBtn, { backgroundColor: 'rgba(0,0,0,0.5)' }]}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Text style={{ color: '#fff', fontSize: 18 }}>✕</Text>
      </TouchableOpacity>

      <View style={styles.toolGroup}>
        <TouchableOpacity
          onPress={onToggleTorch}
          style={[
            styles.toolBtn,
            { backgroundColor: torchActive ? colors.primary : 'rgba(0,0,0,0.5)' },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Toggle Flash"
        >
          <Zap size={20} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onToggleGrid}
          style={[
            styles.toolBtn,
            { backgroundColor: gridActive ? colors.primary : 'rgba(0,0,0,0.5)' },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Toggle Camera Grid"
        >
          <Grid size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── CAPTURE BUTTON ──────────────────────────────────────────────────────────
export function CaptureButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[styles.captureBtn, { borderColor: '#fff' }]}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel="Capture answer sheet"
    >
      <View style={[styles.captureInner, { backgroundColor: colors.primary }]} />
    </TouchableOpacity>
  );
}

// ─── LIGHTING INDICATOR ──────────────────────────────────────────────────────
export function LightingIndicator({ lux }: { lux: number }) {
  const { colors } = useTheme();
  const lowLight = lux < 50;

  return (
    <View style={[styles.indicatorBadge, { backgroundColor: lowLight ? colors.errorContainer : 'rgba(0,0,0,0.6)' }]}>
      <Sun size={16} color={lowLight ? colors.onErrorContainer : '#fff'} />
      <Text
        style={[
          styles.indicatorText,
          {
            color: lowLight ? colors.onErrorContainer : '#fff',
            fontFamily: FONT_FAMILY.medium,
          },
        ]}
      >
        {lowLight ? 'LOW LIGHT ALERT' : 'LIGHT OK'}
      </Text>
    </View>
  );
}

// ─── CAMERA GRID ─────────────────────────────────────────────────────────────
export function CameraGrid() {
  return (
    <View style={styles.gridContainer} pointerEvents="none">
      <View style={styles.gridRow} />
      <View style={styles.gridRow} />
      <View style={styles.gridCol} />
      <View style={styles.gridCol} />
    </View>
  );
}

// ─── SCAN SUCCESS / FAILURE OVERLAYS ─────────────────────────────────────────
export function ScanSuccessOverlay() {
  const { colors } = useTheme();
  return (
    <View style={[styles.feedbackOverlay, { backgroundColor: 'rgba(22,81,50,0.3)' }]}>
      <View style={[styles.feedbackBadge, { backgroundColor: colors.success }]}>
        <Text style={[styles.feedbackTextLabel, { color: '#fff', fontFamily: FONT_FAMILY.bold }]}>
          ✓ SCAN SUCCESS
        </Text>
      </View>
    </View>
  );
}

export function ScanFailureOverlay({ reason }: { reason: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.feedbackOverlay, { backgroundColor: 'rgba(186,26,26,0.3)' }]}>
      <View style={[styles.feedbackBadge, { backgroundColor: colors.error }]}>
        <Text style={[styles.feedbackTextLabel, { color: '#fff', fontFamily: FONT_FAMILY.bold }]}>
          ⚠️ {reason.toUpperCase()}
        </Text>
      </View>
    </View>
  );
}

// ─── SCANNER FOOTER / HINTS ──────────────────────────────────────────────────
export function ScannerFooter({ onManualSelect }: { onManualSelect: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.footer}>
      <ScannerHint text="Align the OMR boundary dots inside the viewfinder corners" />
      <TouchableOpacity
        onPress={onManualSelect}
        style={[styles.manualBtn, { backgroundColor: colors.surfaceVariant }]}
        accessibilityRole="button"
        accessibilityLabel="Manual select student package"
      >
        <Text style={[styles.manualText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
          Select Manually
        </Text>
      </TouchableOpacity>
    </View>
  );
}

export function ScannerHint({ text }: { text: string }) {
  return (
    <View style={styles.hintContainer}>
      <Text style={[styles.hintText, { fontFamily: FONT_FAMILY.regular }]}>
        {text}
      </Text>
    </View>
  );
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  overlayContainer: {
    flex: 1,
    flexDirection: 'column',
  },
  maskRow: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  maskMiddle: {
    flexDirection: 'row',
    height: 280,
  },
  maskSide: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  viewfinder: {
    width: 280,
    height: 280,
    position: 'relative',
    overflow: 'hidden',
  },
  corners: {
    ...StyleSheet.absoluteFill,
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderWidth: 4,
  },
  topLeft: {
    top: 0,
    left: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  topRight: {
    top: 0,
    right: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderRightWidth: 0,
    borderTopWidth: 0,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderLeftWidth: 0,
    borderTopWidth: 0,
  },
  scanLine: {
    position: 'absolute',
    left: 4,
    right: 4,
    height: 3,
    top: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 2,
    elevation: 4,
  },
  // Toolbar
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  toolGroup: {
    flexDirection: 'row',
    gap: 12,
  },
  toolBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Capture button
  captureBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
  },
  captureInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  // Indicators
  indicatorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    alignSelf: 'center',
    marginBottom: 16,
  },
  indicatorText: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
  },
  // Grid
  gridContainer: {
    ...StyleSheet.absoluteFill,
  },
  gridRow: {
    flex: 1,
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(255,255,255,0.3)',
  },
  gridCol: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 0.5,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  // Feedback
  feedbackOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 30,
  },
  feedbackBadge: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: RADIUS.md,
  },
  feedbackTextLabel: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    letterSpacing: 0.5,
  },
  // Footer
  footer: {
    width: '100%',
    alignItems: 'center',
    gap: 12,
  },
  hintContainer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: RADIUS.md,
  },
  hintText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    textAlign: 'center',
  },
  manualBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manualText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
});
export { ScannerOverlay as AlignmentGuide }; // aliases
export { ScannerHint as ScannerFooterHint };
export { LightingIndicator as LightingAlert };
