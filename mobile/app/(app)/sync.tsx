import React, { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, Text, ScrollView, TouchableOpacity, SafeAreaView, RefreshControl } from 'react-native';
import { router } from 'expo-router';
import {
  ArrowLeft, RefreshCw, CheckCircle2, AlertCircle, Clock, ShieldAlert, Wifi, WifiOff,
} from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { resultSyncWorkflow } from '@/workflows/ResultSyncWorkflow';
import { connectivityService } from '@/services/ConnectivityService';
import { useSyncStore } from '@/store/syncStore';
import { Card, Accordion } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

export default function SyncCenterScreen() {
  const { colors } = useTheme();

  const counts = useSyncStore((s) => s.counts);
  const queueItems = useSyncStore((s) => s.queueItems);
  const isSyncing = useSyncStore((s) => s.isSyncing);
  const [isOnline, setIsOnline] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadQueueData = useCallback(async () => {
    const conn = await connectivityService.getState();
    setIsOnline(conn.isOnline);
    await resultSyncWorkflow.refreshQueueState();
  }, []);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      const conn = await connectivityService.getState();
      if (isMounted) setIsOnline(conn.isOnline);
      await resultSyncWorkflow.refreshQueueState();
    })();
    const unsubscribe = connectivityService.addListener((state) => {
      if (isMounted) setIsOnline(state.isOnline);
    });
    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadQueueData();
    setRefreshing(false);
  };

  const handleSyncAll = async () => {
    await resultSyncWorkflow.syncAll();
  };

  const handleRetryItem = async (resultId: string) => {
    await resultSyncWorkflow.retryFailed(resultId);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Network Connectivity Banner */}
      <View style={[styles.netBanner, { backgroundColor: isOnline ? colors.successContainer : colors.warningContainer }]}>
        {isOnline ? <Wifi size={16} color={colors.success} /> : <WifiOff size={16} color={colors.warning} />}
        <Text style={[styles.netText, { color: isOnline ? colors.onSuccessContainer : colors.onWarningContainer, fontFamily: FONT_FAMILY.medium }]}>
          {isOnline ? 'ONLINE — Ready to sync results with server' : 'OFFLINE — Results safely stored on this device'}
        </Text>
      </View>

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          OFFLINE SYNC CENTER
        </Text>
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Sync Summary Tile Grid */}
        <Animated.View entering={FadeInDown.duration(400)} style={styles.tileGrid}>
          <Card style={styles.tile} outlined>
            <Clock size={20} color={colors.warning} />
            <Text style={[styles.tileVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {counts.pending}
            </Text>
            <Text style={[styles.tileLbl, { color: colors.onSurfaceVariant }]}>Pending</Text>
          </Card>

          <Card style={styles.tile} outlined>
            <CheckCircle2 size={20} color={colors.success} />
            <Text style={[styles.tileVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {counts.synced}
            </Text>
            <Text style={[styles.tileLbl, { color: colors.onSurfaceVariant }]}>Synced</Text>
          </Card>

          <Card style={styles.tile} outlined>
            <AlertCircle size={20} color={colors.error} />
            <Text style={[styles.tileVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {counts.failed}
            </Text>
            <Text style={[styles.tileLbl, { color: colors.onSurfaceVariant }]}>Failed</Text>
          </Card>

          <Card style={styles.tile} outlined>
            <ShieldAlert size={20} color={colors.error} />
            <Text style={[styles.tileVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {counts.conflict}
            </Text>
            <Text style={[styles.tileLbl, { color: colors.onSurfaceVariant }]}>Conflicts</Text>
          </Card>
        </Animated.View>

        {/* Global Action CTAs */}
        <View style={styles.ctaGroup}>
          <Button
            label={isSyncing ? 'Synchronizing Queue...' : 'Sync All Pending Results'}
            loading={isSyncing}
            disabled={!isOnline || counts.pending === 0}
            icon={<RefreshCw size={18} color={colors.onPrimary} />}
            onPress={handleSyncAll}
          />
          {counts.conflict > 0 && (
            <Button
              label={`Resolve ${counts.conflict} Sync Conflicts`}
              variant="outlined"
              icon={<ShieldAlert size={18} color={colors.error} />}
              onPress={() => router.push('/results/conflicts')}
              style={{ marginTop: 10 }}
            />
          )}
        </View>

        {/* Queue Items Section */}
        <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
          SYNC QUEUE ENGINE ({queueItems.length})
        </Text>

        {queueItems.length === 0 ? (
          <Card style={styles.emptyCard} outlined>
            <CheckCircle2 size={40} color={colors.success} />
            <Text style={[styles.emptyTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              All Offline Results Synchronized
            </Text>
            <Text style={[styles.emptySub, { color: colors.onSurfaceVariant }]}>
              No pending items in queue. All examination results have been verified by server.
            </Text>
          </Card>
        ) : (
          queueItems.map((item) => (
            <Card key={item.id} style={styles.queueItemCard} outlined>
              <View style={styles.queueHeader}>
                <Text style={[styles.queueTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                  Result #{item.finalizedResultId.substring(0, 8)}
                </Text>
                <StatusChip
                  label={item.status.toUpperCase()}
                  status={item.status === 'synced' ? 'success' : item.status === 'failed' || item.status === 'conflict' ? 'error' : 'warning'}
                />
              </View>

              <Text style={[styles.queueMeta, { color: colors.onSurfaceVariant }]}>
                Attempts: {item.attemptCount} · Key: {item.idempotencyKey.substring(0, 20)}...
              </Text>

              {item.lastError && (
                <Text style={[styles.queueErr, { color: colors.error }]}>
                  Error: {item.lastError}
                </Text>
              )}

              {item.status === 'failed' && (
                <TouchableOpacity
                  onPress={() => handleRetryItem(item.finalizedResultId)}
                  style={[styles.retryBtn, { backgroundColor: colors.surfaceContainerHigh }]}
                >
                  <RefreshCw size={14} color={colors.primary} />
                  <Text style={[styles.retryText, { color: colors.primary, fontFamily: FONT_FAMILY.medium }]}>
                    Retry Sync
                  </Text>
                </TouchableOpacity>
              )}
            </Card>
          ))
        )}

        {/* Expandable Diagnostics Accordion */}
        <Accordion title="TECHNICAL DIAGNOSTICS & SYNC LOGS" style={{ marginTop: 20, marginBottom: 32 }}>
          <View style={styles.diagBox}>
            <Text style={[styles.diagText, { color: colors.onSurfaceVariant }]}>
              Idempotency Format: tenant + exam + student + revision + device
            </Text>
            <Text style={[styles.diagText, { color: colors.onSurfaceVariant }]}>
              Retry Strategy: Exponential Backoff (Base: 2s, Cap: 300s, Max Attempts: 5)
            </Text>
            <Text style={[styles.diagText, { color: colors.onSurfaceVariant }]}>
              Checksum Algorithm: Canonical SHA-256 Digest
            </Text>
            <Text style={[styles.diagText, { color: colors.onSurfaceVariant }]}>
              Ingestion Contract: POST /api/v1/results/packages/ingest
            </Text>
          </View>
        </Accordion>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  netBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  netText: { fontSize: 12, flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: TYPOGRAPHY.titleMedium.fontSize },
  content: { paddingHorizontal: 16 },
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  tile: { width: '48%', padding: 14, alignItems: 'center', gap: 4 },
  tileVal: { fontSize: 22 },
  tileLbl: { fontSize: 11 },
  ctaGroup: { marginBottom: 20 },
  sectionTitle: { fontSize: TYPOGRAPHY.labelSmall.fontSize, letterSpacing: 0.5, marginBottom: 10 },
  emptyCard: { padding: 32, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: TYPOGRAPHY.titleSmall.fontSize },
  emptySub: { fontSize: TYPOGRAPHY.bodySmall.fontSize, textAlign: 'center' },
  queueItemCard: { padding: 14, marginBottom: 10 },
  queueHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  queueTitle: { fontSize: 14 },
  queueMeta: { fontSize: 11 },
  queueErr: { fontSize: 11, marginTop: 4 },
  retryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: RADIUS.sm, alignSelf: 'flex-start', marginTop: 8 },
  retryText: { fontSize: 12 },
  diagBox: { gap: 6 },
  diagText: { fontSize: 11, lineHeight: 16 },
});
