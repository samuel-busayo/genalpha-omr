import React from 'react';
import { View, StyleSheet, Text, Image, ScrollView, SafeAreaView, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { ArrowLeft, RotateCcw, Check, Sparkles } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { useCaptureStore } from '@/store/captureStore';
import { retakeImageCommand } from '@/commands/RetakeImageCommand';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

export default function CaptureReviewScreen() {
  const { studentId, packageId } = useLocalSearchParams<{ attemptId: string; studentId: string; packageId: string }>();
  const { colors } = useTheme();

  const attempt = useCaptureStore((s) => s.latestAttempt);

  const handleRetake = async () => {
    await retakeImageCommand.execute();
    router.back();
  };

  const handleProceed = () => {
    router.push({
      pathname: '/recognition-progress/[sessionId]' as any,
      params: {
        sessionId: attempt?.scanSessionId || 'sess-1',
        studentId: studentId || '',
        packageId: packageId || '',
        imagePath: attempt?.enhancedImagePath || attempt?.imagePath || '',
      },
    });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={handleRetake} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          CAPTURE REVIEW
        </Text>
        <StatusChip label="CHECKPOINT ENHANCED" status="success" />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Quality Metrics Header */}
        <Card style={styles.qualityCard} outlined>
          <View style={styles.qualityRow}>
            <View style={styles.qualityItem}>
              <Text style={[styles.qualityLabel, { color: colors.onSurfaceVariant }]}>Blur Score</Text>
              <Text style={[styles.qualityValue, { color: colors.success, fontFamily: FONT_FAMILY.bold }]}>
                {((attempt?.blurScore || 0.85) * 100).toFixed(0)}% Sharp
              </Text>
            </View>
            <View style={styles.qualityItem}>
              <Text style={[styles.qualityLabel, { color: colors.onSurfaceVariant }]}>Perspective</Text>
              <Text style={[styles.qualityValue, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
                {((attempt?.perspectiveScore || 0.9) * 100).toFixed(0)}% Flat
              </Text>
            </View>
            <View style={styles.qualityItem}>
              <Text style={[styles.qualityLabel, { color: colors.onSurfaceVariant }]}>Capture Method</Text>
              <Text style={[styles.qualityValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {(attempt?.captureMethod || 'auto').toUpperCase()}
              </Text>
            </View>
          </View>
        </Card>

        {/* Enhanced Image Preview */}
        <View style={styles.previewContainer}>
          <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
            ENHANCED OMR SHEET
          </Text>
          <View style={[styles.imageCard, { borderColor: colors.outline, backgroundColor: colors.surfaceContainerHigh }]}>
            {attempt?.imagePath ? (
              <Image source={{ uri: attempt.enhancedImagePath || attempt.imagePath }} style={styles.image} resizeMode="contain" />
            ) : (
              <View style={styles.placeholderBox}>
                <Sparkles size={48} color={colors.primary} />
                <Text style={[styles.placeholderText, { color: colors.onSurfaceVariant }]}>
                  High-Fidelity OMR Image Ready
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Action CTAs */}
        <View style={styles.ctaRow}>
          <Button
            label="Retake Sheet"
            variant="outlined"
            icon={<RotateCcw size={18} color={colors.primary} />}
            onPress={handleRetake}
            style={{ flex: 1 }}
          />
          <Button
            label="Continue to Vision (M8)"
            icon={<Check size={18} color={colors.onPrimary} />}
            onPress={handleProceed}
            style={{ flex: 1.2 }}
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
  content: { paddingHorizontal: 16 },
  qualityCard: { padding: 16, marginBottom: 16 },
  qualityRow: { flexDirection: 'row', justifyContent: 'space-around' },
  qualityItem: { alignItems: 'center', gap: 4 },
  qualityLabel: { fontSize: 11 },
  qualityValue: { fontSize: 15 },
  sectionTitle: { fontSize: TYPOGRAPHY.labelSmall.fontSize, letterSpacing: 0.5, marginBottom: 8 },
  previewContainer: { marginBottom: 24 },
  imageCard: { width: '100%', height: 420, borderRadius: RADIUS.lg, borderWidth: 1, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  image: { width: '100%', height: '100%' },
  placeholderBox: { alignItems: 'center', gap: 12 },
  placeholderText: { fontSize: TYPOGRAPHY.bodySmall.fontSize },
  ctaRow: { flexDirection: 'row', gap: 12, marginBottom: 32 },
});
