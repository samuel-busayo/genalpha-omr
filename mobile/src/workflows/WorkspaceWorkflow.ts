// ============================================================
// WorkspaceWorkflow — Global workspace manager, resume tracking, breadcrumb updates
// ============================================================

import { useWorkspaceStore } from '@/store/workspaceStore';
import { resumePackageCommand } from '@/commands/ResumePackageCommand';
import { logger } from '@/utils/logger';

const log = logger.create('WorkspaceWorkflow');

export class WorkspaceWorkflow {
  async resumeActiveWorkspace(): Promise<void> {
    log.info('Triggering Resume Active Workspace workflow...');
    await resumePackageCommand.execute();
  }

  updateBreadcrumbs(crumbs: string[]): void {
    useWorkspaceStore.getState().setBreadcrumbs(crumbs);
  }
}

export const workspaceWorkflow = new WorkspaceWorkflow();
