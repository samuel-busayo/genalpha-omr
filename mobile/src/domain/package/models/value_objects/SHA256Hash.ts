// ============================================================
// SHA256Hash — Value Object encapsulating a SHA-256 checksum
// ============================================================

export class SHA256Hash {
  private readonly hash: string;

  constructor(hash: string) {
    if (!hash || hash.trim().length === 0) {
      throw new Error('SHA256Hash cannot be empty');
    }
    const cleanHash = hash.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(cleanHash)) {
      throw new Error(`Invalid SHA-256 hash string: ${hash}`);
    }
    this.hash = cleanHash;
  }

  getValue(): string {
    return this.hash;
  }

  equals(other: SHA256Hash): boolean {
    return this.hash === other.getValue();
  }

  toString(): string {
    return this.hash;
  }
}
