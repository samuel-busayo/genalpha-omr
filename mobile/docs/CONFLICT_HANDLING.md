# Conflict Engine & Resolution Architecture (Phase M9)

## Overview
The Conflict Engine handles synchronization conflicts when a local result mismatch occurs on the server (duplicate upload, revision mismatch, hash checksum mismatch).

## Conflict Lifecycle
1. **Detection**: `SyncEngine` detects checksum mismatch or backend conflict error.
2. **Persistence**: `ConflictEngine.recordConflict` creates persistent SQLite record in `result_conflicts`.
3. **Event**: Emits `RESULT_CONFLICT_DETECTED` domain event.
4. **Resolution**: UI (`app/(app)/results/conflicts.tsx`) presents side-by-side comparison of local vs server revision, offering:
   - `Keep Local Revision` -> Re-enqueues local revision for upload.
   - `Accept Server Revision` -> Marks local result as synced with server state.
   - `Requires Administrator Review` -> Flagged for portal admin.
