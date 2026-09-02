// ============================================================
// ReviewScreen — Polished Phase M8 Manual Review Action Placeholder
// ============================================================

import React from 'react';
import { View, StyleSheet, Text, TouchableOpacity, SafeAreaView } from 'react-native';
import { Edit3, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import { navigateCommand } from '@/commands/NavigateCommand';

export default function ReviewScreen() {
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topHeader}>
        <TouchableOpacity onPress={() => navigateCommand.execute('/dashboard')} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.topHeaderTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          MANUAL REVIEW WORKSPACE
        </Text>
      </View>

      <View style={styles.content}>
        <Card style={styles.card} outlined>
          <View style={[styles.iconCircle, { backgroundColor: colors.primaryContainer }]}>
            <Edit3 size={48} color={colors.primary} />
          </View>

          <StatusChip label="PHASE M8 CAPABILITY" status="info" />

          <Text style={[styles.title, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
            OMR Review Workspace Standby
          </Text>

          <Text style={[styles.description, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
            The interactive OMR bubble correction workspace (confidence score overlays, multi-bubble conflict resolution, and examiner overrides) will be activated in **Phase M8**.
          </Text>

          <View style={[styles.featureList, { backgroundColor: colors.surfaceContainer }]}>
            <View style={styles.featureItem}>
              <CheckCircle2 size={16} color={colors.success} />
              <Text style={[styles.featureText, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                Bubble Grid Overlay Components Ready (Phase M3 UI Framework)
              </Text>
            </View>
            <View style={styles.featureItem}>
              <AlertCircle size={16} color={colors.warning} />
              <Text style={[styles.featureText, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                Confidence Threshold Engine Ready
              </Text>
            </View>
          </View>

          <Button
            label="Return to Examiner Dashboard"
            onPress={() => navigateCommand.execute('/dashboard')}
            style={styles.returnBtn}
          />
        </Card>
      </View>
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
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  card: {
    padding: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: TYPOGRAPHY.titleLarge.fontSize,
    marginTop: 12,
    marginBottom: 8,
    textAlign: 'center',
  },
  description: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 20,
  },
  featureList: {
    width: '100%',
    padding: 16,
    borderRadius: RADIUS.md,
    gap: 10,
    marginBottom: 20,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  featureText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    flex: 1,
  },
  returnBtn: {
    width: '100%',
  },
});
