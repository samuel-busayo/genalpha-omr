# Result Finalization Architecture (Phase M9)

## Overview
Result Finalization turns pre-review OMR scan outputs and calculated scores into an **immutable, cryptographically signed finalized result revision** stored in the local SQLite Result Vault.

## Workflow Pipeline
1. **Pre-Finalization Validation** (`ResultFinalizationValidator`):
   - Package, Student, Marking Session, Vision Result, and Score records must exist.
   - Question count must match package configuration.
   - All flagged / low-confidence questions must be accepted, corrected, or voided.
2. **Deterministic SHA-256 Hashing** (`ResultIntegrityService`):
   - Canonicalizes JSON payload properties (exam, student, package, score, percentage, sorted items).
   - Generates SHA-256 digest string using `expo-crypto`.
3. **Payload Construction** (`ResultPayloadBuilder`):
   - Formats payload according to backend `POST /api/v1/results/packages/ingest` contract.
4. **Result Vault Storage** (`ResultVaultRepository`):
   - Stores finalized result in SQLite `finalized_results` table.
   - Preserves revision chain (`result_revisions`) when edits occur post-finalization.
5. **Sync Queue Enqueuing** (`SyncQueueEngine`):
   - Generates deterministic idempotency key (`tenant:exam:student:revision:device`).
   - Places item into `result_sync_queue`.
