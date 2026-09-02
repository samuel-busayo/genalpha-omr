// ============================================================
// PackageWorkflow — Orchestrates package list filtering, sorting, favorites, deletion
// ============================================================

import { packageRepository } from '@/database/repositories/PackageRepository';
import { usePackageStore } from '@/store/packageStore';
import { openPackageCommand } from '@/commands/OpenPackageCommand';
import { deletePackageCommand } from '@/commands/DeletePackageCommand';
import { favoritePackageCommand } from '@/commands/FavoritePackageCommand';
import type { PackageRecord, FilterOptions, SortOption } from '@/types/workspace';

export class PackageWorkflow {
  async loadPackages(): Promise<PackageRecord[]> {
    const packages = await packageRepository.getAll();
    usePackageStore.getState().setPackages(packages);
    return packages;
  }

  async openPackage(packageId: string): Promise<void> {
    await openPackageCommand.execute(packageId);
  }

  async deletePackage(packageId: string): Promise<void> {
    await deletePackageCommand.execute(packageId);
  }

  async toggleFavorite(packageId: string, currentFavoriteState: boolean): Promise<void> {
    await favoritePackageCommand.execute({ packageId, isFavorite: !currentFavoriteState });
  }

  getFilteredAndSortedPackages(
    packages: PackageRecord[],
    query: string,
    filters: FilterOptions,
    sortOption: SortOption
  ): PackageRecord[] {
    let result = [...packages];

    // Query filter
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      result = result.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.subject.toLowerCase().includes(q) ||
          p.className.toLowerCase().includes(q) ||
          p.teacherName.toLowerCase().includes(q)
      );
    }

    // Status filter
    if (filters.status) {
      result = result.filter((p) => p.status === filters.status);
    }

    // Subject filter
    if (filters.subject) {
      result = result.filter((p) => p.subject.toLowerCase() === filters.subject?.toLowerCase());
    }

    // Class filter
    if (filters.className) {
      result = result.filter((p) => p.className.toLowerCase() === filters.className?.toLowerCase());
    }

    // Favorites only
    if (filters.favoritesOnly) {
      result = result.filter((p) => p.isFavorite);
    }

    // Recents only
    if (filters.recentsOnly) {
      result = result.filter((p) => p.isRecent);
    }

    // Sorting
    result.sort((a, b) => {
      switch (sortOption) {
        case 'alphabetical':
          return a.title.localeCompare(b.title);
        case 'recently_opened':
          return (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0);
        case 'completion':
          return b.completionPercent - a.completionPercent;
        case 'newest':
          return b.downloadDate - a.downloadDate;
        case 'oldest':
          return a.downloadDate - b.downloadDate;
        default:
          return 0;
      }
    });

    return result;
  }
}

export const packageWorkflow = new PackageWorkflow();
