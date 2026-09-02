// ============================================================
// PackageService — Package management, mock dataset generator, seed data
// ============================================================

import { packageRepository } from '@/database/repositories/PackageRepository';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { logger } from '@/utils/logger';
import type { PackageRecord, StudentRecord } from '@/types/workspace';

const log = logger.create('PackageService');

export const SEED_PACKAGES: PackageRecord[] = [
  {
    id: 'pkg-math-101',
    title: 'Mathematics Final Assessment',
    subject: 'Mathematics',
    className: 'Grade 10 - Alpha',
    session: '2025/2026',
    term: 'Term 2',
    teacherName: 'Dr. Samuel Okafor',
    questionCount: 50,
    optionMode: 'A-E',
    downloadDate: Date.now() - 86400000 * 2, // 2 days ago
    sizeBytes: 14200000, // 14.2 MB
    completionPercent: 68,
    isFavorite: true,
    isRecent: true,
    lastOpenedAt: Date.now() - 3600000 * 3,
    status: 'in_progress',
  },
  {
    id: 'pkg-physics-201',
    title: 'Physics Mechanics Midterm',
    subject: 'Physics',
    className: 'Grade 11 - Beta',
    session: '2025/2026',
    term: 'Term 2',
    teacherName: 'Prof. Amara Vance',
    questionCount: 40,
    optionMode: 'A-D',
    downloadDate: Date.now() - 86400000 * 5,
    sizeBytes: 9800000, // 9.8 MB
    completionPercent: 100,
    isFavorite: false,
    isRecent: false,
    lastOpenedAt: Date.now() - 86400000 * 1,
    status: 'completed',
  },
  {
    id: 'pkg-chem-301',
    title: 'Organic Chemistry Quiz',
    subject: 'Chemistry',
    className: 'Grade 12 - Science',
    session: '2025/2026',
    term: 'Term 2',
    teacherName: 'Dr. Chidi Nwosu',
    questionCount: 30,
    optionMode: 'A-D',
    downloadDate: Date.now() - 3600000 * 12,
    sizeBytes: 6500000,
    completionPercent: 20,
    isFavorite: true,
    isRecent: true,
    lastOpenedAt: Date.now() - 3600000 * 1,
    status: 'in_progress',
  },
  {
    id: 'pkg-bio-102',
    title: 'Cellular Biology Test',
    subject: 'Biology',
    className: 'Grade 10 - Gamma',
    session: '2025/2026',
    term: 'Term 2',
    teacherName: 'Mrs. Grace Adeleke',
    questionCount: 60,
    optionMode: 'A-E',
    downloadDate: Date.now() - 86400000 * 7,
    sizeBytes: 18500000,
    completionPercent: 0,
    isFavorite: false,
    isRecent: false,
    status: 'ready',
  },
];

export const SEED_STUDENTS: Record<string, StudentRecord[]> = {
  'pkg-math-101': [
    { id: 'std-101', packageId: 'pkg-math-101', name: 'Abebe Bikila', rollNumber: '001', omrId: 'OMR-1001', admissionNumber: 'ADM/2025/001', status: 'completed', score: 46, totalScore: 50, completionTimestamp: Date.now() - 7200000 },
    { id: 'std-102', packageId: 'pkg-math-101', name: 'Chioma Adebayo', rollNumber: '002', omrId: 'OMR-1002', admissionNumber: 'ADM/2025/002', status: 'completed', score: 48, totalScore: 50, completionTimestamp: Date.now() - 5400000 },
    { id: 'std-103', packageId: 'pkg-math-101', name: 'David Mensah', rollNumber: '003', omrId: 'OMR-1003', admissionNumber: 'ADM/2025/003', status: 'in_progress' },
    { id: 'std-104', packageId: 'pkg-math-101', name: 'Fatima Ibrahim', rollNumber: '004', omrId: 'OMR-1004', admissionNumber: 'ADM/2025/004', status: 'not_started' },
    { id: 'std-105', packageId: 'pkg-math-101', name: 'Kofi Annan', rollNumber: '005', omrId: 'OMR-1005', admissionNumber: 'ADM/2025/005', status: 'not_started' },
  ],
  'pkg-physics-201': [
    { id: 'std-201', packageId: 'pkg-physics-201', name: 'Emeka Okafor', rollNumber: '101', omrId: 'OMR-2001', admissionNumber: 'ADM/2025/101', status: 'synced', score: 38, totalScore: 40 },
    { id: 'std-202', packageId: 'pkg-physics-201', name: 'Zainab Balogun', rollNumber: '102', omrId: 'OMR-2002', admissionNumber: 'ADM/2025/102', status: 'synced', score: 35, totalScore: 40 },
  ],
  'pkg-chem-301': [
    { id: 'std-301', packageId: 'pkg-chem-301', name: 'Tunde Bakare', rollNumber: '301', omrId: 'OMR-3001', admissionNumber: 'ADM/2025/301', status: 'in_progress' },
    { id: 'std-302', packageId: 'pkg-chem-301', name: 'Nneka Eze', rollNumber: '302', omrId: 'OMR-3002', admissionNumber: 'ADM/2025/302', status: 'not_started' },
  ],
  'pkg-bio-102': [
    { id: 'std-401', packageId: 'pkg-bio-102', name: 'Kwame Nkrumah', rollNumber: '401', omrId: 'OMR-4001', admissionNumber: 'ADM/2025/401', status: 'not_started' },
  ],
};

export class PackageService {
  async initializeSeedDataIfNeeded(): Promise<void> {
    const count = await packageRepository.count();
    if (count === 0) {
      log.info('Seeding database with default examination packages...');
      for (const pkg of SEED_PACKAGES) {
        await packageRepository.save(pkg);
        const students = SEED_STUDENTS[pkg.id] || [];
        if (students.length > 0) {
          await studentRepository.saveBatch(students);
        }
      }
      log.info('Seeding completed successfully');
    }
  }

  async loadAllPackages(): Promise<PackageRecord[]> {
    await this.initializeSeedDataIfNeeded();
    return packageRepository.getAll();
  }

  async getPackageDetail(id: string): Promise<{ packageRecord: PackageRecord | null; students: StudentRecord[] }> {
    const packageRecord = await packageRepository.getById(id);
    const students = await studentRepository.getByPackageId(id);
    return { packageRecord, students };
  }
}

export const packageService = new PackageService();
