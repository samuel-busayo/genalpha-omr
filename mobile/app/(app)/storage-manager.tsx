// ============================================================
// StorageManagerScreen — Advanced Storage Manager & Cleanup
// ============================================================

import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Text, TouchableOpacity, SafeAreaView } from 'react-native';
import { ArrowLeft, HardDrive, Trash2, CheckCircle2 } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { storageWorkflow } from '@/workflows/StorageWorkflow';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { StorageBreakdown } from '@/services/StorageService';
import { navigateCommand } from '@/commands/NavigateCommand';

export default function StorageManagerScreen() {
  const { colors } = useTheme();
  const [info, setInfo] = useState<StorageBreakdown | null>(null);
  const [freedMsg, setFreedMsg] = useState('');

  useEffect(() => {
    storageWorkflow.getStorageDetails().then(setInfo);
  }, []);

  const handleCleanCache = async () => {
    const bytes = await storageWorkflow.cleanCache();
    setFreedMsg(`Successfully cleared ${(bytes / (1024 * 1024)).toFixed(1)} MB of temporary ZIP cache.`);
    storageWorkflow.getStorageDetails().then(setInfo);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topHeader}>
        <TouchableOpacity onPress={() => navigateCommand.execute('/dashboard')} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.topHeaderTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          OFFLINE STORAGE MANAGER
        </Text>
      </View>

      <ScrollView style={styles.content}>
        <Card style={styles.card} outlined>
          <View style={styles.headerRow}>
            <HardDrive size={24} color={colors.primary} />
            <Text style={[styles.title, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Local Disk Storage Usage
            </Text>
          </View>

          <Text style={[styles.subValue, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
            {info ? `${(info.totalUsedBytes / (1024 * 1024)).toFixed(1)} MB Used` : 'Calculating...'}
          </Text>

          <View style={styles.breakdownList}>
            <View style={styles.breakdownItem}>
              <Text style={[styles.itemLabel, { color: colors.onSurface }]}>Examination Packages</Text>
              <Text style={[styles.itemValue, { color: colors.onSurfaceVariant }]}>
                {info ? `${(info.packagesBytes / (1024 * 1024)).toFixed(1)} MB` : '-'}
              </Text>
            </View>
            <View style={styles.breakdownItem}>
              <Text style={[styles.itemLabel, { color: colors.onSurface }]}>Scanned OMR Images</Text>
              <Text style={[styles.itemValue, { color: colors.onSurfaceVariant }]}>
                {info ? `${(info.imagesBytes / (1024 * 1024)).toFixed(1)} MB` : '-'}
              </Text>
            </View>
            <View style={styles.breakdownItem}>
              <Text style={[styles.itemLabel, { color: colors.onSurface }]}>Calculated Exam Results</Text>
              <Text style={[styles.itemValue, { color: colors.onSurfaceVariant }]}>
                {info ? `${(info.resultsBytes / (1024 * 1024)).toFixed(1)} MB` : '-'}
              </Text>
            </View>
            <View style={styles.breakdownItem}>
              <Text style={[styles.itemLabel, { color: colors.onSurface }]}>Logs & SQLite Cache</Text>
              <Text style={[styles.itemValue, { color: colors.onSurfaceVariant }]}>
                {info ? `${(info.logsBytes / (1024 * 1024)).toFixed(1)} MB` : '-'}
              </Text>
            </View>
          </View>
        </Card>

        {freedMsg ? (
          <Card style={styles.msgCard} outlined>
            <CheckCircle2 size={18} color={colors.success} />
            <Text style={[styles.msgText, { color: colors.onSurface }]}>{freedMsg}</Text>
          </Card>
        ) : null}

        <Button
          label="Clear Temporary Cache & Logs"
          variant="outlined"
          icon={<Trash2 size={18} color={colors.primary} />}
          onPress={handleCleanCache}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  topHeaderTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  content: {
    padding: 16,
  },
  card: {
    padding: 16,
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  subValue: {
    fontSize: 22,
    marginVertical: 12,
  },
  breakdownList: {
    gap: 8,
  },
  breakdownItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: '#eee',
  },
  itemLabel: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  itemValue: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  msgCard: {
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  msgText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    flex: 1,
  },
});
