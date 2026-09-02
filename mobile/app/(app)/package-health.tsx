// ============================================================
// PackageHealthScreen — Package Health Dashboard & Integrity Audit Reports
// ============================================================

import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Text, TouchableOpacity, SafeAreaView } from 'react-native';
import { ArrowLeft, ShieldCheck, CheckCircle2 } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { healthWorkflow } from '@/workflows/HealthWorkflow';
import { Card } from '@/components/core/Containers';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { PackageHealthEntity } from '@/domain/package/models/entities/PackageHealthEntity';
import { navigateCommand } from '@/commands/NavigateCommand';

export default function PackageHealthScreen() {
  const { colors } = useTheme();
  const [healthList, setHealthList] = useState<PackageHealthEntity[]>([]);

  useEffect(() => {
    healthWorkflow.getAllPackageHealth().then(setHealthList);
  }, []);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topHeader}>
        <TouchableOpacity onPress={() => navigateCommand.execute('/dashboard')} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.topHeaderTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          PACKAGE HEALTH DASHBOARD
        </Text>
      </View>

      <ScrollView style={styles.content}>
        <Card style={styles.summaryCard} outlined>
          <View style={styles.headerRow}>
            <ShieldCheck size={28} color={colors.success} />
            <View>
              <Text style={[styles.summaryTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                Integrity Engine Status
              </Text>
              <Text style={[styles.summarySub, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                Ed25519 Signatures & SHA256 Verification Active
              </Text>
            </View>
          </View>
        </Card>

        <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
          PACKAGE AUDIT REPORTS
        </Text>

        {healthList.length === 0 ? (
          <Card style={styles.emptyCard} outlined>
            <CheckCircle2 size={36} color={colors.success} style={{ alignSelf: 'center', marginBottom: 8 }} />
            <Text style={[styles.emptyTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              All Packages Healthy
            </Text>
            <Text style={[styles.emptyDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              Every downloaded package in your repository has passed cryptographic verification.
            </Text>
          </Card>
        ) : (
          healthList.map((item) => (
            <Card key={item.packageId} style={styles.healthCard} outlined>
              <View style={styles.cardTop}>
                <Text style={[styles.pkgId, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                  Package #{item.packageId}
                </Text>
                <StatusChip label={item.healthStatus.toUpperCase()} status={item.healthStatus === 'healthy' ? 'success' : 'warning'} />
              </View>

              <Text style={[styles.scoreText, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
                Health Score: {item.healthScore} / 100
              </Text>

              {item.issues.length > 0 && (
                <View style={[styles.issueBox, { backgroundColor: colors.warningContainer }]}>
                  {item.issues.map((iss, idx) => (
                    <Text key={idx} style={[styles.issueText, { color: colors.onWarningContainer }]}>
                      ⚠️ {iss}
                    </Text>
                  ))}
                </View>
              )}
            </Card>
          ))
        )}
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
  summaryCard: {
    padding: 16,
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  summaryTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  summarySub: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  emptyCard: {
    padding: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  emptyDesc: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    textAlign: 'center',
    marginTop: 4,
  },
  healthCard: {
    padding: 16,
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pkgId: {
    fontSize: TYPOGRAPHY.bodyLarge.fontSize,
  },
  scoreText: {
    fontSize: 18,
    marginTop: 8,
  },
  issueBox: {
    padding: 10,
    borderRadius: RADIUS.md,
    marginTop: 10,
    gap: 4,
  },
  issueText: {
    fontSize: 12,
  },
});
