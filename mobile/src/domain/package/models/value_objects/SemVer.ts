// ============================================================
// SemVer — Value Object encapsulating Semantic Versioning strings
// ============================================================

export class SemVer {
  public readonly major: number;
  public readonly minor: number;
  public readonly patch: number;
  private readonly raw: string;

  constructor(versionStr: string) {
    const parts = versionStr.trim().split('.');
    if (parts.length < 3) {
      throw new Error(`Invalid SemVer format: ${versionStr}`);
    }
    this.major = parseInt(parts[0], 10) || 1;
    this.minor = parseInt(parts[1], 10) || 0;
    this.patch = parseInt(parts[2], 10) || 0;
    this.raw = `${this.major}.${this.minor}.${this.patch}`;
  }

  isGreaterThan(other: SemVer): boolean {
    if (this.major !== other.major) return this.major > other.major;
    if (this.minor !== other.minor) return this.minor > other.minor;
    return this.patch > other.patch;
  }

  toString(): string {
    return this.raw;
  }
}
