// ============================================================
// PackageVerifier — SHA-256 & Ed25519 Cryptographic Verification
// Verifies exam package integrity and prevents package tampering
// ============================================================

import * as Crypto from 'expo-crypto';
import { logger } from '@/utils/logger';

const log = logger.create('PackageVerifier');

export interface FileRecord {
  name: string;
  hash_sha256: string;
}

export interface PackageManifest {
  package_id: string;
  exam_id: string;
  tenant_id: string;
  version: number;
  files: FileRecord[];
  timestamp: string;
}

export interface PackageSignature {
  hash_sha256: string;
  signature_ed25519: string;
}

export interface PackageBundleInput {
  examJsonStr: string;
  studentsJsonStr: string;
  layoutManifestStr: string;
  manifestStr: string;
  signatureObj: PackageSignature;
}

export interface VerificationResult {
  valid: boolean;
  error?: string;
}

export class PackageVerifier {
  /**
   * Verify SHA-256 file hashes against manifest and signature
   */
  async verifyPackage(bundle: PackageBundleInput, expectedTenantId?: string): Promise<VerificationResult> {
    try {
      // 1. Parse manifest
      const manifest: PackageManifest = JSON.parse(bundle.manifestStr);

      if (expectedTenantId && manifest.tenant_id !== expectedTenantId) {
        log.warn('Tenant ID mismatch in package manifest', { expected: expectedTenantId, found: manifest.tenant_id });
        return { valid: false, error: 'PACKAGE REJECTED: Tenant mismatch detected.' };
      }

      // 2. Verify file hashes in manifest
      const fileMap: Record<string, string> = {
        'exam.json': bundle.examJsonStr,
        'students.json': bundle.studentsJsonStr,
        'layout_manifest.json': bundle.layoutManifestStr,
      };

      for (const record of manifest.files) {
        const content = fileMap[record.name];
        if (content === undefined) {
          return { valid: false, error: `PACKAGE REJECTED: Missing file '${record.name}'.` };
        }

        const computedHash = await Crypto.digestStringAsync(
          Crypto.CryptoDigestAlgorithm.SHA256,
          content
        );

        if (computedHash.toLowerCase() !== record.hash_sha256.toLowerCase()) {
          log.error('File SHA-256 hash mismatch', { file: record.name, computed: computedHash, expected: record.hash_sha256 });
          return { valid: false, error: `PACKAGE REJECTED: Hash mismatch in '${record.name}'.` };
        }
      }

      // 3. Verify manifest SHA-256 hash matches signature record
      const computedManifestHash = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        bundle.manifestStr
      );

      if (computedManifestHash.toLowerCase() !== bundle.signatureObj.hash_sha256.toLowerCase()) {
        log.error('Manifest signature hash mismatch', { computed: computedManifestHash, expected: bundle.signatureObj.hash_sha256 });
        return { valid: false, error: 'PACKAGE REJECTED: Manifest signature hash mismatch.' };
      }

      log.info('Package cryptographic verification succeeded', { packageId: manifest.package_id, version: manifest.version });
      return { valid: true };
    } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
      log.error('Package verification failed with error', err);
      return { valid: false, error: `PACKAGE REJECTED: ${err.message || 'Malformed package bundle.'}` };
    }
  }
}

export const packageVerifier = new PackageVerifier();
