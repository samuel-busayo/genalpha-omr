// ============================================================
// PackageVersionEntity — Domain Entity representing a specific package version
// ============================================================

import { SemVer } from '../value_objects/SemVer';

export interface PackageVersionProps {
  id: string;
  packageId: string;
  versionNumber: number;
  semver: string;
  downloadDate: number;
  manifestJson: string;
  isActive: boolean;
  sizeBytes: number;
}

export class PackageVersionEntity {
  public readonly id: string;
  public readonly packageId: string;
  public versionNumber: number;
  public semver: SemVer;
  public downloadDate: number;
  public manifestJson: string;
  public isActive: boolean;
  public sizeBytes: number;

  constructor(props: PackageVersionProps) {
    this.id = props.id;
    this.packageId = props.packageId;
    this.versionNumber = props.versionNumber;
    this.semver = new SemVer(props.semver);
    this.downloadDate = props.downloadDate;
    this.manifestJson = props.manifestJson;
    this.isActive = props.isActive;
    this.sizeBytes = props.sizeBytes;
  }
}
