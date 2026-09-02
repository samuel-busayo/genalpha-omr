import React from 'react';
import { View, StyleSheet, Text } from 'react-native';

import { PageHeader } from '@/components/ui';
import { useTheme } from '@/providers/ThemeProvider';

export default function ModalScreen() {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <PageHeader title="Quick Actions" subtitle="Modal stack placeholder screen" />
      <View style={styles.content}>
        <Text style={{ color: colors.onSurfaceVariant }}>
          Any overlay operations (e.g. details reviews or scanner guides info dialogs) map here as card sheets.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
  },
  content: {
    marginTop: 16,
  },
});
