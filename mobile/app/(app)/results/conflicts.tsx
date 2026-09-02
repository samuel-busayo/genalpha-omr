import React, { useEffect } from 'react';
import { View, StyleSheet, Text, ScrollView, TouchableOpacity, SafeAreaView, Alert } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, AlertTriangle, ShieldAlert } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { conflictResolutionWorkflow } from '@/workflows/ConflictResolutionWorkflow';
import { useConflictStore } from '@/store/conflictStore';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { ResultConflictRecord } from '@/types/workspace';

export default function ConflictResolutionScreen() {
  const { colors } = useTheme();

  const conflicts = useConflictStore((s) => s.conflicts);

  useEffect(() => {
    conflictResolutionWorkflow.loadConflicts();
  }, []);

  const handleResolve = async (conflict: ResultConflictRecord, resolution: 'resolved_keep_local' | 'resolved_accept_server') => {
    Alert.alert(
      'Resolve Conflict',
      `Are you sure you want to resolve this conflict by choosing: ${resolution.replace('resolved_', '').toUpperCase()}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Resolution',
          onPress: async () => {
            await conflictResolutionWorkflow.resolveConflict(conflict.id, resolution);
            Alert.alert('Conflict Resolved', 'Conflict state updated successfully.');
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          SYNC CONFLICT RESOLUTION
        </Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {conflicts.length === 0 ? (
          <Card style={styles.emptyCard} outlined>
            <ShieldAlert size={48} color={colors.success} />
            <Text style={[styles.emptyTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              No Active Conflicts
            </Text>
            <Text style={[styles.emptySub, { color: colors.onSurfaceVariant }]}>
              All local finalized results match server checksums and revisions.
            </Text>
          </Card>
        ) : (
          conflicts.map((conflict) => (
            <Animated.View key={conflict.id} entering={FadeInDown.duration(400)}>
              <Card style={styles.conflictCard} outlined>
                <View style={styles.conflictHeader}>
                  <AlertTriangle size={20} color={colors.error} />
                  <Text style={[styles.conflictType, { color: colors.error, fontFamily: FONT_FAMILY.bold }]}>
                    {conflict.conflictType.replace('_', ' ').toUpperCase()}
                  </Text>
                  <StatusChip
                    label={conflict.resolutionState.toUpperCase()}
                    status={conflict.resolutionState === 'unresolved' ? 'error' : 'success'}
                  />
                </View>

                {/* Local vs Server Comparison */}
                <View style={styles.compareGrid}>
                  <View style={[styles.compareCol, { backgroundColor: colors.surfaceContainer }]}>
                    <Text style={[styles.colHeader, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
                      LOCAL REVISION
                    </Text>
                    <Text style={[styles.colValue, { color: colors.onSurface }]}>Rev #{conflict.localRevision}</Text>
                    <Text style={[styles.colHash, { color: colors.onSurfaceVariant }]}>
                      Hash: {conflict.localHash.substring(0, 10)}...
                    </Text>
                  </View>

                  <View style={[styles.compareCol, { backgroundColor: colors.surfaceContainer }]}>
                    <Text style={[styles.colHeader, { color: colors.warning, fontFamily: FONT_FAMILY.bold }]}>
                      SERVER REVISION
                    </Text>
                    <Text style={[styles.colValue, { color: colors.onSurface }]}>
                      Rev #{conflict.serverRevision || '1'}
                    </Text>
                    <Text style={[styles.colHash, { color: colors.onSurfaceVariant }]}>
                      Hash: {(conflict.serverHash || conflict.localHash).substring(0, 10)}...
                    </Text>
                  </View>
                </View>

                {conflict.resolutionState === 'unresolved' && (
                  <View style={styles.actionRow}>
                    <Button
                      label="Keep Local Revision"
                      variant="outlined"
                      onPress={() => handleResolve(conflict, 'resolved_keep_local')}
                      style={{ flex: 1 }}
                    />
                    <Button
                      label="Accept Server Revision"
                      variant="secondary"
                      onPress={() => handleResolve(conflict, 'resolved_accept_server')}
                      style={{ flex: 1 }}
                    />
                  </View>
                )}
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
  emptyCard: { padding: 40, alignItems: 'center', gap: 12, marginTop: 40 },
  emptyTitle: { fontSize: TYPOGRAPHY.titleMedium.fontSize },
  emptySub: { fontSize: TYPOGRAPHY.bodySmall.fontSize, textAlign: 'center' },
  conflictCard: { padding: 16, marginBottom: 16 },
  conflictHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  conflictType: { flex: 1, fontSize: TYPOGRAPHY.bodyLarge.fontSize },
  compareGrid: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  compareCol: { flex: 1, padding: 12, borderRadius: RADIUS.md, gap: 4 },
  colHeader: { fontSize: 11, letterSpacing: 0.5 },
  colValue: { fontSize: 15 },
  colHash: { fontSize: 10 },
  actionRow: { flexDirection: 'row', gap: 10 },
});
