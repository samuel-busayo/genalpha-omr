import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Text, ScrollView, TouchableOpacity, SafeAreaView } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { ArrowLeft, History } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { resultVaultRepository } from '@/database/repositories/ResultVaultRepository';
import { Card } from '@/components/core/Containers';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { ResultRevision, FinalizedResult } from '@/types/workspace';

export default function RevisionHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();

  const [result, setResult] = useState<FinalizedResult | null>(null);
  const [revisions, setRevisions] = useState<ResultRevision[]>([]);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const [r, revs] = await Promise.all([
        resultVaultRepository.getFinalizedResultById(id),
        resultVaultRepository.getRevisionsForResult(id),
      ]);
      setResult(r);
      setRevisions(revs);
    })();
  }, [id]);

  if (!result) return null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          REVISION HISTORY CHAIN
        </Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Current Active Revision */}
        <Card style={styles.currentCard} outlined>
          <View style={styles.revHeader}>
            <View style={[styles.revBadge, { backgroundColor: colors.primaryContainer }]}>
              <Text style={[styles.revBadgeText, { color: colors.onPrimaryContainer, fontFamily: FONT_FAMILY.bold }]}>
                Rev {result.revision} (Active)
              </Text>
            </View>
            <Text style={[styles.dateText, { color: colors.onSurfaceVariant }]}>
              {new Date(result.finalizedAt).toLocaleDateString()}
            </Text>
          </View>
          <Text style={[styles.hashLabel, { color: colors.onSurfaceVariant }]}>Current Integrity Hash:</Text>
          <Text style={[styles.hashText, { color: colors.onSurface }]}>{result.integrityHash}</Text>
        </Card>

        <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
          AUDIT TRAIL ({revisions.length} REVISIONS)
        </Text>

        {revisions.length === 0 ? (
          <Card style={styles.emptyCard} outlined>
            <History size={36} color={colors.onSurfaceVariant} />
            <Text style={[styles.emptyTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Initial Revision (Rev 1)
            </Text>
            <Text style={[styles.emptySub, { color: colors.onSurfaceVariant }]}>
              No post-finalization revisions recorded. This result is in its original finalized form.
            </Text>
          </Card>
        ) : (
          revisions.map((rev) => (
            <Animated.View key={rev.id} entering={FadeInDown.duration(400)}>
              <Card style={styles.revCard} outlined>
                <View style={styles.revRow}>
                  <Text style={[styles.revNum, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
                    Revision #{rev.revision}
                  </Text>
                  <Text style={[styles.revTime, { color: colors.onSurfaceVariant }]}>
                    {new Date(rev.createdAt).toLocaleTimeString()}
                  </Text>
                </View>
                <Text style={[styles.revReason, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                  Reason: {rev.reason}
                </Text>
                <Text style={[styles.revUser, { color: colors.onSurfaceVariant }]}>
                  By: {rev.changedBy}
                </Text>
                <Text style={[styles.revHash, { color: colors.onSurfaceVariant }]}>
                  Hash: {rev.newHash}
                </Text>
              </Card>
            </Animated.View>
          ))
        )}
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
  currentCard: { padding: 16, marginBottom: 20 },
  revHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  revBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
  revBadgeText: { fontSize: 12 },
  dateText: { fontSize: 12 },
  hashLabel: { fontSize: 11, marginTop: 4 },
  hashText: { fontSize: 11, fontFamily: FONT_FAMILY.medium, marginTop: 2 },
  sectionTitle: { fontSize: TYPOGRAPHY.labelSmall.fontSize, letterSpacing: 0.5, marginBottom: 12 },
  emptyCard: { padding: 32, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: TYPOGRAPHY.titleSmall.fontSize },
  emptySub: { fontSize: TYPOGRAPHY.bodySmall.fontSize, textAlign: 'center' },
  revCard: { padding: 14, marginBottom: 10 },
  revRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  revNum: { fontSize: 14 },
  revTime: { fontSize: 11 },
  revReason: { fontSize: 13, marginBottom: 2 },
  revUser: { fontSize: 12 },
  revHash: { fontSize: 10, marginTop: 4 },
});
