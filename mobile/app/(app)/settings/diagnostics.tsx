import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Text, ScrollView, TouchableOpacity, SafeAreaView, Alert, Share } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Activity, Database, Wifi, Download } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { AppConfig } from '@/config/env';
import { databaseIntegrityService, DatabaseDiagnosticsReport } from '@/services/DatabaseIntegrityService';
import { connectivityService } from '@/services/ConnectivityService';
import { diagnosticsExportService } from '@/services/DiagnosticsExportService';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';


export default function DiagnosticsScreen() {
  const { colors } = useTheme();

  const [dbReport, setDbReport] = useState<DatabaseDiagnosticsReport | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [latency, setLatency] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      const [report, conn, lat] = await Promise.all([
        databaseIntegrityService.runIntegrityCheck(),
        connectivityService.getState(),
        connectivityService.estimateLatency(),
      ]);
      setDbReport(report);
      setIsOnline(conn.isOnline);
      setLatency(lat);
    })();
  }, []);

  const [isExporting, setIsExporting] = useState(false);

  const handleExportDiagnostics = async () => {
    try {
      setIsExporting(true);
      const json = await diagnosticsExportService.exportAsJson();
      await Share.share({
        title: 'GenAlpha OMR Diagnostics',
        message: json,
      });
    } catch {
      Alert.alert('Export Failed', 'Could not generate diagnostics report. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          SYSTEM DIAGNOSTICS & HEALTH
        </Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>

        {/* App Build Metadata */}
        <Animated.View entering={FadeInDown.duration(400)}>
          <Card style={styles.card} outlined>
            <View style={styles.cardHeader}>
              <Activity size={20} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                BUILD & ENVIRONMENT
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
            <View style={styles.infoRow}>
              <Text style={[styles.infoLbl, { color: colors.onSurfaceVariant }]}>App Version</Text>
              <Text style={[styles.infoVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                v{AppConfig.appVersion} (Build {AppConfig.buildNumber})
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLbl, { color: colors.onSurfaceVariant }]}>Environment</Text>
              <Text style={[styles.infoVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                {AppConfig.environment.toUpperCase()} ({AppConfig.buildMode})
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLbl, { color: colors.onSurfaceVariant }]}>Vision Provider</Text>
              <Text style={[styles.infoVal, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
                {AppConfig.visionProvider.toUpperCase()}
              </Text>
            </View>
          </Card>
        </Animated.View>

        {/* Database Health Card */}
        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <Card style={styles.card} outlined>
            <View style={styles.cardHeader}>
              <Database size={20} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                SQLITE DATABASE HEALTH
              </Text>
              {dbReport && (
                <StatusChip
                  label={dbReport.isHealthy ? 'HEALTHY' : 'CORRUPTED'}
                  status={dbReport.isHealthy ? 'success' : 'error'}
                />
              )}
            </View>
            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
            {dbReport && (
              <View style={styles.grid}>
                <View style={styles.gridItem}>
                  <Text style={[styles.gridVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                    {dbReport.tableCounts.finalizedResults}
                  </Text>
                  <Text style={[styles.gridLbl, { color: colors.onSurfaceVariant }]}>Finalized Results</Text>
                </View>
                <View style={styles.gridItem}>
                  <Text style={[styles.gridVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                    {dbReport.tableCounts.syncQueue}
                  </Text>
                  <Text style={[styles.gridLbl, { color: colors.onSurfaceVariant }]}>Queue Items</Text>
                </View>
                <View style={styles.gridItem}>
                  <Text style={[styles.gridVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                    {dbReport.tableCounts.students}
                  </Text>
                  <Text style={[styles.gridLbl, { color: colors.onSurfaceVariant }]}>Students</Text>
                </View>
                <View style={styles.gridItem}>
                  <Text style={[styles.gridVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                    {dbReport.appliedMigrationsCount}
                  </Text>
                  <Text style={[styles.gridLbl, { color: colors.onSurfaceVariant }]}>Migrations</Text>
                </View>
              </View>
            )}
          </Card>
        </Animated.View>

        {/* Network & Connectivity */}
        <Animated.View entering={FadeInDown.delay(150).duration(400)}>
          <Card style={styles.card} outlined>
            <View style={styles.cardHeader}>
              <Wifi size={20} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                NETWORK PERFORMANCE
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
            <View style={styles.infoRow}>
              <Text style={[styles.infoLbl, { color: colors.onSurfaceVariant }]}>Status</Text>
              <Text style={[styles.infoVal, { color: isOnline ? colors.success : colors.warning, fontFamily: FONT_FAMILY.bold }]}>
                {isOnline ? 'ONLINE' : 'OFFLINE'}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLbl, { color: colors.onSurfaceVariant }]}>Latency</Text>
              <Text style={[styles.infoVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                {latency ? `${latency} ms` : 'N/A'}
              </Text>
            </View>
          </Card>
        </Animated.View>

        {/* Export Diagnostics Button */}
        <Button
          label={isExporting ? 'Exporting...' : 'Export System Diagnostics'}
          icon={<Download size={18} color={colors.onPrimary} />}
          onPress={handleExportDiagnostics}
          style={{ marginTop: 12, marginBottom: 32 }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: TYPOGRAPHY.titleMedium.fontSize },
  content: { paddingHorizontal: 16 },
  card: { padding: 16, marginBottom: 14 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { flex: 1, fontSize: TYPOGRAPHY.bodyLarge.fontSize },
  divider: { height: 1, marginVertical: 12 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 4 },
  infoLbl: { fontSize: 13 },
  infoVal: { fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 4 },
  gridItem: { width: '46%', padding: 10, alignItems: 'center', gap: 2 },
  gridVal: { fontSize: 18 },
  gridLbl: { fontSize: 11 },
});
