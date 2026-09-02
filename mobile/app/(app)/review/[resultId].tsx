import React, { useEffect, useState } from 'react';
import {
  View, StyleSheet, Text, ScrollView, TouchableOpacity, SafeAreaView, Modal,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import {
  ArrowLeft, Check, Edit2, XCircle, CheckCircle2,
} from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { visionResultRepository } from '@/database/repositories/VisionResultRepository';
import { reviewWorkflow } from '@/workflows/ReviewWorkflow';
import { confidenceEngine } from '@/services/ConfidenceEngine';
import { useVisionStore } from '@/store/visionStore';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { VisionResult, AnswerRecord } from '@/types/workspace';

const OPTIONS = ['A', 'B', 'C', 'D'];

export default function InteractiveReviewScreen() {
  const { resultId } = useLocalSearchParams<{ resultId: string }>();
  const { colors } = useTheme();

  const [result, setResult] = useState<VisionResult | null>(null);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [selectedQuestion, setSelectedQuestion] = useState(1);
  const [showOverrideModal, setShowOverrideModal] = useState(false);

  useEffect(() => {
    if (!resultId) return;
    (async () => {
      const res = await visionResultRepository.getById(resultId);
      if (res) {
        setResult(res);
        setAnswers(res.answers || []);
        useVisionStore.getState().setResult(res);
      }
    })();
  }, [resultId]);

  const activeAnswer = answers.find((a) => a.questionNumber === selectedQuestion);

  const handleAccept = async (ans: AnswerRecord) => {
    const updated = await reviewWorkflow.acceptAnswer(ans);
    setAnswers((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  };

  const handleCorrect = async (ans: AnswerRecord, choice: string) => {
    const updated = await reviewWorkflow.correctAnswer(ans, choice, 'examiner-001', 'Manual examiner override');
    setAnswers((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    setShowOverrideModal(false);
  };

  const handleVoid = async (ans: AnswerRecord) => {
    const updated = await reviewWorkflow.voidAnswer(ans);
    setAnswers((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  };

  const handleFinishReview = async () => {
    if (!result) return;
    await reviewWorkflow.completeReview(result, 'examiner-001');
    router.replace(`/score-summary/${result.id}`);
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
          OMR ANSWER REVIEW
        </Text>
        <StatusChip label={`${(result.overallConfidence * 100).toFixed(0)}% CONFIDENCE`} status="info" />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Answer Heatmap Grid (Question Navigator) */}
        <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
          BUBBLE MATRIX (1-{answers.length})
        </Text>
        <View style={styles.matrixContainer}>
          {answers.map((ans) => {
            const assessment = confidenceEngine.assess(ans);
            const isSelected = ans.questionNumber === selectedQuestion;
            let bgColor = colors.successContainer;
            if (assessment.heatmapColor === 'amber') bgColor = colors.warningContainer;
            if (assessment.heatmapColor === 'red') bgColor = colors.errorContainer;

            return (
              <TouchableOpacity
                key={ans.id}
                onPress={() => setSelectedQuestion(ans.questionNumber)}
                style={[
                  styles.matrixCell,
                  {
                    backgroundColor: bgColor,
                    borderColor: isSelected ? colors.primary : 'transparent',
                    borderWidth: isSelected ? 2.5 : 0,
                  },
                ]}
              >
                <Text style={[styles.matrixCellNum, { color: colors.onSurface }]}>{ans.questionNumber}</Text>
                <Text style={[styles.matrixCellAns, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                  {ans.correctedAnswer || ans.detectedAnswer || '—'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Selected Question Detail Card */}
        {activeAnswer && (
          <Animated.View entering={FadeInDown.duration(350)} style={{ marginTop: 16 }}>
            <Card style={styles.detailCard} outlined>
              <View style={styles.detailHeader}>
                <Text style={[styles.questionNumText, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                  Question {activeAnswer.questionNumber}
                </Text>
                <StatusChip
                  label={activeAnswer.reviewState.toUpperCase()}
                  status={activeAnswer.reviewState === 'accepted' ? 'success' : activeAnswer.reviewState === 'corrected' ? 'info' : 'warning'}
                />
              </View>

              <View style={styles.detectionRow}>
                <View style={styles.detBox}>
                  <Text style={[styles.detLabel, { color: colors.onSurfaceVariant }]}>Detected Mark</Text>
                  <Text style={[styles.detVal, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
                    {activeAnswer.detectedAnswer || 'EMPTY'}
                  </Text>
                </View>

                {activeAnswer.correctedAnswer && (
                  <View style={styles.detBox}>
                    <Text style={[styles.detLabel, { color: colors.onSurfaceVariant }]}>Corrected Mark</Text>
                    <Text style={[styles.detVal, { color: colors.success, fontFamily: FONT_FAMILY.bold }]}>
                      {activeAnswer.correctedAnswer}
                    </Text>
                  </View>
                )}

                <View style={styles.detBox}>
                  <Text style={[styles.detLabel, { color: colors.onSurfaceVariant }]}>Confidence</Text>
                  <Text style={[styles.detVal, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                    {(activeAnswer.confidence * 100).toFixed(0)}%
                  </Text>
                </View>
              </View>

              {/* Action buttons for question */}
              <View style={styles.questionActions}>
                <Button
                  label="Accept"
                  variant="outlined"
                  icon={<Check size={16} color={colors.primary} />}
                  onPress={() => handleAccept(activeAnswer)}
                  style={{ flex: 1 }}
                />
                <Button
                  label="Override"
                  icon={<Edit2 size={16} color={colors.onPrimary} />}
                  onPress={() => setShowOverrideModal(true)}
                  style={{ flex: 1 }}
                />
                <Button
                  label="Void"
                  variant="ghost"
                  icon={<XCircle size={16} color={colors.error} />}
                  onPress={() => handleVoid(activeAnswer)}
                />
              </View>
            </Card>
          </Animated.View>
        )}

        {/* Complete Review CTA */}
        <Button
          label="Complete Review & Generate Score"
          icon={<CheckCircle2 size={18} color={colors.onPrimary} />}
          onPress={handleFinishReview}
          style={{ marginTop: 24, marginBottom: 32 }}
        />
      </ScrollView>

      {/* Override Option Modal */}
      <Modal visible={showOverrideModal} transparent animationType="slide" onRequestClose={() => setShowOverrideModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surfaceContainer }]}>
            <Text style={[styles.modalTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Override Question {selectedQuestion} Answer
            </Text>
            <View style={styles.optionRow}>
              {OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt}
                  onPress={() => activeAnswer && handleCorrect(activeAnswer, opt)}
                  style={[styles.optBtn, { backgroundColor: colors.primaryContainer }]}
                >
                  <Text style={[styles.optText, { color: colors.onPrimaryContainer, fontFamily: FONT_FAMILY.bold }]}>
                    {opt}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Button label="Cancel" variant="outlined" onPress={() => setShowOverrideModal(false)} style={{ marginTop: 16 }} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: TYPOGRAPHY.titleMedium.fontSize },
  content: { paddingHorizontal: 16 },
  sectionTitle: { fontSize: TYPOGRAPHY.labelSmall.fontSize, letterSpacing: 0.5, marginBottom: 12 },
  matrixContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  matrixCell: { width: 44, height: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  matrixCellNum: { fontSize: 10 },
  matrixCellAns: { fontSize: 14 },
  detailCard: { padding: 16 },
  detailHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  questionNumText: { fontSize: TYPOGRAPHY.titleMedium.fontSize },
  detectionRow: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 16 },
  detBox: { alignItems: 'center', gap: 4 },
  detLabel: { fontSize: 11 },
  detVal: { fontSize: 18 },
  questionActions: { flexDirection: 'row', gap: 8 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalCard: { borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: 24 },
  modalTitle: { fontSize: TYPOGRAPHY.titleMedium.fontSize, marginBottom: 20 },
  optionRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  optBtn: { flex: 1, height: 56, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  optText: { fontSize: 22 },
});
