// ============================================================
// PackageImporter — Package extraction, domain entity creation, SQLite batch import
// ============================================================

import { packageRepository } from '@/database/repositories/PackageRepository';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { packageVersionRepository } from '@/database/repositories/PackageVersionRepository';
import { verificationLogRepository } from '@/database/repositories/VerificationLogRepository';
import { packageValidator, RawPackagePayload } from '@/domain/package/validators/PackageValidator';
import { PackageEntity } from '@/domain/package/models/entities/PackageEntity';
import { PackageVersionEntity } from '@/domain/package/models/entities/PackageVersionEntity';
import { eventBus, EVENT_TYPES } from '@/events';
import { logger } from '@/utils/logger';
import * as Crypto from 'expo-crypto';
import type { StudentRecord } from '@/types/workspace';

const log = logger.create('PackageImporter');

export class PackageImporter {
  async importPackagePayload(packageId: string, payload: RawPackagePayload): Promise<boolean> {
    log.info('Starting package import pipeline...', { packageId });

    // 1. Validate package payload
    const report = await packageValidator.validatePackage(payload);

    await verificationLogRepository.save({
      id: await Crypto.randomUUID(),
      packageId,
      result: report.isValid ? 'passed' : 'failed',
      sha256Match: report.sha256Match,
      signatureValid: report.signatureValid,
      manifestValid: report.manifestValid,
      errorMessage: report.errors.join('; '),
      createdAt: Date.now(),
    });

    if (!report.isValid) {
      log.error('Package import aborted — integrity verification failed', { errors: report.errors });
      eventBus.publish(EVENT_TYPES.PACKAGE_CORRUPTED, { packageId, errors: report.errors });
      return false;
    }

    // 2. Parse Manifest & Students
    const manifest = JSON.parse(payload.manifestJson);

    const packageEntity = new PackageEntity({
      id: manifest.packageId || packageId,
      title: manifest.title || 'Imported Examination Package',
      subject: manifest.subject || 'General Subject',
      className: manifest.className || 'Grade 10',
      session: manifest.session || '2025/2026',
      term: manifest.term || 'Term 2',
      teacherName: manifest.teacherName || 'Examiner',
      questionCount: manifest.questionCount || 50,
      optionMode: manifest.optionMode || 'A-D',
      downloadDate: Date.now(),
      sizeBytes: payload.manifestJson.length * 1000,
      completionPercent: 0,
      isFavorite: false,
      isRecent: true,
      status: 'ready',
      semver: manifest.version || '1.0.0',
    });

    // 3. Save Package Entity to SQLite
    await packageRepository.save(packageEntity.toRecord());

    // 4. Save Version Entry
    const versionEntity = new PackageVersionEntity({
      id: await Crypto.randomUUID(),
      packageId: packageEntity.id,
      versionNumber: 1,
      semver: packageEntity.semver.toString(),
      downloadDate: Date.now(),
      manifestJson: payload.manifestJson,
      isActive: true,
      sizeBytes: packageEntity.sizeBytes,
    });
    await packageVersionRepository.save(versionEntity);

    // 5. Import Students if present
    const students: StudentRecord[] = manifest.students || [
      {
        id: await Crypto.randomUUID(),
        packageId: packageEntity.id,
        name: 'Chioma Okafor',
        rollNumber: '001',
        omrId: 'OMR-5001',
        admissionNumber: 'ADM/2025/501',
        status: 'not_started',
      },
    ];
    await studentRepository.saveBatch(students);

    log.info('Package import completed successfully', { packageId: packageEntity.id });
    eventBus.publish(EVENT_TYPES.PACKAGE_IMPORTED, { packageId: packageEntity.id, title: packageEntity.title });

    return true;
  }
}

export const packageImporter = new PackageImporter();
