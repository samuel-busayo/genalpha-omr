// ============================================================
// FavoritePackageCommand — Toggles favorite status for an examination package
// ============================================================

import type { Command } from './Command';
import { packageRepository } from '@/database/repositories/PackageRepository';
import { usePackageStore } from '@/store/packageStore';

export class FavoritePackageCommand implements Command<void, { packageId: string; isFavorite: boolean }> {
  async execute({ packageId, isFavorite }: { packageId: string; isFavorite: boolean }): Promise<void> {
    await packageRepository.toggleFavorite(packageId, isFavorite);
    usePackageStore.getState().toggleFavoriteLocally(packageId);
  }
}

export const favoritePackageCommand = new FavoritePackageCommand();
