## Plan: Replace Redis/ARQ with PGMQ

Remove Redis and ARQ entirely. Replace the job queue with **PGMQ** — a Postgres-native message queue already bundled in Supabase. The worker becomes a simple Python polling loop using psycopg (already a dependency). Reindex progress tracking moves from Redis sets to a Postgres table. **Zero new infrastructure, zero new Python packages.**

---

### Phase 1: Database Setup

1. **Create migration `backend/migrations/006_enable_pgmq.sql`** — `CREATE EXTENSION IF NOT EXISTS pgmq`, create queues `ingestion_jobs` and `reindex_jobs`, create `reindex_progress` table for resumable reindex tracking

### Phase 2: Queue Helper Module

2. **Create `backend/queue.py`** — thin async wrapper around PGMQ SQL functions using psycopg async pool:
   - `init_queue_pool()` / `close_queue_pool()` — pool lifecycle
   - `send_job(queue, payload)` → `SELECT pgmq.send(...)`
   - `read_jobs(queue, vt, qty, poll_seconds)` → `SELECT * FROM pgmq.read_with_poll(...)`
   - `delete_job(queue, msg_id)` / `archive_job(queue, msg_id)`

### Phase 3: Rewrite Worker (_depends on 1, 2_)

3. **Rewrite `backend/worker.py`** — replace ARQ `WorkerSettings` with an async `main()` loop that:
   - Initializes psycopg pool, polls both queues via `read_with_poll()`
   - Dispatches to `process_document()` or `reindex_all_documents()`
   - Deletes message on success; on failure, message auto-reappears after VT (600s)
   - Entry point: `python -m backend.worker` (replaces `arq backend.worker.WorkerSettings`)

### Phase 4: Refactor Job Enqueueing (_depends on 2; steps 5-7 parallel_)

4. **Refactor `backend/app.py`** — replace ARQ pool creation with `init_queue_pool()` / `close_queue_pool()`
5. **Refactor `backend/routers/jobs.py`** — replace `redis.enqueue_job()` with `await send_job("ingestion_jobs", {...})`
6. **Refactor `backend/routers/upload.py`** — remove `arq_pool` from `app.state`
7. **Refactor `backend/services/upload_service.py`** — replace `ArqRedis` type with `send_job()` import

### Phase 5: Refactor Reindex Progress (_depends on 1_)

8. **Refactor `backend/tasks/reindex.py`** — replace Redis `smembers`/`sadd`/`delete` with `reindex_progress` Postgres table queries
9. **Refactor `backend/tasks/ingest.py`** — minor: update `ctx` dict expectations (no `redis` key)

### Phase 6: Remove Redis Dependencies

10. **Update `backend/pyproject.toml`** — remove `redis>=5.0`, `arq>=0.26`
11. **Update `backend/config.py`** — remove `redis_url` field
12. **Update `backend/.env`** — remove `REDIS_URL` line

### Phase 7: Update Dev & Deploy Docs (_parallel with 6_)

13. **Update `Makefile`** — remove `dev-redis` target, update worker commands to `python -m backend.worker`
14. **Update `DEPLOY.md`** — remove Redis service from docker-compose template
15. **Update `DEPLOY_HETZNER_COOLIFY.md`** — remove Redis deployment section, add pgmq extension note

---

### Relevant files

13 modified + 2 new

### Verification

1. Run migration on Supabase → `SELECT * FROM pgmq.list_queues()` shows both queues
2. `python -m backend.worker` starts and polls successfully
3. E2E: upload doc → confirm → worker processes it via PGMQ
4. `/jobs/reindex` uses `reindex_progress` table for resume
5. `grep -r "redis\|arq\|Redis\|ARQ" backend/ --include="*.py"` returns nothing
6. `make dev` works without Redis container

### Decisions

- Direct psycopg SQL over pgmq-py package (no new deps)
- VT=600s matches current ARQ `job_timeout`
- Sequential processing initially (Tigris S3 concurrency concern)
- Reindex progress in a Postgres table (simpler than PGMQ archive for set-membership queries)
- Scope: Redis removal only — no changes to processing logic, search, or frontend

### Further Considerations

1. **Self-hosted pgmq availability**: Supabase bundles pgmq, but verify `CREATE EXTENSION pgmq` works on the Hetzner self-hosted instance. Test migration first.
2. **Worker concurrency**: Starting with sequential (1 job at a time). Can add `asyncio.Semaphore(5)` later if throughput is needed.
