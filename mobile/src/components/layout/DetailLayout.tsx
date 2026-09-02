// ============================================================
// DetailLayout — generic single object review (detail view)
// Handles top-bar headers and keyboard wrappers
// ============================================================

import React from 'react';
import { View, StyleSheet, ScrollView, StyleProp, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/providers/ThemeProvider';

interface DetailLayoutProps {
  children: React.ReactNode;
  header?: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
}

export function DetailLayout({ children, header, contentContainerStyle, style }: DetailLayoutProps) {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }, style]} edges={['top', 'left', 'right']}>
      {header && <View style={styles.headerWrapper}>{header}</View>}
      <ScrollView
        contentContainerStyle={[styles.scrollContent, contentContainerStyle]}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerWrapper: {
    zIndex: 10,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 16,
  },
});
export default DetailLayout;
