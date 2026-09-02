// ============================================================
// PackagesScreen — Package List, Search, Filter, Sort, Favorites, Deletion
// ============================================================

import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  Text,
  TouchableOpacity,
  Modal,
  SafeAreaView,
} from 'react-native';
import { Search, Star, Trash2, SlidersHorizontal, BookOpen, AlertTriangle } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { usePackageStore } from '@/store/packageStore';
import { packageWorkflow } from '@/workflows/PackageWorkflow';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { TextInput } from '@/components/core/Inputs';
import { StatusChip } from '@/components/core/Badges';
import { CircularProgress } from '@/components/charts';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { PackageRecord } from '@/types/workspace';

export default function PackagesScreen() {
  const { colors } = useTheme();
  const packages = usePackageStore((state) => state.packages);
  const searchQuery = usePackageStore((state) => state.searchQuery);
  const setSearchQuery = usePackageStore((state) => state.setSearchQuery);
  const filterOptions = usePackageStore((state) => state.filterOptions);
  const setFilterOptions = usePackageStore((state) => state.setFilterOptions);
  const sortOption = usePackageStore((state) => state.sortOption);
  const setSortOption = usePackageStore((state) => state.setSortOption);

  const [deletePackageTarget, setDeletePackageTarget] = useState<PackageRecord | null>(null);

  useEffect(() => {
    packageWorkflow.loadPackages();
  }, []);

  const filteredPackages = packageWorkflow.getFilteredAndSortedPackages(
    packages,
    searchQuery,
    filterOptions,
    sortOption
  );

  const handleDeleteConfirm = async () => {
    if (deletePackageTarget) {
      await packageWorkflow.deletePackage(deletePackageTarget.id);
      setDeletePackageTarget(null);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
          EXAMINATION PACKAGES
        </Text>

        <TextInput
          label=""
          placeholder="Search package name, subject, or class..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          leftIcon={<Search size={18} color={colors.onSurfaceVariant} />}
          containerStyle={styles.searchContainer}
        />

        {/* Filter & Sort Chips */}
        <View style={styles.chipRow}>
          <TouchableOpacity
            onPress={() => setFilterOptions({ favoritesOnly: !filterOptions.favoritesOnly })}
            style={[
              styles.chip,
              {
                backgroundColor: filterOptions.favoritesOnly ? colors.primaryContainer : colors.surface,
                borderColor: filterOptions.favoritesOnly ? colors.primary : colors.outline,
              },
            ]}
          >
            <Star size={14} color={filterOptions.favoritesOnly ? colors.primary : colors.onSurfaceVariant} />
            <Text style={[styles.chipText, { color: filterOptions.favoritesOnly ? colors.primary : colors.onSurface }]}>
              Favorites
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              setSortOption(
                sortOption === 'recently_opened'
                  ? 'alphabetical'
                  : sortOption === 'alphabetical'
                  ? 'completion'
                  : 'recently_opened'
              )
            }
            style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.outline }]}
          >
            <SlidersHorizontal size={14} color={colors.onSurfaceVariant} />
            <Text style={[styles.chipText, { color: colors.onSurface }]}>
              Sort: {sortOption.replace('_', ' ').toUpperCase()}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Package List */}
      <FlatList
        data={filteredPackages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <BookOpen size={48} color={colors.onSurfaceVariant} />
            <Text style={[styles.emptyTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              No Packages Found
            </Text>
            <Text style={[styles.emptyDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              No examination packages match your search query or active filter.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Card style={styles.packageCard} outlined>
            <TouchableOpacity
              onPress={() => packageWorkflow.openPackage(item.id)}
              activeOpacity={0.8}
            >
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderInfo}>
                  <StatusChip
                    label={item.status.toUpperCase()}
                    status={item.status === 'completed' ? 'success' : item.status === 'in_progress' ? 'warning' : 'info'}
                  />
                  <Text style={[styles.packageTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                    {item.title}
                  </Text>
                  <Text style={[styles.packageMeta, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                    {item.className} • {item.subject} • {item.term}
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={() => packageWorkflow.toggleFavorite(item.id, item.isFavorite)}
                  style={styles.favoriteBtn}
                >
                  <Star size={20} color={item.isFavorite ? '#e6a100' : colors.outline} fill={item.isFavorite ? '#e6a100' : 'none'} />
                </TouchableOpacity>
              </View>

              <View style={styles.cardFooter}>
                <View style={styles.progressRow}>
                  <CircularProgress progress={item.completionPercent / 100} size={36} strokeWidth={4} />
                  <Text style={[styles.completionText, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
                    {item.completionPercent}% Completed
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={() => setDeletePackageTarget(item)}
                  style={styles.deleteBtn}
                >
                  <Trash2 size={18} color={colors.error} />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </Card>
        )}
      />

      {/* Delete Confirmation Modal */}
      <Modal visible={!!deletePackageTarget} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalContent} outlined>
            <AlertTriangle size={36} color={colors.error} style={{ alignSelf: 'center', marginBottom: 12 }} />
            <Text style={[styles.modalTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Delete Package?
            </Text>
            <Text style={[styles.modalMessage, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              Are you sure you want to delete "{deletePackageTarget?.title}"? All local scanned data will be deleted.
            </Text>
            <View style={styles.modalBtnRow}>
              <Button
                label="Cancel"
                variant="outlined"
                onPress={() => setDeletePackageTarget(null)}
                style={{ flex: 1 }}
              />
              <Button
                label="Delete"
                onPress={handleDeleteConfirm}
                style={{ flex: 1, backgroundColor: colors.error }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    padding: 16,
    paddingBottom: 8,
  },
  headerTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    marginBottom: 8,
  },
  searchContainer: {
    marginBottom: 8,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  chipText: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    fontFamily: FONT_FAMILY.medium,
  },
  listContent: {
    padding: 16,
    paddingTop: 8,
    gap: 12,
  },
  packageCard: {
    padding: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardHeaderInfo: {
    flex: 1,
    marginRight: 8,
  },
  packageTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    marginTop: 6,
  },
  packageMeta: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
  },
  favoriteBtn: {
    padding: 4,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 0.5,
    borderTopColor: '#e0e0e0',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  completionText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  deleteBtn: {
    padding: 6,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    marginTop: 12,
  },
  emptyDesc: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 32,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    padding: 20,
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    marginBottom: 8,
  },
  modalMessage: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    textAlign: 'center',
    marginBottom: 20,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
});
