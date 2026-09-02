// ============================================================
// ScannerLayout — Viewfinder and camera controls layout
// Fullscreen container overlays guides and lighting indicators
// ============================================================

import React from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';

interface ScannerLayoutProps {
  cameraView: React.ReactNode;
  overlay: React.ReactNode;
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ScannerLayout({
  cameraView,
  overlay,
  toolbar,
  footer,
  style,
}: ScannerLayoutProps) {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.neutralBlack }, style]}>
      {/* 1. Viewfinder camera feed (fullscreen) */}
      <View style={StyleSheet.absoluteFill}>{cameraView}</View>

      {/* 2. Visual Alignment overlays */}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {overlay}
      </View>

      {/* 3. Header toolbar (torch, back) */}
      {toolbar && (
        <View style={styles.toolbarWrapper} pointerEvents="box-none">
          {toolbar}
        </View>
      )}

      {/* 4. Footer hints / capture controls */}
      {footer && (
        <View style={styles.footerWrapper} pointerEvents="box-none">
          {footer}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  toolbarWrapper: {
    position: 'absolute',
    top: 54,
    left: 20,
    right: 20,
    zIndex: 20,
  },
  footerWrapper: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    zIndex: 20,
  },
});
export default ScannerLayout;
