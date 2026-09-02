import React, { useEffect, useState } from 'react';
import {
  View, StyleSheet, Text, FlatList, TouchableOpacity, TextInput, SafeAreaView, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Search, RefreshCw, FileText, ChevronRight } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { resultHistoryWorkflow } from '@/workflows/ResultHistoryWorkflow';
import { useResultStore } from '@/store/resultStore';
import { Card } from '@/components/core/Containers';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { FinalizedResult, SyncStatus } from '@/types/workspace';

const STATUS_FILTERS: { label: string; value: SyncStatus | 'all' }[] = [
  { label: 'All Results', value: 'all' },
  { label: 'Pending Sync', value: 'queued' },
  { label: 'Synced', value: 'synced' },
  { label: 'Conflicts', value: 'conflict' },
  { label: 'Failed', value: 'failed' },
  { label: 'Archived', value: 'archived' },
];

const SYNC_STATE_CHIP: Record<SyncStatus, 'success' | 'warning' | 'error' | 'info'> = {
  draft: 'info',
  finalized: 'info',
  queued: 'warning',
  syncing: 'warning',
  synced: 'success',
  retrying: 'warning',
  conflict: 'error',
  failed: 'error',
  archived: 'info',
};

function ResultRow({ result, onPress }: { result: FinalizedResult; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={FadeInDown.springify().damping(15)}>
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        <Card style={styles.rowCard} outlined>
          <View style={[styles.scoreBadge, { backgroundColor: colors.primaryContainer }]}>
            <Text style={[styles.scoreText, { color: colors.onPrimaryContainer, fontFamily: FONT_FAMILY.bold }]}>
              {result.percentage.toFixed(0)}%
            </Text>
          </View>

          <View style={styles.rowContent}>
            <Text style={[styles.studentName, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {result.studentName}
            </Text>
            <Text style={[styles.metaText, { color: colors.onSurfaceVariant }]}>
              {result.studentOmrId} · {result.subject} ({result.className})
            </Text>
            <Text style={[styles.hashText, { color: colors.onSurfaceVariant }]}>
              Hash: {result.integrityHash.substring(0, 12)}... · Rev {result.revision}
            </Text>
          </View>

          <View style={styles.rowRight}>
            <StatusChip
              label={result.syncState.toUpperCase()}
              status={SYNC_STATE_CHIP[result.syncState]}
            />
            <ChevronRight size={16} color={colors.onSurfaceVariant} style={{ marginTop: 4 }} />
          </View>
        </Card>
      </TouchableOpacity>
    </Animated.View>
  );
}

export default function ResultHistoryScreen() {
  const { colors } = useTheme();

  const [filteredResults, setFilteredResults] = useState<FinalizedResult[]>([]);
  const [activeFilter, setActiveFilter] = useState<SyncStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const isLoading = useResultStore((s) => s.isLoading);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      await resultHistoryWorkflow.loadHistory();
      const res = await resultHistoryWorkflow.filterHistory(activeFilter, searchQuery);
      if (isMounted) setFilteredResults(res);
    })();
    return () => { isMounted = false; };
  }, [activeFilter, searchQuery]);

  const handleFilter = async (filter: SyncStatus | 'all') => {
    setActiveFilter(filter);
    const res = await resultHistoryWorkflow.filterHistory(filter, searchQuery);
    setFilteredResults(res);
  };

  const handleSearch = async (q: string) => {
    setSearchQuery(q);
    const res = await resultHistoryWorkflow.filterHistory(activeFilter, q);
    setFilteredResults(res);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          RESULT VAULT HISTORY
        </Text>
        <TouchableOpacity onPress={() => router.push('/sync')} style={styles.syncBtn}>
          <RefreshCw size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Search Input */}
      <View style={[styles.searchBox, { backgroundColor: colors.surfaceContainerHigh }]}>
        <Search size={18} color={colors.onSurfaceVariant} />
        <TextInput
          style={[styles.searchInput, { color: colors.onSurface, fontFamily: FONT_FAMILY.regular }]}
          placeholder="Search student, OMR ID, subject..."
          placeholderTextColor={colors.onSurfaceVariant}
          value={searchQuery}
          onChangeText={handleSearch}
        />
      </View>

      {/* Filter Tabs */}
      <FlatList
        horizontal
        data={STATUS_FILTERS}
        keyExtractor={(i) => i.value}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterList}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => handleFilter(item.value)}
            style={[
              styles.filterTab,
              {
                backgroundColor: activeFilter === item.value ? colors.primary : colors.surfaceContainerHigh,
                borderColor: activeFilter === item.value ? colors.primary : colors.outline,
              },
            ]}
          >
            <Text
              style={[
                styles.filterTabText,
                { color: activeFilter === item.value ? colors.onPrimary : colors.onSurface, fontFamily: FONT_FAMILY.medium },
              ]}
            >
              {item.label}
            </Text>
          </TouchableOpacity>
        )}
      />

      {/* Result List */}
      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={filteredResults}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <ResultRow
              result={item}
              onPress={() => router.push(`/results/${item.id}`)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <FileText size={48} color={colors.onSurfaceVariant} />
              <Text style={[styles.emptyTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                No finalized results found
              </Text>
              <Text style={[styles.emptySub, { color: colors.onSurfaceVariant }]}>
                Finalized OMR results will be securely vault-stored here.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: TYPOGRAPHY.titleMedium.fontSize },
  syncBtn: { padding: 8 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.md, marginBottom: 10 },
  searchInput: { flex: 1, fontSize: TYPOGRAPHY.bodyMedium.fontSize, padding: 0 },
  filterList: { paddingHorizontal: 16, gap: 8, paddingBottom: 12 },
  filterTab: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: RADIUS.full, borderWidth: 1 },
  filterTabText: { fontSize: 13 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  rowCard: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  scoreBadge: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  scoreText: { fontSize: 13 },
  rowContent: { flex: 1 },
  studentName: { fontSize: TYPOGRAPHY.bodyLarge.fontSize, marginBottom: 2 },
  metaText: { fontSize: 12 },
  hashText: { fontSize: 10, marginTop: 2 },
  rowRight: { alignItems: 'flex-end' },
  emptyState: { alignItems: 'center', marginTop: 80, gap: 12 },
  emptyTitle: { fontSize: TYPOGRAPHY.titleMedium.fontSize },
  emptySub: { fontSize: TYPOGRAPHY.bodySmall.fontSize, textAlign: 'center' },
});
