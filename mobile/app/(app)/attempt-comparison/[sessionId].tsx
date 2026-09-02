import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Text, ScrollView, TouchableOpacity, SafeAreaView } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { attemptWorkflow } from '@/workflows/AttemptWorkflow';
import { Card } from '@/components/core/Containers';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { ScanAttempt } from '@/types/workspace';

export default function AttemptComparisonScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { colors } = useTheme();
  const [attempts, setAttempts] = useState<ScanAttempt[]>([]);

  useEffect(() => {
    if (!sessionId) return;
    attemptWorkflow.getSessionAttempts(sessionId).then(setAttempts);
  }, [sessionId]);

  const bestAttempt = attemptWorkflow.selectBestAttempt(attempts);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          ATTEMPT COMPARISON
        </Text>
      </View>

      <ScrollView style={styles.content}>
        {attempts.length === 0 ? (
          <Card style={styles.emptyCard} outlined>
            <Text style={[styles.emptyText, { color: colors.onSurfaceVariant }]}>
              No capture attempts recorded for this session.
            </Text>
          </Card>
        ) : (
          attempts.map((att) => {
            const isBest = bestAttempt?.id === att.id;
            return (
              <Card
                key={att.id}
                style={[
                  styles.attemptCard,
                  { borderColor: isBest ? colors.success : colors.outline },
                ]}
                outlined
              >
                <View style={styles.attemptHeader}>
                  <Text style={[styles.attemptNum, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                    Attempt #{att.attemptNumber}
                  </Text>
                  {isBest && (
                    <View style={[styles.bestBadge, { backgroundColor: colors.successContainer }]}>
                      <Text style={[styles.bestText, { color: colors.onSuccessContainer }]}>BEST ATTEMPT</Text>
                    </View>
                  )}
                </View>

                <View style={styles.metricsRow}>
                  <View style={styles.mItem}>
                    <Text style={[styles.mLabel, { color: colors.onSurfaceVariant }]}>Sharpness</Text>
                    <Text style={[styles.mVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                      {(att.blurScore * 100).toFixed(0)}%
                    </Text>
                  </View>
                  <View style={styles.mItem}>
                    <Text style={[styles.mLabel, { color: colors.onSurfaceVariant }]}>Perspective</Text>
                    <Text style={[styles.mVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                      {(att.perspectiveScore * 100).toFixed(0)}%
                    </Text>
                  </View>
                  <View style={styles.mItem}>
                    <Text style={[styles.mLabel, { color: colors.onSurfaceVariant }]}>Brightness</Text>
                    <Text style={[styles.mVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                      {(att.brightness * 100).toFixed(0)}%
                    </Text>
                  </View>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: TYPOGRAPHY.titleMedium.fontSize },
  content: { padding: 16 },
  emptyCard: { padding: 32, alignItems: 'center' },
  emptyText: { fontSize: 14 },
  attemptCard: { padding: 16, marginBottom: 12 },
  attemptHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  attemptNum: { fontSize: 16 },
  bestBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.sm },
  bestText: { fontSize: 10, fontFamily: FONT_FAMILY.bold },
  metricsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  mItem: { alignItems: 'center' },
  mLabel: { fontSize: 11 },
  mVal: { fontSize: 16 },
});
