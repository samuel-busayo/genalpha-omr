// ============================================================
// PackageEntity — Domain Entity representing an examination package
// ============================================================

import type { PackageRecord, PackageStatus } from '@/types/workspace';
import { SemVer } from '../value_objects/SemVer';

export class PackageEntity {
  public readonly id: string;
  public title: string;
  public subject: string;
  public className: string;
  public session: string;
  public term: string;
  public teacherName: string;
  public questionCount: number;
  public optionMode: string;
  public downloadDate: number;
  public sizeBytes: number;
  public completionPercent: number;
  public isFavorite: boolean;
  public isRecent: boolean;
  public lastOpenedAt?: number;
  public status: PackageStatus;
  public semver: SemVer;

  constructor(props: PackageRecord & { semver?: string }) {
    this.id = props.id;
    this.title = props.title;
    this.subject = props.subject;
    this.className = props.className;
    this.session = props.session;
    this.term = props.term;
    this.teacherName = props.teacherName;
    this.questionCount = props.questionCount;
    this.optionMode = props.optionMode;
    this.downloadDate = props.downloadDate;
    this.sizeBytes = props.sizeBytes;
    this.completionPercent = props.completionPercent;
    this.isFavorite = props.isFavorite;
    this.isRecent = props.isRecent;
    this.lastOpenedAt = props.lastOpenedAt;
    this.status = props.status;
    this.semver = new SemVer(props.semver ?? '1.0.0');
  }

  isReadyForMarking(): boolean {
    return this.status === 'ready' || this.status === 'in_progress';
  }

  canBeArchived(): boolean {
    return this.status === 'completed' || this.status === 'synced';
  }

  toRecord(): PackageRecord {
    return {
      id: this.id,
      title: this.title,
      subject: this.subject,
      className: this.className,
      session: this.session,
      term: this.term,
      teacherName: this.teacherName,
      questionCount: this.questionCount,
      optionMode: this.optionMode,
      downloadDate: this.downloadDate,
      sizeBytes: this.sizeBytes,
      completionPercent: this.completionPercent,
      isFavorite: this.isFavorite,
      isRecent: this.isRecent,
      lastOpenedAt: this.lastOpenedAt,
      status: this.status,
    };
  }
}
