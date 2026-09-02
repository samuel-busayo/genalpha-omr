// ============================================================
// WorkspaceLayout — Handles multi-panel corrective screens
// Supports keyboard avoiders and tight, structured workspace frames
// ============================================================

import React from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, StyleProp, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/providers/ThemeProvider';

interface WorkspaceLayoutProps {
  children: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function WorkspaceLayout({ children, header, footer, style }: WorkspaceLayoutProps) {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }, style]} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        {header && <View style={styles.headerWrapper}>{header}</View>}
        <View style={styles.body}>{children}</View>
        {footer && <View style={styles.footerWrapper}>{footer}</View>}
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
  headerWrapper: {
    zIndex: 10,
  },
  body: {
    flex: 1,
    padding: 16,
  },
  footerWrapper: {
    zIndex: 10,
  },
});
export default WorkspaceLayout;
