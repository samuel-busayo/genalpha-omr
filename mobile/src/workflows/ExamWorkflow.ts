// ============================================================
// ExamWorkflow — Orchestrates exam session lifecycle, history logging, and navigation
// ============================================================

import { packageRepository } from '@/database/repositories/PackageRepository';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { notesRepository } from '@/database/repositories/NotesRepository';
import { usePackageStore } from '@/store/packageStore';
import { useStudentStore } from '@/store/studentStore';
import { useNotesStore } from '@/store/notesStore';

export class ExamWorkflow {
  async loadExamWorkspace(packageId: string, studentId?: string): Promise<void> {
    const pkg = await packageRepository.getById(packageId);
    if (pkg) {
      usePackageStore.getState().setActivePackage(pkg);
    }

    const students = await studentRepository.getByPackageId(packageId);
    useStudentStore.getState().setStudents(students);

    if (studentId) {
      const student = students.find((s) => s.id === studentId) || null;
      useStudentStore.getState().setActiveStudent(student);

      if (student) {
        const notes = await notesRepository.getByStudentId(studentId);
        useNotesStore.getState().setStudentNotes(studentId, notes);
      }
    }
  }
}

export const examWorkflow = new ExamWorkflow();
