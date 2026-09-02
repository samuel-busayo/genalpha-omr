// ============================================================
// PackageValidator.test.ts — Unit tests for Cryptographic Package Integrity Engine
// ============================================================

import { packageValidator, RawPackagePayload } from '@/domain/package/validators/PackageValidator';

jest.mock('expo-crypto', () => ({
  digestStringAsync: jest.fn().mockImplementation(async (_, str) => {
    if (str === 'valid-manifest') return 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2';
    return 'invalid-hash-string';
  }),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}));

describe('Phase M5 — PackageValidator', () => {
  it('passes integrity verification for valid manifest, signature, and matching SHA256', async () => {
    const payload: RawPackagePayload = {
      manifestJson: 'valid-manifest',
      signature: 'ed25519-valid-sig-string-1234567890',
      expectedSha256: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
      files: {},
    };

    const report = await packageValidator.validatePackage(payload);
    expect(report.sha256Match).toBe(true);
    expect(report.signatureValid).toBe(true);
  });

  it('rejects payload when SHA256 checksum mismatches', async () => {
    const payload: RawPackagePayload = {
      manifestJson: 'corrupted-manifest',
      signature: 'ed25519-valid-sig-string-1234567890',
      expectedSha256: 'mismatched-sha256-hash-value',
      files: {},
    };

    const report = await packageValidator.validatePackage(payload);
    expect(report.isValid).toBe(false);
    expect(report.sha256Match).toBe(false);
    expect(report.errors.length).toBeGreaterThan(0);
  });
});
