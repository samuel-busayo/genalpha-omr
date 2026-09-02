// ============================================================
// DashboardLayout — Main dashboard viewport wrapper
// Handles connection banner integrations, floating actions and tabs
// ============================================================

import React from 'react';
import { View, StyleSheet, ScrollView, StyleProp, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/providers/ThemeProvider';
import { OfflineBanner } from '@/components/ui/OfflineBanner';

interface DashboardLayoutProps {
  children: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  floatingAction?: React.ReactNode;
}

export function DashboardLayout({
  children,
  contentContainerStyle,
  style,
  floatingAction,
}: DashboardLayoutProps) {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }, style]} edges={['top', 'left', 'right']}>
      <OfflineBanner />
      <View style={styles.body}>
        <ScrollView
          contentContainerStyle={[styles.scrollContent, contentContainerStyle]}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        {floatingAction && <View style={styles.floatingWrapper}>{floatingAction}</View>}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  body: {
    flex: 1,
    position: 'relative',
  },
  scrollContent: {
    flexGrow: 1,
    padding: 20,
  },
  floatingWrapper: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    zIndex: 99,
  },
});
export default DashboardLayout;
