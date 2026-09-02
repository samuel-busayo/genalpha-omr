// ============================================================
// Ed25519Signature — Value Object encapsulating Ed25519 digital signatures
// ============================================================

export class Ed25519Signature {
  private readonly signature: string;

  constructor(signature: string) {
    if (!signature || signature.trim().length === 0) {
      throw new Error('Ed25519Signature cannot be empty');
    }
    this.signature = signature.trim();
  }

  getValue(): string {
    return this.signature;
  }

  equals(other: Ed25519Signature): boolean {
    return this.signature === other.getValue();
  }

  toString(): string {
    return this.signature;
  }
}
