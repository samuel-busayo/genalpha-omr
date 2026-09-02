// ============================================================
// ReviewLayout — Split-pane OMR workspace corrector layout
// Optimized for bubble checking grids and manual selection panels
// ============================================================

import React from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, StyleProp, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/providers/ThemeProvider';

interface ReviewLayoutProps {
  sheetView: React.ReactNode;
  correctionPanel: React.ReactNode;
  toolbar?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ReviewLayout({ sheetView, correctionPanel, toolbar, style }: ReviewLayoutProps) {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }, style]} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        {toolbar && <View style={styles.toolbarWrapper}>{toolbar}</View>}
        <View style={styles.main}>
          <View style={styles.sheetPane}>{sheetView}</View>
          <View style={[styles.correctionPane, { borderTopWidth: 1.5, borderTopColor: colors.outline }]}>
            {correctionPanel}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  toolbarWrapper: {
    zIndex: 10,
  },
  main: {
    flex: 1,
    flexDirection: 'column',
  },
  sheetPane: {
    flex: 1.2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  correctionPane: {
    flex: 1,
    padding: 16,
  },
});
export default ReviewLayout;
