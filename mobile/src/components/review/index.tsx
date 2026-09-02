// ============================================================
// Review Components — Answer sheet grids, question bubble bubbles, corrections
// Optimized for quick list rendering and metadata layouts
// ============================================================

import React from 'react';
import { View, StyleSheet, Text, TouchableOpacity, ScrollView } from 'react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { Card } from '../core/Containers';
import { Button } from '../core/Button';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';

export interface QuestionRecord {
  number: number;
  selectedOption: string | null; // e.g. 'A', 'B', 'C', 'D' or null
  correctOption: string;
  confidence: number; // 0.0 to 1.0
  isCorrect: boolean;
}

// ─── QUESTION BUBBLE / GRID ──────────────────────────────────────────────────
export function QuestionBubble({
  option,
  isSelected,
  isCorrect,
  onPress,
}: {
  option: string;
  isSelected: boolean;
  isCorrect?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();

  const getColors = () => {
    if (isSelected) {
      if (isCorrect === true) return { bg: colors.success, border: colors.success, text: '#fff' };
      if (isCorrect === false) return { bg: colors.error, border: colors.error, text: '#fff' };
      return { bg: colors.primary, border: colors.primary, text: '#fff' };
    }
    return { bg: 'transparent', border: colors.outline, text: colors.onSurface };
  };

  const bubbleColors = getColors();

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[
        styles.bubble,
        {
          backgroundColor: bubbleColors.bg,
          borderColor: bubbleColors.border,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Option ${option}`}
    >
      <Text style={[styles.bubbleText, { color: bubbleColors.text, fontFamily: FONT_FAMILY.bold }]}>
        {option}
      </Text>
    </TouchableOpacity>
  );
}

// ─── QUESTION ROW ────────────────────────────────────────────────────────────
export function QuestionRow({ question, onSelectOption }: { question: QuestionRecord; onSelectOption: (opt: string) => void }) {
  const { colors } = useTheme();
  const options = ['A', 'B', 'C', 'D'];

  return (
    <View style={[styles.row, { borderBottomColor: colors.outlineVariant, borderBottomWidth: 0.5 }]}>
      <Text style={[styles.qNum, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
        Q{question.number}
      </Text>
      <View style={styles.bubbles}>
        {options.map((opt) => (
          <QuestionBubble
            key={opt}
            option={opt}
            isSelected={question.selectedOption === opt}
            isCorrect={question.selectedOption === opt ? question.isCorrect : undefined}
            onPress={() => onSelectOption(opt)}
          />
        ))}
      </View>
      <ConfidenceIndicator confidence={question.confidence} />
    </View>
  );
}

// ─── CONFIDENCE INDICATOR / LEGEND ────────────────────────────────────────────
export function ConfidenceIndicator({ confidence }: { confidence: number }) {
  const { colors } = useTheme();

  const getBarColor = () => {
    if (confidence >= 0.85) return colors.success;
    if (confidence >= 0.6) return colors.warning;
    return colors.error;
  };

  return (
    <View style={styles.confContainer}>
      <View style={[styles.confBar, { backgroundColor: colors.surfaceVariant }]}>
        <View style={[styles.confFill, { backgroundColor: getBarColor(), width: `${confidence * 100}%` }]} />
      </View>
      <Text style={[styles.confText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
        {Math.round(confidence * 100)}%
      </Text>
    </View>
  );
}

export function ConfidenceLegend() {
  const { colors } = useTheme();
  return (
    <View style={styles.legend}>
      <View style={styles.legendItem}>
        <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
        <Text style={[styles.legendText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
          High (≥85%)
        </Text>
      </View>
      <View style={styles.legendItem}>
        <View style={[styles.legendDot, { backgroundColor: colors.warning }]} />
        <Text style={[styles.legendText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
          Medium (60-84%)
        </Text>
      </View>
      <View style={styles.legendItem}>
        <View style={[styles.legendDot, { backgroundColor: colors.error }]} />
        <Text style={[styles.legendText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
          Low (&lt;60%)
        </Text>
      </View>
    </View>
  );
}

// ─── SCORE CARD / BREAKDOWNS ──────────────────────────────────────────────────
export function ScoreCard({ score, total, title = 'EXAM SCORE' }: { score: number; total: number; title?: string }) {
  const { colors } = useTheme();
  const percent = total > 0 ? (score / total) * 100 : 0;

  return (
    <Card style={[styles.scoreCard, { backgroundColor: colors.primaryContainer }]} outlined>
      <Text style={[styles.scoreTitle, { color: colors.onPrimaryContainer, fontFamily: FONT_FAMILY.medium }]}>
        {title.toUpperCase()}
      </Text>
      <Text style={[styles.scoreVal, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
        {score} / {total}
      </Text>
      <Text style={[styles.scorePct, { color: colors.onPrimaryContainer, fontFamily: FONT_FAMILY.regular }]}>
        Accuracy Rate: {Math.round(percent)}%
      </Text>
    </Card>
  );
}

// ─── QUESTION GRID ───────────────────────────────────────────────────────────
export function QuestionGrid({ questions, onSelectOption }: { questions: QuestionRecord[]; onSelectOption: (qNum: number, opt: string) => void }) {
  return (
    <ScrollView style={styles.gridContainer} showsVerticalScrollIndicator={false}>
      {questions.map((q) => (
        <QuestionRow
          key={q.number}
          question={q}
          onSelectOption={(opt) => onSelectOption(q.number, opt)}
        />
      ))}
    </ScrollView>
  );
}

// ─── REVIEW ACTION BAR ───────────────────────────────────────────────────────
export function ReviewActionBar({ onCancel, onSave, loading }: { onCancel: () => void; onSave: () => void; loading?: boolean }) {
  return (
    <View style={styles.actionBar}>
      <Button label="Cancel" variant="outlined" onPress={onCancel} style={styles.actionBtn} />
      <Button label="Confirm Marks" onPress={onSave} loading={loading} style={styles.actionBtn} />
    </View>
  );
}

// ─── STYLES ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  bubble: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bubbleText: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  qNum: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    width: 40,
  },
  bubbles: {
    flexDirection: 'row',
    gap: 10,
  },
  confContainer: {
    alignItems: 'flex-end',
    width: 60,
  },
  confBar: {
    height: 4,
    width: '100%',
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 2,
  },
  confFill: {
    height: '100%',
  },
  confText: {
    fontSize: 9,
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  scoreCard: {
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  scoreTitle: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
  },
  scoreVal: {
    fontSize: 32,
    lineHeight: 40,
    marginVertical: 4,
  },
  scorePct: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  gridContainer: {
    flex: 1,
  },
  actionBar: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 12,
  },
  actionBtn: {
    flex: 1,
  },
});
export { ScoreCard as ScoreBreakdown }; // aliases
export { ScoreCard as ResultSummary };
export { ConfidenceLegend as ConfidenceLegendPanel };
export { QuestionGrid as BubbleSelector };
export { ReviewActionBar as BubbleCorrectionPanel };
export { ReviewActionBar as ReviewToolbar };
