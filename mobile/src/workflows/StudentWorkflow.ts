// ============================================================
// StudentWorkflow — Orchestrates student queue loading, filtering, search, selection
// ============================================================

import { studentRepository } from '@/database/repositories/StudentRepository';
import { useStudentStore } from '@/store/studentStore';
import { openStudentCommand } from '@/commands/OpenStudentCommand';
import type { StudentRecord, StudentStatus } from '@/types/workspace';

export class StudentWorkflow {
  async loadStudentsForPackage(packageId: string): Promise<StudentRecord[]> {
    const students = await studentRepository.getByPackageId(packageId);
    useStudentStore.getState().setStudents(students);
    return students;
  }

  async openStudent(studentId: string): Promise<void> {
    await openStudentCommand.execute(studentId);
  }

  getFilteredStudents(
    students: StudentRecord[],
    query: string,
    statusFilter: StudentStatus | 'all'
  ): StudentRecord[] {
    let result = [...students];

    if (query.trim()) {
      const q = query.trim().toLowerCase();
      result = result.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.rollNumber.toLowerCase().includes(q) ||
          s.omrId.toLowerCase().includes(q) ||
          s.admissionNumber.toLowerCase().includes(q)
      );
    }

    if (statusFilter !== 'all') {
      result = result.filter((s) => s.status === statusFilter);
    }

    return result;
  }
}

export const studentWorkflow = new StudentWorkflow();
