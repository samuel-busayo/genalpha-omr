import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Text, Switch, TouchableOpacity, SafeAreaView, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { scannerSettingsRepository } from '@/database/repositories/ScannerSettingsRepository';
import { toggleAutoCaptureCommand } from '@/commands/ToggleAutoCaptureCommand';
import { toggleGridCommand } from '@/commands/ToggleGridCommand';
import { Card } from '@/components/core/Containers';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { ScannerSettings } from '@/types/workspace';

export default function ScannerSettingsScreen() {
  const { colors } = useTheme();
  const [settings, setSettings] = useState<ScannerSettings | null>(null);

  useEffect(() => {
    scannerSettingsRepository.getSettings().then(setSettings);
  }, []);

  const handleToggleAutoCapture = async () => {
    const val = await toggleAutoCaptureCommand.execute();
    setSettings((prev) => (prev ? { ...prev, autoCaptureEnabled: val } : null));
  };

  const handleToggleGrid = async () => {
    const val = await toggleGridCommand.execute();
    setSettings((prev) => (prev ? { ...prev, gridEnabled: val } : null));
  };

  if (!settings) return null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          SCANNER PREFERENCES
        </Text>
      </View>

      <ScrollView style={styles.content}>
        <Card style={styles.card} outlined>
          <View style={styles.settingRow}>
            <View style={styles.settingTextGroup}>
              <Text style={[styles.settingTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                Auto-Capture Shutter
              </Text>
              <Text style={[styles.settingSub, { color: colors.onSurfaceVariant }]}>
                Automatically trigger capture when OMR sheet is aligned & sharp.
              </Text>
            </View>
            <Switch value={settings.autoCaptureEnabled} onValueChange={handleToggleAutoCapture} />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />

          <View style={styles.settingRow}>
            <View style={styles.settingTextGroup}>
              <Text style={[styles.settingTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                Alignment Grid
              </Text>
              <Text style={[styles.settingSub, { color: colors.onSurfaceVariant }]}>
                Overlay framing grid over camera preview.
              </Text>
            </View>
            <Switch value={settings.gridEnabled} onValueChange={handleToggleGrid} />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />

          <View style={styles.settingRow}>
            <View style={styles.settingTextGroup}>
              <Text style={[styles.settingTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                Auto-Enhancement Pipeline
              </Text>
              <Text style={[styles.settingSub, { color: colors.onSurfaceVariant }]}>
                Run crop, deskew, and adaptive contrast prep on capture.
              </Text>
            </View>
            <Switch value={settings.autoEnhanceEnabled} onValueChange={() => {}} />
          </View>
        </Card>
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
  card: { padding: 16 },
  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  settingTextGroup: { flex: 1, paddingRight: 16 },
  settingTitle: { fontSize: TYPOGRAPHY.bodyLarge.fontSize, marginBottom: 2 },
  settingSub: { fontSize: 12, lineHeight: 18 },
  divider: { height: 1, width: '100%' },
});
