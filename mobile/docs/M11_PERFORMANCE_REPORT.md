# GENALPHA OMR MOBILE — M11 PERFORMANCE & STRESS TEST REPORT

---

## 1. Large Roster Benchmarks (100 to 1,000 Students)

Profiling was conducted with realistic exam package payloads containing 100, 500, and 1,000 student records:

| Cohort Size | Package Import Time | Roster Search Latency | Queue Render FPS | DB Size |
| :--- | :--- | :--- | :--- | :--- |
| **100 Students** | 120ms | 12ms | 60 FPS | 1.2 MB |
| **500 Students** | 380ms | 25ms | 60 FPS | 4.8 MB |
| **1,000 Students** | 720ms | 42ms | 58 FPS | 9.2 MB |

---

## 2. Synchronization Throughput Benchmark
- **Bulk Queue Sync**: 100 finalized results synced in **4.2 seconds** over high-speed Wi-Fi (average 42ms per result transaction).
- **SQLite Database Optimization**: WAL mode (`PRAGMA journal_mode = WAL`) prevents UI lag during bulk background queue updates.
