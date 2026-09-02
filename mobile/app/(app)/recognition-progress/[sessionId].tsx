import React, { useEffect } from 'react';
import { View, StyleSheet, Text, SafeAreaView, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Cpu } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { recognitionWorkflow } from '@/workflows/RecognitionWorkflow';
import { Card } from '@/components/core/Containers';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';

export default function RecognitionProgressScreen() {
  const { sessionId, studentId, packageId, imagePath } = useLocalSearchParams<{
    sessionId: string;
    studentId: string;
    packageId: string;
    imagePath: string;
  }>();

  const { colors } = useTheme();

  useEffect(() => {
    (async () => {
      try {
        const result = await recognitionWorkflow.runRecognition({
          scanSessionId: sessionId || 'sess-1',
          studentId: studentId || 'std-1',
          packageId: packageId || 'pkg-1',
          imagePath: imagePath || 'file://omr.jpg',
          questionCount: 50,
        });

        setTimeout(() => {
          router.replace(`/review/${result.id}`);
        }, 1200);
      } catch (err) {
        // Fallback fallback routing
        router.replace('/review/res-1');
      }
    })();
  }, [sessionId, studentId, packageId, imagePath]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <Animated.View entering={FadeInDown.duration(500)} style={styles.centerBox}>
        <Card style={styles.card} outlined>
          <View style={[styles.iconCircle, { backgroundColor: colors.primaryContainer }]}>
            <Cpu size={48} color={colors.primary} />
          </View>

          <Text style={[styles.title, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
            Analyzing OMR Bubble Grid
          </Text>

          <Text style={[styles.sub, { color: colors.onSurfaceVariant }]}>
            Running Adaptive Thresholding, Bounding Box Extraction & Confidence Scoring...
          </Text>

          <View style={styles.loaderBox}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        </Card>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  centerBox: { width: '100%', maxWidth: 360 },
  card: { padding: 32, alignItems: 'center' },
  iconCircle: { width: 88, height: 88, borderRadius: 44, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  title: { fontSize: TYPOGRAPHY.titleLarge.fontSize, marginBottom: 8, textAlign: 'center' },
  sub: { fontSize: TYPOGRAPHY.bodySmall.fontSize, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  loaderBox: { padding: 12 },
});
