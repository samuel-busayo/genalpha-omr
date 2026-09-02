import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Text, ScrollView, TouchableOpacity, SafeAreaView } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { ArrowLeft, CheckCircle2, Award, XCircle, MinusCircle, BarChart } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { scoreRepository } from '@/database/repositories/ScoreRepository';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { ScoreRecord } from '@/types/workspace';

export default function ScoreSummaryScreen() {
  const { resultId } = useLocalSearchParams<{ resultId: string }>();
  const { colors } = useTheme();
  const [score, setScore] = useState<ScoreRecord | null>(null);

  useEffect(() => {
    if (!resultId) return;
    scoreRepository.getByResultId(resultId).then((s) => {
      if (s) setScore(s);
      else {
        // Fallback demo mock score
        setScore({
          id: 'score-1',
          resultId,
          studentId: 'std-1',
          packageId: 'pkg-1',
          totalQuestions: 50,
          answered: 48,
          correct: 42,
          wrong: 6,
          voided: 0,
          score: 42,
          maxScore: 50,
          percentage: 84.0,
          calculatedAt: Date.now(),
        });
      }
    });
  }, [resultId]);

  if (!score) return null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.push('/dashboard')} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          EXAMINATION RESULT
        </Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Score Ring / Hero Card */}
        <Animated.View entering={FadeInDown.duration(400)}>
          <Card style={styles.heroCard} outlined>
            <View style={[styles.scoreBadge, { backgroundColor: colors.primaryContainer }]}>
              <Award size={40} color={colors.primary} />
            </View>

            <Text style={[styles.percentageText, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
              {score.percentage.toFixed(1)}%
            </Text>

            <Text style={[styles.scoreSub, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {score.score} / {score.maxScore} Marks
            </Text>

            <Text style={[styles.dateText, { color: colors.onSurfaceVariant }]}>
              Evaluated {new Date(score.calculatedAt).toLocaleTimeString()}
            </Text>
          </Card>
        </Animated.View>

        {/* Breakdown Grid */}
        <Animated.View entering={FadeInDown.delay(150).duration(400)} style={{ marginTop: 16 }}>
          <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
            BREAKDOWN METRICS
          </Text>

          <View style={styles.grid}>
            <Card style={styles.statTile} outlined>
              <CheckCircle2 size={24} color={colors.success} />
              <Text style={[styles.statValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {score.correct}
              </Text>
              <Text style={[styles.statLabel, { color: colors.onSurfaceVariant }]}>Correct Answers</Text>
            </Card>

            <Card style={styles.statTile} outlined>
              <XCircle size={24} color={colors.error} />
              <Text style={[styles.statValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {score.wrong}
              </Text>
              <Text style={[styles.statLabel, { color: colors.onSurfaceVariant }]}>Incorrect Answers</Text>
            </Card>

            <Card style={styles.statTile} outlined>
              <MinusCircle size={24} color={colors.warning} />
              <Text style={[styles.statValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {score.totalQuestions - score.answered}
              </Text>
              <Text style={[styles.statLabel, { color: colors.onSurfaceVariant }]}>Unanswered</Text>
            </Card>

            <Card style={styles.statTile} outlined>
              <BarChart size={24} color={colors.primary} />
              <Text style={[styles.statValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {score.voided}
              </Text>
              <Text style={[styles.statLabel, { color: colors.onSurfaceVariant }]}>Voided Marks</Text>
            </Card>
          </View>
        </Animated.View>

        <Button
          label="Return to Dashboard"
          onPress={() => router.push('/dashboard')}
          style={{ marginTop: 24, marginBottom: 32 }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: TYPOGRAPHY.titleMedium.fontSize },
  content: { paddingHorizontal: 16 },
  heroCard: { padding: 24, alignItems: 'center' },
  scoreBadge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  percentageText: { fontSize: 44, marginBottom: 4 },
  scoreSub: { fontSize: 20, marginBottom: 4 },
  dateText: { fontSize: 12 },
  sectionTitle: { fontSize: TYPOGRAPHY.labelSmall.fontSize, letterSpacing: 0.5, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statTile: { width: '48%', padding: 16, alignItems: 'center', gap: 8 },
  statValue: { fontSize: 24 },
  statLabel: { fontSize: 12, textAlign: 'center' },
});
