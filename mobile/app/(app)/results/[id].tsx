import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Text, ScrollView, TouchableOpacity, SafeAreaView, Alert } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { ArrowLeft, Lock, History, RefreshCw, ShieldCheck } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { resultSyncWorkflow } from '@/workflows/ResultSyncWorkflow';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { FinalizedResult } from '@/types/workspace';

export default function ResultDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();

  const [result, setResult] = useState<FinalizedResult | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const res = await resultVaultRepository.getFinalizedResultById(id);
      if (res) {
        setResult(res);
      }
    })();
  }, [id]);

  const handleSyncNow = async () => {
    if (!result) return;
    setIsSyncing(true);
    try {
      const success = await resultSyncWorkflow.syncResult(result.id);
      if (success) {
        const updated = await resultVaultRepository.getFinalizedResultById(result.id);
        if (updated) setResult(updated);
        Alert.alert('Sync Complete', 'Result successfully synchronized and acknowledged by server.');
      } else {
        Alert.alert('Sync Failed', 'Result queued for retry. Check network connection.');
      }
    } finally {
      setIsSyncing(false);
    }
  };

  if (!result) return null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          RESULT DETAIL
        </Text>
        <TouchableOpacity onPress={() => router.push(`/results/${result.id}/history`)} style={styles.iconBtn}>
          <History size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Status Card */}
        <Animated.View entering={FadeInDown.duration(400)}>
          <Card style={styles.statusCard} outlined>
            <View style={styles.statusHeader}>
              <View style={styles.statusLeft}>
                <Lock size={20} color={colors.primary} />
                <Text style={[styles.lockTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                  Immutable Result (Rev {result.revision})
                </Text>
              </View>
              <StatusChip
                label={result.syncState.toUpperCase()}
                status={result.syncState === 'synced' ? 'success' : result.syncState === 'conflict' ? 'error' : 'warning'}
              />
            </View>

            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />

            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.onSurfaceVariant }]}>Student</Text>
              <Text style={[styles.infoVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {result.studentName} ({result.studentOmrId})
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.onSurfaceVariant }]}>Exam / Subject</Text>
              <Text style={[styles.infoVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                {result.subject} · {result.className}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.onSurfaceVariant }]}>Final Score</Text>
              <Text style={[styles.infoVal, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
                {result.score} Marks ({result.percentage.toFixed(1)}%)
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.onSurfaceVariant }]}>Finalized At</Text>
              <Text style={[styles.infoVal, { color: colors.onSurface }]}>
                {new Date(result.finalizedAt).toLocaleString()}
              </Text>
            </View>
          </Card>
        </Animated.View>

        {/* Integrity Hash Card */}
        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <Card style={styles.hashCard} outlined>
            <View style={styles.hashHeader}>
              <ShieldCheck size={18} color={colors.success} />
              <Text style={[styles.hashTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                SHA-256 INTEGRITY CHECKSUM
              </Text>
            </View>
            <Text style={[styles.hashVal, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              {result.integrityHash}
            </Text>
          </Card>
        </Animated.View>

        {/* Breakdown Stats */}
        <Animated.View entering={FadeInDown.delay(150).duration(400)}>
          <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
            ANSWER STATS
          </Text>
          <Card style={styles.statsCard} outlined>
            <View style={styles.statsRow}>
              <View style={styles.statCol}>
                <Text style={[styles.statVal, { color: colors.success, fontFamily: FONT_FAMILY.bold }]}>
                  {result.correctCount}
                </Text>
                <Text style={[styles.statLbl, { color: colors.onSurfaceVariant }]}>Correct</Text>
              </View>
              <View style={styles.statCol}>
                <Text style={[styles.statVal, { color: colors.error, fontFamily: FONT_FAMILY.bold }]}>
                  {result.wrongCount}
                </Text>
                <Text style={[styles.statLbl, { color: colors.onSurfaceVariant }]}>Wrong</Text>
              </View>
              <View style={styles.statCol}>
                <Text style={[styles.statVal, { color: colors.warning, fontFamily: FONT_FAMILY.bold }]}>
                  {result.unansweredCount}
                </Text>
                <Text style={[styles.statLbl, { color: colors.onSurfaceVariant }]}>Unanswered</Text>
              </View>
              <View style={styles.statCol}>
                <Text style={[styles.statVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                  {result.voidCount}
                </Text>
                <Text style={[styles.statLbl, { color: colors.onSurfaceVariant }]}>Voided</Text>
              </View>
            </View>
          </Card>
        </Animated.View>

        {/* Actions */}
        <View style={styles.actionRow}>
          {result.syncState !== 'synced' && (
            <Button
              label={isSyncing ? 'Syncing...' : 'Sync Now'}
              loading={isSyncing}
              icon={<RefreshCw size={18} color={colors.onPrimary} />}
              onPress={handleSyncNow}
              style={{ flex: 1 }}
            />
          )}
          <Button
            label="View Revisions"
            variant="outlined"
            icon={<History size={18} color={colors.primary} />}
            onPress={() => router.push(`/results/${result.id}/history`)}
            style={{ flex: 1 }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: TYPOGRAPHY.titleMedium.fontSize },
  iconBtn: { padding: 8 },
  content: { paddingHorizontal: 16 },
  statusCard: { padding: 16, marginBottom: 14 },
  statusHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lockTitle: { fontSize: TYPOGRAPHY.bodyLarge.fontSize },
  divider: { height: 1, marginVertical: 12 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 4 },
  infoLabel: { fontSize: 12 },
  infoVal: { fontSize: 13 },
  hashCard: { padding: 14, marginBottom: 14 },
  hashHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  hashTitle: { fontSize: TYPOGRAPHY.labelSmall.fontSize, letterSpacing: 0.5 },
  hashVal: { fontSize: 11, lineHeight: 16 },
  sectionTitle: { fontSize: TYPOGRAPHY.labelSmall.fontSize, letterSpacing: 0.5, marginBottom: 8 },
  statsCard: { padding: 16, marginBottom: 20 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  statCol: { alignItems: 'center', gap: 4 },
  statVal: { fontSize: 20 },
  statLbl: { fontSize: 11 },
  actionRow: { flexDirection: 'row', gap: 12, marginBottom: 32 },
});
