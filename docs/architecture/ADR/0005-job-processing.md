# ADR 0005: PostgreSQL-Backed Background Job Processing

## Context
The platform needs to execute long-running asynchronous tasks (generating exam packages, compiling PDF reports, exporting CSVs, sending bulk emails) without blocking HTTP response threads. 

## Decision
We will implement a **PostgreSQL-backed Job Queue** using SQLx (`UPDATE ... FOR UPDATE SKIP LOCKED`).
- A `background_jobs` table will track job state, retries, and errors.
- Async worker tasks spawned by the Rust backend will poll this table.
- A generic Job interface will serialize payloads using JSONB.

## Consequences
- **Positive:** Zero additional infrastructure dependencies (no Redis, no RabbitMQ, no Kafka). Extremely reliable, transactional enqueueing (a job can be committed in the same transaction as a domain mutation).
- **Negative:** Polling introduces slight latency compared to push-based brokers. High job throughput might cause database bloat (requires periodic cleanup of completed jobs).

## Alternatives Considered
1. **Redis / BullMQ:** Discarded to minimize infrastructure moving parts during the early phases of the enterprise rollout.
2. **RabbitMQ:** Discarded due to operational overhead. PostgreSQL is robust enough for our expected job volume (<100 jobs/sec).
