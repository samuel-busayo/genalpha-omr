// ============================================================
// AnalyticsScreen — Download Analytics & Bandwidth Usage Dashboard
// ============================================================

import React from 'react';
import { View, StyleSheet, ScrollView, Text, TouchableOpacity, SafeAreaView } from 'react-native';
import { ArrowLeft, BarChart2 } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { Card } from '@/components/core/Containers';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import { navigateCommand } from '@/commands/NavigateCommand';

export default function AnalyticsScreen() {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topHeader}>
        <TouchableOpacity onPress={() => navigateCommand.execute('/dashboard')} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.topHeaderTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          DOWNLOAD ANALYTICS
        </Text>
      </View>

      <ScrollView style={styles.content}>
        <Card style={styles.card} outlined>
          <View style={styles.headerRow}>
            <BarChart2 size={24} color={colors.primary} />
            <Text style={[styles.title, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Network & Bandwidth Performance
            </Text>
          </View>

          <View style={styles.grid}>
            <View style={styles.metricItem}>
              <Text style={[styles.metricLabel, { color: colors.onSurfaceVariant }]}>AVERAGE SPEED</Text>
              <Text style={[styles.metricValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                2.4 MB/s
              </Text>
            </View>

            <View style={styles.metricItem}>
              <Text style={[styles.metricLabel, { color: colors.onSurfaceVariant }]}>SUCCESS RATIO</Text>
              <Text style={[styles.metricValue, { color: colors.success, fontFamily: FONT_FAMILY.bold }]}>
                100%
              </Text>
            </View>

            <View style={styles.metricItem}>
              <Text style={[styles.metricLabel, { color: colors.onSurfaceVariant }]}>TOTAL DOWNLOADED</Text>
              <Text style={[styles.metricValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                48.9 MB
              </Text>
            </View>

            <View style={styles.metricItem}>
              <Text style={[styles.metricLabel, { color: colors.onSurfaceVariant }]}>RETRY COUNT</Text>
              <Text style={[styles.metricValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                0
              </Text>
            </View>
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  topHeaderTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  content: {
    padding: 16,
  },
  card: {
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  title: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metricItem: {
    width: '48%',
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: RADIUS.md,
  },
  metricLabel: {
    fontSize: 10,
    letterSpacing: 0.5,
  },
  metricValue: {
    fontSize: 18,
    marginTop: 4,
  },
});
