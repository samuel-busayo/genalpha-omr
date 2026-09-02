# GENALPHA OMR MOBILE — OFFLINE & APP RESTART RECOVERY REPORT

---

## 1. Offline Execution Reliability
GenAlpha OMR Mobile operates as a true offline-first examination marking platform.
- **Offline Operations Supported**:
  - Authentication (via stored session tokens)
  - Package viewing and student search
  - Marking session start, pause, resume, and completion
  - Camera scanning and simulated frame quality analysis
  - Computer vision recognition and answer scoring
  - Answer review, manual correction, and question voiding
  - Result finalization and SHA-256 vault storage
  - Sync queue management

---

## 2. Recovery Matrix Across Interruption Scenarios

| Interruption Scenario | System Behavior & Recovery Action |
| :--- | :--- |
| Network disconnect during package download | `DownloadManager` saves partial chunk state; allows clean retry when reconnected. |
| Force-close during marking session | `ResumeManager` restores exact session state, question index, and timer upon relaunch. |
| Camera app backgrounded | `CameraPermissionService` releases camera hardware; unmounts view without crash. |
| Process crash during vision analysis | `CheckpointWorkflow` preserves last valid attempt in `scan_checkpoints`. |
| Power failure during result finalization | Finalization wrapped in SQLite transaction; aborts cleanly without partial records. |
| Server 500 error during result sync | `RetryPolicy` schedules exponential backoff retry; queue item marked `retrying`. |
| Server 409 duplicate result detection | `SyncEngine` treats duplicate as valid idempotent acknowledgement; marks item `synced`. |
