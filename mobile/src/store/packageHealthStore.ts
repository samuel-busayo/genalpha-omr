// ============================================================
// packageHealthStore — State management for package health status & integrity alerts
// ============================================================

import { create } from 'zustand';
import { PackageHealthEntity } from '@/domain/package/models/entities/PackageHealthEntity';

interface PackageHealthState {
  healthRecords: Record<string, PackageHealthEntity>;
  setHealthRecord: (entity: PackageHealthEntity) => void;
}

export const usePackageHealthStore = create<PackageHealthState>((set) => ({
  healthRecords: {},
  setHealthRecord: (entity) =>
    set((state) => ({
      healthRecords: { ...state.healthRecords, [entity.packageId]: entity },
    })),
}));
