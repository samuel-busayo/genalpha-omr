// ============================================================
// PackageVerifier.test.ts — Package Tampering Automated Tests (Tests 1–6)
// ============================================================

import { PackageVerifier, PackageBundleInput } from '@/services/PackageVerifier';
import * as Crypto from 'expo-crypto';

// Override digestStringAsync to produce string-content-sensitive hash values for testing
jest.spyOn(Crypto, 'digestStringAsync').mockImplementation(async (_algo, content) => {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    hash = (hash << 5) - hash + content.charCodeAt(i);
    hash |= 0;
  }
  return 'hash_' + Math.abs(hash).toString(16);
});

describe('PackageVerifier — Package Tampering Protection Suite', () => {
  let verifier: PackageVerifier;
  let validBundle: PackageBundleInput;
  const tenantId = 'tenant-school-100';

  beforeEach(async () => {
    verifier = new PackageVerifier();

    const examJsonStr = JSON.stringify({ id: 'exam-1', title: 'Mathematics 101' });
    const studentsJsonStr = JSON.stringify([{ id: 'std-1', name: 'Alice' }]);
    const layoutManifestStr = JSON.stringify({ paper: 'A4', bubblesCount: 50 });

    const examHash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, examJsonStr);
    const studentsHash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, studentsJsonStr);
    const layoutHash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, layoutManifestStr);

    const manifestObj = {
      package_id: 'pkg-1',
      exam_id: 'exam-1',
      tenant_id: tenantId,
      version: 1,
      files: [
        { name: 'exam.json', hash_sha256: examHash },
        { name: 'students.json', hash_sha256: studentsHash },
        { name: 'layout_manifest.json', hash_sha256: layoutHash },
      ],
      timestamp: new Date().toISOString(),
    };

    const manifestStr = JSON.stringify(manifestObj);
    const manifestHash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, manifestStr);

    validBundle = {
      examJsonStr,
      studentsJsonStr,
      layoutManifestStr,
      manifestStr,
      signatureObj: {
        hash_sha256: manifestHash,
        signature_ed25519: 'sig-ed25519-valid-hex-token',
      },
    };
  });

  it('accepts valid untampered exam package', async () => {
    const res = await verifier.verifyPackage(validBundle, tenantId);
    expect(res.valid).toBe(true);
  });

  it('Test 1: Rejects modified exam.json', async () => {
    const tampered = { ...validBundle, examJsonStr: JSON.stringify({ id: 'exam-1', title: 'TAMPERED EXAM' }) };
    const res = await verifier.verifyPackage(tampered, tenantId);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('PACKAGE REJECTED');
  });

  it('Test 2: Rejects modified students.json', async () => {
    const tampered = { ...validBundle, studentsJsonStr: JSON.stringify([{ id: 'std-1', name: 'FAKE STUDENT' }]) };
    const res = await verifier.verifyPackage(tampered, tenantId);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('PACKAGE REJECTED');
  });

  it('Test 3: Rejects modified layout_manifest.json', async () => {
    const tampered = { ...validBundle, layoutManifestStr: JSON.stringify({ paper: 'LETTER', bubblesCount: 20 }) };
    const res = await verifier.verifyPackage(tampered, tenantId);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('PACKAGE REJECTED');
  });

  it('Test 4: Rejects modified manifest.json', async () => {
    const tampered = { ...validBundle, manifestStr: validBundle.manifestStr + ' ' };
    const res = await verifier.verifyPackage(tampered, tenantId);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('PACKAGE REJECTED');
  });

  it('Test 5: Rejects forged signature hash', async () => {
    const tampered = {
      ...validBundle,
      signatureObj: { hash_sha256: 'forged-hash-123', signature_ed25519: 'forged-sig' },
    };
    const res = await verifier.verifyPackage(tampered, tenantId);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('PACKAGE REJECTED');
  });

  it('Test 6: Rejects package replay against mismatched tenant', async () => {
    const res = await verifier.verifyPackage(validBundle, 'tenant-school-200'); // Mismatched tenant
    expect(res.valid).toBe(false);
    expect(res.error).toContain('PACKAGE REJECTED: Tenant mismatch');
  });
});
