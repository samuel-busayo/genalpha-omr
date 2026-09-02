// ============================================================
// packageStore — State management for examination packages
// ============================================================

import { create } from 'zustand';
import type { PackageRecord, FilterOptions, SortOption } from '@/types/workspace';

interface PackageState {
  packages: PackageRecord[];
  activePackage: PackageRecord | null;
  searchQuery: string;
  filterOptions: FilterOptions;
  sortOption: SortOption;
  isLoading: boolean;

  setPackages: (packages: PackageRecord[]) => void;
  setActivePackage: (pkg: PackageRecord | null) => void;
  setSearchQuery: (query: string) => void;
  setFilterOptions: (filters: Partial<FilterOptions>) => void;
  setSortOption: (sort: SortOption) => void;
  setIsLoading: (loading: boolean) => void;

  toggleFavoriteLocally: (id: string) => void;
  removePackageLocally: (id: string) => void;
}

export const usePackageStore = create<PackageState>((set) => ({
  packages: [],
  activePackage: null,
  searchQuery: '',
  filterOptions: {},
  sortOption: 'recently_opened',
  isLoading: false,

  setPackages: (packages) => set({ packages }),
  setActivePackage: (activePackage) => set({ activePackage }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setFilterOptions: (filters) =>
    set((state) => ({ filterOptions: { ...state.filterOptions, ...filters } })),
  setSortOption: (sortOption) => set({ sortOption }),
  setIsLoading: (isLoading) => set({ isLoading }),

  toggleFavoriteLocally: (id) =>
    set((state) => ({
      packages: state.packages.map((p) =>
        p.id === id ? { ...p, isFavorite: !p.isFavorite } : p
      ),
      activePackage:
        state.activePackage?.id === id
          ? { ...state.activePackage, isFavorite: !state.activePackage.isFavorite }
          : state.activePackage,
    })),

  removePackageLocally: (id) =>
    set((state) => ({
      packages: state.packages.filter((p) => p.id !== id),
      activePackage: state.activePackage?.id === id ? null : state.activePackage,
    })),
}));
