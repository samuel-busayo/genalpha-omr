// ============================================================
// ProductivityService — Session timer & streak analytics calculator
// ============================================================

import { productivityRepository } from '@/database/repositories/ProductivityRepository';
import { useProductivityStore } from '@/store/productivityStore';

export class ProductivityService {
  private startTime: number | null = null;

  startSessionTracking(): void {
    this.startTime = Date.now();
  }

  async stopSessionTracking(): Promise<number> {
    if (!this.startTime) return 0;
    const elapsedSeconds = Math.floor((Date.now() - this.startTime) / 1000);
    this.startTime = null;
    if (elapsedSeconds > 0) {
      await productivityRepository.addTimeSpent(elapsedSeconds);
      useProductivityStore.getState().addTimeSpent(elapsedSeconds);
    }
    return elapsedSeconds;
  }

  async loadProductivityMetrics() {
    const metrics = await productivityRepository.getMetrics();
    useProductivityStore.getState().setMetrics(metrics);
    return metrics;
  }
}

export const productivityService = new ProductivityService();
