// ============================================================
// DownloadCenterScreen — Package Download Center & Queue Dashboard
// ============================================================

import React, { useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Text,
  TouchableOpacity,
  SafeAreaView,
} from 'react-native';
import { ArrowLeft, Download, Pause, Play, X, Wifi } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { useDownloadStore } from '@/store/downloadStore';
import { downloadWorkflow } from '@/workflows/DownloadWorkflow';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { LinearProgress } from '@/components/charts';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import { navigateCommand } from '@/commands/NavigateCommand';

export default function DownloadCenterScreen() {
  const { colors } = useTheme();
  const queue = useDownloadStore((state) => state.queue);
  const totalSpeedBps = useDownloadStore((state) => state.totalSpeedBps);

  useEffect(() => {
    downloadWorkflow.getDownloadQueue();
  }, []);

  const handleStartSampleDownload = async () => {
    const sampleId = `pkg-geo-${Date.now().toString().slice(-4)}`;
    await downloadWorkflow.startPackageDownload(
      sampleId,
      'Geography World Map Assessment',
      'https://cdn.genalpha-omr.edu/packages/geo-world-map.pkg'
    );
  };

  const speedMb = (totalSpeedBps / (1024 * 1024)).toFixed(1);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <TouchableOpacity onPress={() => navigateCommand.execute('/dashboard')} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.topHeaderTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          PACKAGE DOWNLOAD CENTER
        </Text>
      </View>

      <ScrollView style={styles.content}>
        {/* Speed & Active Queue Overview */}
        <Card style={styles.summaryCard} outlined>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Wifi size={18} color={colors.primary} />
              <Text style={[styles.summaryLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                Current Speed
              </Text>
              <Text style={[styles.summaryValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {speedMb} MB/s
              </Text>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />

            <View style={styles.summaryItem}>
              <Download size={18} color={colors.success} />
              <Text style={[styles.summaryLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                Active Downloads
              </Text>
              <Text style={[styles.summaryValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {queue.filter((i) => i.status === 'downloading' || i.status === 'waiting').length}
              </Text>
            </View>
          </View>
        </Card>

        {/* Trigger New Download Button */}
        <Button
          label="Download Sample Exam Package"
          icon={<Download size={18} color={colors.onPrimary} />}
          onPress={handleStartSampleDownload}
          style={{ marginBottom: 20 }}
        />

        {/* Active Queue List */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
            DOWNLOAD QUEUE & STATUS
          </Text>
        </View>

        {queue.length === 0 ? (
          <Card style={styles.emptyCard} outlined>
            <Download size={36} color={colors.onSurfaceVariant} style={{ alignSelf: 'center', marginBottom: 8 }} />
            <Text style={[styles.emptyTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Download Queue Empty
            </Text>
            <Text style={[styles.emptyDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              Tap the button above to request and stream a new examination package.
            </Text>
          </Card>
        ) : (
          queue.map((item) => (
            <Card key={item.id} style={styles.queueCard} outlined>
              <View style={styles.itemHeader}>
                <View style={styles.itemMeta}>
                  <StatusChip
                    label={item.status.toUpperCase()}
                    status={
                      item.status === 'completed'
                        ? 'success'
                        : item.status === 'downloading' || item.status === 'verifying'
                        ? 'warning'
                        : item.status === 'failed' || item.status === 'corrupted'
                        ? 'error'
                        : 'info'
                    }
                  />
                  <Text style={[styles.itemTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                    {item.packageTitle}
                  </Text>
                  <Text style={[styles.itemUrl, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                    {item.url}
                  </Text>
                </View>

                {/* Controls */}
                <View style={styles.controlRow}>
                  {item.status === 'downloading' && (
                    <TouchableOpacity onPress={() => downloadWorkflow.pauseDownload(item.id)} style={styles.controlBtn}>
                      <Pause size={18} color={colors.primary} />
                    </TouchableOpacity>
                  )}

                  {item.status === 'paused' && (
                    <TouchableOpacity onPress={() => downloadWorkflow.resumeDownload(item.id)} style={styles.controlBtn}>
                      <Play size={18} color={colors.primary} />
                    </TouchableOpacity>
                  )}

                  {(item.status === 'downloading' || item.status === 'waiting') && (
                    <TouchableOpacity onPress={() => downloadWorkflow.cancelDownload(item.id)} style={styles.controlBtn}>
                      <X size={18} color={colors.error} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <LinearProgress progress={item.progressPercentage / 100} />

              <View style={styles.itemFooter}>
                <Text style={[styles.progressText, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                  {item.progressPercentage}% ({(item.bytesDownloaded / (1024 * 1024)).toFixed(1)} / {(item.totalBytes / (1024 * 1024)).toFixed(1)} MB)
                </Text>
                {item.etaSeconds > 0 && (
                  <Text style={[styles.etaText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                    ETA: {item.etaSeconds}s
                  </Text>
                )}
              </View>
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
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    marginTop: 4,
  },
  summaryValue: {
    fontSize: 18,
    marginTop: 2,
  },
  divider: {
    width: 1,
    height: 36,
  },
  sectionHeader: {
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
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
  queueCard: {
    padding: 14,
    marginBottom: 12,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  itemMeta: {
    flex: 1,
    marginRight: 8,
  },
  itemTitle: {
    fontSize: TYPOGRAPHY.bodyLarge.fontSize,
    marginTop: 4,
  },
  itemUrl: {
    fontSize: 11,
    marginTop: 2,
  },
  controlRow: {
    flexDirection: 'row',
    gap: 8,
  },
  controlBtn: {
    padding: 6,
  },
  itemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  progressText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  etaText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
});
