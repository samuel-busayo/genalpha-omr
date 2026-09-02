// ============================================================
// SearchEngine — Global search indexing packages, students, exams, classes
// ============================================================

import { packageRepository } from '@/database/repositories/PackageRepository';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { useWorkspaceStore } from '@/store/workspaceStore';
import type { SearchResult } from '@/types/workspace';

export class SearchEngine {
  async search(query: string): Promise<SearchResult[]> {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    useWorkspaceStore.getState().addSearchQueryToHistory(q);

    const packages = await packageRepository.getAll();
    const results: SearchResult[] = [];

    for (const pkg of packages) {
      if (
        pkg.title.toLowerCase().includes(q) ||
        pkg.subject.toLowerCase().includes(q) ||
        pkg.className.toLowerCase().includes(q) ||
        pkg.teacherName.toLowerCase().includes(q) ||
        pkg.term.toLowerCase().includes(q)
      ) {
        results.push({
          type: 'package',
          id: pkg.id,
          title: pkg.title,
          subtitle: `${pkg.className} • ${pkg.subject}`,
          metadata: `Term: ${pkg.term} | Status: ${pkg.status}`,
        });
      }

      const students = await studentRepository.getByPackageId(pkg.id);
      for (const std of students) {
        if (
          std.name.toLowerCase().includes(q) ||
          std.rollNumber.toLowerCase().includes(q) ||
          std.omrId.toLowerCase().includes(q) ||
          std.admissionNumber.toLowerCase().includes(q)
        ) {
          results.push({
            type: 'student',
            id: std.id,
            title: std.name,
            subtitle: `Roll: ${std.rollNumber} | ${pkg.title}`,
            metadata: `Status: ${std.status} | OMR ID: ${std.omrId}`,
          });
        }
      }
    }

    return results;
  }
}

export const searchEngine = new SearchEngine();
