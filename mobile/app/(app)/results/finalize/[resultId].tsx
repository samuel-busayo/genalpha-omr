import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Text, ScrollView, TouchableOpacity, SafeAreaView, Alert } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { ArrowLeft, CheckCircle2, AlertTriangle, Lock } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { resultFinalizationWorkflow } from '@/workflows/ResultFinalizationWorkflow';
import { visionResultRepository } from '@/database/repositories/VisionResultRepository';
import { scoreRepository } from '@/database/repositories/ScoreRepository';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { packageRepository } from '@/database/repositories/PackageRepository';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { VisionResult, ScoreRecord, StudentRecord, PackageRecord, FinalizationValidationReport } from '@/types/workspace';

export default function FinalizeResultScreen() {
  const { resultId, studentId, packageId } = useLocalSearchParams<{
    resultId: string;
    studentId: string;
    packageId: string;
  }>();

  const { colors } = useTheme();

  const [student, setStudent] = useState<StudentRecord | null>(null);
  const [pkg, setPkg] = useState<PackageRecord | null>(null);
  const [visionResult, setVisionResult] = useState<VisionResult | null>(null);
  const [score, setScore] = useState<ScoreRecord | null>(null);
  const [validation, setValidation] = useState<FinalizationValidationReport | null>(null);
  const [isFinalizing, setIsFinalizing] = useState(false);

  useEffect(() => {
    if (!resultId || !studentId || !packageId) return;
    (async () => {
      const [s, p, v, sc, val] = await Promise.all([
        studentRepository.getById(studentId),
        packageRepository.getById(packageId),
        visionResultRepository.getById(resultId),
        scoreRepository.getByResultId(resultId),
        resultFinalizationWorkflow.validatePrerequisites(studentId, packageId, resultId),
      ]);
      setStudent(s);
      setPkg(p);
      setVisionResult(v);
      setScore(sc);
      setValidation(val);
    })();
  }, [resultId, studentId, packageId]);

  const handleFinalize = async () => {
    if (!validation?.valid) {
      Alert.alert('Cannot Finalize', validation?.errors.join('\n') || 'Prerequisites not met.');
      return;
    }

    Alert.alert(
      'Finalize Examination Result',
      'Once finalized, this result becomes immutable. Future modifications will generate a new revision entry. Proceed?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Finalize & Vault',
          style: 'default',
          onPress: async () => {
            setIsFinalizing(true);
            try {
              const finalized = await resultFinalizationWorkflow.finalizeResult({
                // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
                studentId: studentId!,
                // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
                packageId: packageId!,
                // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
                resultId: resultId!,
                examinerId: 'examiner-001',
                markerName: 'Lead Marker',
                deviceId: 'device-mobile-01',
              });

              router.replace(`/results/${finalized.id}`);
            } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
              Alert.alert('Finalization Failed', err.message || 'Error saving result to vault.');
            } finally {
              setIsFinalizing(false);
            }
          },
        },
      ]
    );
  };

  if (!student || !pkg || !visionResult || !score) return null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          FINALIZATION SUMMARY
        </Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Verification Status Banner */}
        {validation?.valid ? (
          <View style={[styles.banner, { backgroundColor: colors.successContainer }]}>
            <CheckCircle2 size={20} color={colors.success} />
            <Text style={[styles.bannerText, { color: colors.onSuccessContainer, fontFamily: FONT_FAMILY.medium }]}>
              All finalization checks passed. Ready for offline vault storage.
            </Text>
          </View>
        ) : (
          <View style={[styles.banner, { backgroundColor: colors.errorContainer }]}>
            <AlertTriangle size={20} color={colors.error} />
            <Text style={[styles.bannerText, { color: colors.onErrorContainer, fontFamily: FONT_FAMILY.medium }]}>
              {validation?.errors[0] || 'Finalization checks failed.'}
            </Text>
          </View>
        )}

        {/* Student & Exam Info */}
        <Animated.View entering={FadeInDown.duration(400)}>
          <Card style={styles.card} outlined>
            <Text style={[styles.studentName, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {student.name}
            </Text>
            <Text style={[styles.subText, { color: colors.onSurfaceVariant }]}>
              OMR ID: {student.omrId} · Admission: {student.admissionNumber}
            </Text>
            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
            <Text style={[styles.examTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
              {pkg.title}
            </Text>
            <Text style={[styles.subText, { color: colors.onSurfaceVariant }]}>
              {pkg.subject} · {pkg.className}
            </Text>
          </Card>
        </Animated.View>

        {/* Score Summary */}
        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <Card style={styles.card} outlined>
            <View style={styles.scoreRow}>
              <View style={styles.scoreCol}>
                <Text style={[styles.scoreLabel, { color: colors.onSurfaceVariant }]}>Percentage</Text>
                <Text style={[styles.scoreVal, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
                  {score.percentage.toFixed(1)}%
                </Text>
              </View>
              <View style={styles.scoreCol}>
                <Text style={[styles.scoreLabel, { color: colors.onSurfaceVariant }]}>Score</Text>
                <Text style={[styles.scoreVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                  {score.score} / {score.maxScore}
                </Text>
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />

            <View style={styles.statsGrid}>
              <View style={styles.statItem}>
                <Text style={[styles.statNum, { color: colors.success, fontFamily: FONT_FAMILY.bold }]}>
                  {score.correct}
                </Text>
                <Text style={[styles.statLbl, { color: colors.onSurfaceVariant }]}>Correct</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={[styles.statNum, { color: colors.error, fontFamily: FONT_FAMILY.bold }]}>
                  {score.wrong}
                </Text>
                <Text style={[styles.statLbl, { color: colors.onSurfaceVariant }]}>Wrong</Text>
              </View>
              <View style={styles.statItem}>
                <Text style={[styles.statNum, { color: colors.warning, fontFamily: FONT_FAMILY.bold }]}>
                  {score.totalQuestions - score.answered}
                </Text>
                <Text style={[styles.statLbl, { color: colors.onSurfaceVariant }]}>Unanswered</Text>
              </View>
            </View>
          </Card>
        </Animated.View>

        {/* Finalize Action */}
        <Button
          label="Finalize & Save to Result Vault"
          loading={isFinalizing}
          disabled={!validation?.valid}
          icon={<Lock size={18} color={colors.onPrimary} />}
          onPress={handleFinalize}
          style={{ marginTop: 16, marginBottom: 32 }}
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
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: RADIUS.md, marginBottom: 16 },
  bannerText: { flex: 1, fontSize: 13 },
  card: { padding: 16, marginBottom: 16 },
  studentName: { fontSize: TYPOGRAPHY.titleLarge.fontSize, marginBottom: 2 },
  subText: { fontSize: 12 },
  examTitle: { fontSize: TYPOGRAPHY.bodyLarge.fontSize, marginBottom: 2 },
  divider: { height: 1, marginVertical: 12 },
  scoreRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 4 },
  scoreCol: { alignItems: 'center', gap: 4 },
  scoreLabel: { fontSize: 11 },
  scoreVal: { fontSize: 24 },
  statsGrid: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 4 },
  statItem: { alignItems: 'center', gap: 2 },
  statNum: { fontSize: 18 },
  statLbl: { fontSize: 11 },
});
