import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View, StyleSheet, Text, TouchableOpacity, SafeAreaView, Dimensions, Alert,
} from 'react-native';
import { CameraView } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft, Flashlight, Grid, Sliders,
} from 'lucide-react-native';
import Animated, {
  useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, Easing,
} from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { cameraPermissionService } from '@/services/CameraPermissionService';
import { scannerWorkflow } from '@/workflows/ScannerWorkflow';
import { captureWorkflow } from '@/workflows/CaptureWorkflow';
import { useScannerStore } from '@/store/scannerStore';
import { toggleTorchCommand } from '@/commands/ToggleTorchCommand';
import { toggleGridCommand } from '@/commands/ToggleGridCommand';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const FRAME_WIDTH = SCREEN_WIDTH * 0.85;
const FRAME_HEIGHT = FRAME_WIDTH * 1.35; // Aspect ratio for OMR sheet

export default function ScannerScreen() {
  const { studentId, packageId } = useLocalSearchParams<{ studentId?: string; packageId?: string }>();
  const { colors } = useTheme();

  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const cameraRef = useRef<CameraView | null>(null);

  const qualityMetrics = useScannerStore((s) => s.qualityMetrics);
  const isAcceptable = useScannerStore((s) => s.isAcceptable);
  const isTorchOn = useScannerStore((s) => s.isTorchOn);
  const isGridOn = useScannerStore((s) => s.isGridOn);
  const isAutoCaptureOn = useScannerStore((s) => s.isAutoCaptureOn);

  const scanLineY = useSharedValue(0);
  const autoCaptureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── 1. Permission & Initialization ──────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const granted = await cameraPermissionService.checkPermissions();
      if (granted) {
        setHasPermission(true);
      } else {
        const req = await cameraPermissionService.requestPermissions();
        setHasPermission(req);
      }
    })();
  }, []);

  useEffect(() => {
    if (hasPermission && studentId && packageId) {
      scannerWorkflow.startScan(studentId, packageId);
    }
    return () => {
      scannerWorkflow.stopScan();
      if (autoCaptureTimerRef.current) clearTimeout(autoCaptureTimerRef.current);
    };
  }, [hasPermission, studentId, packageId]);

  // ── 2. Live Quality Frame Loop ──────────────────────────────────────────────
  useEffect(() => {
    if (!hasPermission) return;
    const interval = setInterval(() => {
      scannerWorkflow.processFrame();
    }, 250);
    return () => clearInterval(interval);
  }, [hasPermission]);

  // ── 3. Scan Line Animation ──────────────────────────────────────────────────
  useEffect(() => {
    scanLineY.value = withRepeat(
      withSequence(
        withTiming(FRAME_HEIGHT - 4, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animatedScanLineStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanLineY.value }],
  }), []);

  // ── 4. Auto Capture Shutter Logic ───────────────────────────────────────────
  useEffect(() => {
    if (isAutoCaptureOn && isAcceptable) {
      if (!autoCaptureTimerRef.current) {
        autoCaptureTimerRef.current = setTimeout(async () => {
          await handleCapture('auto');
        }, 1200); // 1.2s stability threshold
      }
    } else {
      if (autoCaptureTimerRef.current) {
        clearTimeout(autoCaptureTimerRef.current);
        autoCaptureTimerRef.current = null;
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAutoCaptureOn, isAcceptable]);

  // eslint-disable-next-line react-hooks/preserve-manual-memoization
  const handleCapture = useCallback(async (method: 'auto' | 'manual') => {
    try {
      const attempt = await captureWorkflow.triggerCapture(cameraRef.current, method);
      if (attempt) {
        router.push({
          pathname: '/capture-review',
          params: {
            attemptId: attempt.id,
            studentId: studentId || '',
            packageId: packageId || '',
          },
        });
      }
    } catch (err) {
      Alert.alert('Capture Failed', 'Could not process captured sheet. Please try again.');
    }
  }, [studentId, packageId]);

  if (hasPermission === false) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center', padding: 24 }]}>
        <Text style={[styles.title, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold, marginBottom: 12 }]}>
          Camera Permission Denied
        </Text>
        <Text style={[styles.sub, { color: colors.onSurfaceVariant, textAlign: 'center', marginBottom: 24 }]}>
          GenAlpha OMR requires camera access to capture OMR sheets for scoring.
        </Text>
        <TouchableOpacity
          onPress={() => cameraPermissionService.requestPermissions().then(setHasPermission)}
          style={[styles.btn, { backgroundColor: colors.primary }]}
        >
          <Text style={{ color: colors.onPrimary, fontFamily: FONT_FAMILY.bold }}>Grant Camera Permission</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const blurOk = (qualityMetrics?.blurScore || 0) >= 0.6;
  const lightOk = (qualityMetrics?.brightness || 0) >= 0.3 && (qualityMetrics?.brightness || 0) <= 0.85;

  return (
    <View style={styles.container}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        enableTorch={isTorchOn}
        autofocus="on"
      />

      <SafeAreaView style={styles.overlayContainer}>
        {/* Top Toolbar */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
            <ArrowLeft size={22} color="#FFF" />
          </TouchableOpacity>

          <View style={styles.badgeGroup}>
            <StatusChip
              label={isAcceptable ? 'ALIGNED & READY' : 'POSITION OMR SHEET'}
              status={isAcceptable ? 'success' : 'warning'}
            />
          </View>

          <View style={styles.rightIcons}>
            <TouchableOpacity onPress={() => toggleTorchCommand.execute()} style={styles.iconBtn}>
              <Flashlight size={20} color={isTorchOn ? '#FFD700' : '#FFF'} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => toggleGridCommand.execute()} style={styles.iconBtn}>
              <Grid size={20} color={isGridOn ? '#4ADE80' : '#FFF'} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/scanner-settings')} style={styles.iconBtn}>
              <Sliders size={20} color="#FFF" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Viewfinder Guide */}
        <View style={styles.viewfinderCenter}>
          <View
            style={[
              styles.guideFrame,
              {
                borderColor: isAcceptable ? '#4ADE80' : 'rgba(255, 255, 255, 0.6)',
                borderWidth: isAcceptable ? 3 : 2,
              },
            ]}
          >
            {/* Animated Scan Line */}
            <Animated.View style={[styles.scanLine, animatedScanLineStyle]} />

            {/* Corner Indicators */}
            <View style={[styles.corner, styles.cornerTL, { borderColor: isAcceptable ? '#4ADE80' : '#FFF' }]} />
            <View style={[styles.corner, styles.cornerTR, { borderColor: isAcceptable ? '#4ADE80' : '#FFF' }]} />
            <View style={[styles.corner, styles.cornerBL, { borderColor: isAcceptable ? '#4ADE80' : '#FFF' }]} />
            <View style={[styles.corner, styles.cornerBR, { borderColor: isAcceptable ? '#4ADE80' : '#FFF' }]} />

            {/* Alignment Grid Overlay */}
            {isGridOn && (
              <View style={styles.gridOverlay}>
                <View style={styles.gridRow} />
                <View style={styles.gridRow} />
                <View style={styles.gridCol} />
                <View style={styles.gridCol} />
              </View>
            )}
          </View>
        </View>

        {/* Quality Badges Bar */}
        <View style={styles.qualityBar}>
          <View style={[styles.qualityPill, { backgroundColor: blurOk ? 'rgba(74,222,128,0.25)' : 'rgba(239,68,68,0.25)' }]}>
            <Text style={[styles.qualityPillText, { color: blurOk ? '#4ADE80' : '#EF4444' }]}>
              {blurOk ? '✓ Sharp' : '⚠ Blurry'}
            </Text>
          </View>
          <View style={[styles.qualityPill, { backgroundColor: lightOk ? 'rgba(74,222,128,0.25)' : 'rgba(239,68,68,0.25)' }]}>
            <Text style={[styles.qualityPillText, { color: lightOk ? '#4ADE80' : '#EF4444' }]}>
              {lightOk ? '✓ Light OK' : '⚠ Poor Light'}
            </Text>
          </View>
          <View style={[styles.qualityPill, { backgroundColor: isAutoCaptureOn ? 'rgba(59,130,246,0.25)' : 'rgba(255,255,255,0.25)' }]}>
            <Text style={[styles.qualityPillText, { color: isAutoCaptureOn ? '#60A5FA' : '#FFF' }]}>
              {isAutoCaptureOn ? 'Auto-Capture ON' : 'Manual Shutter'}
            </Text>
          </View>
        </View>

        {/* Bottom Shutter Controls */}
        <View style={styles.shutterContainer}>
          <TouchableOpacity
            onPress={() => handleCapture('manual')}
            activeOpacity={0.75}
            style={[
              styles.shutterOuter,
              { borderColor: isAcceptable ? '#4ADE80' : '#FFF' },
            ]}
          >
            <View style={[styles.shutterInner, { backgroundColor: isAcceptable ? '#4ADE80' : '#FFF' }]} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  overlayContainer: { flex: 1, justifyContent: 'space-between' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12 },
  iconBtn: { padding: 10, borderRadius: RADIUS.full, backgroundColor: 'rgba(0,0,0,0.4)' },
  badgeGroup: { alignItems: 'center' },
  rightIcons: { flexDirection: 'row', gap: 8 },
  viewfinderCenter: { alignItems: 'center', justifyContent: 'center' },
  guideFrame: {
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT,
    borderRadius: RADIUS.lg,
    position: 'relative',
    overflow: 'hidden',
  },
  scanLine: { width: '100%', height: 3, backgroundColor: '#4ADE80', shadowColor: '#4ADE80', shadowRadius: 8, shadowOpacity: 0.8 },
  corner: { position: 'absolute', width: 28, height: 28, borderWidth: 4 },
  cornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: RADIUS.md },
  cornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: RADIUS.md },
  cornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: RADIUS.md },
  cornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: RADIUS.md },
  gridOverlay: { ...StyleSheet.absoluteFill, justifyContent: 'space-around' },
  gridRow: { height: 1, backgroundColor: 'rgba(255,255,255,0.25)', width: '100%' },
  gridCol: { width: 1, backgroundColor: 'rgba(255,255,255,0.25)', height: '100%', position: 'absolute' },
  qualityBar: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  qualityPill: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: RADIUS.full },
  qualityPillText: { fontSize: 12, fontFamily: FONT_FAMILY.medium },
  shutterContainer: { alignItems: 'center', paddingBottom: 24 },
  shutterOuter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, alignItems: 'center', justifyContent: 'center', padding: 4 },
  shutterInner: { width: 60, height: 60, borderRadius: 30 },
  title: { fontSize: TYPOGRAPHY.titleLarge.fontSize },
  sub: { fontSize: TYPOGRAPHY.bodyMedium.fontSize },
  btn: { paddingVertical: 12, paddingHorizontal: 24, borderRadius: RADIUS.md },
});
