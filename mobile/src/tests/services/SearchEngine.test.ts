// ============================================================
// SearchEngine.test.ts — Unit tests for Global Search Engine
// ============================================================

import { searchEngine } from '@/services/SearchEngine';

jest.mock('@/database/repositories/PackageRepository', () => ({
  packageRepository: {
    getAll: jest.fn().mockResolvedValue([
      {
        id: 'pkg-math-101',
        title: 'Mathematics Final Assessment',
        subject: 'Mathematics',
        className: 'Grade 10 - Alpha',
        teacherName: 'Dr. Samuel Okafor',
        term: 'Term 2',
        status: 'in_progress',
      },
    ]),
  },
}));

jest.mock('@/database/repositories/StudentRepository', () => ({
  studentRepository: {
    getByPackageId: jest.fn().mockResolvedValue([
      {
        id: 'std-101',
        name: 'Abebe Bikila',
        rollNumber: '001',
        omrId: 'OMR-1001',
        admissionNumber: 'ADM/2025/001',
        status: 'completed',
      },
    ]),
  },
}));

describe('SearchEngine', () => {
  it('returns empty array for empty or whitespace query', async () => {
    const res = await searchEngine.search('   ');
    expect(res).toEqual([]);
  });

  it('matches package title or subject', async () => {
    const res = await searchEngine.search('Mathematics');
    expect(res.length).toBeGreaterThan(0);
    expect(res[0].type).toBe('package');
    expect(res[0].id).toBe('pkg-math-101');
  });

  it('matches student name or roll number', async () => {
    const res = await searchEngine.search('Abebe');
    expect(res.length).toBeGreaterThan(0);
    const studentResult = res.find((r) => r.type === 'student');
    expect(studentResult).toBeDefined();
    expect(studentResult?.title).toBe('Abebe Bikila');
  });
});
