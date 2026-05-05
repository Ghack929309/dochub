"""
PGMQ queue helpers — thin async wrapper around pgmq SQL functions via psycopg.

Replaces Redis/ARQ for job enqueueing and consumption.
"""

import json
import logging
from dataclasses import dataclass
from datetime import datetime

from psycopg_pool import AsyncConnectionPool

from backend.config import get_settings

logger = logging.getLogger(__name__)

_pool: AsyncConnectionPool | None = None


class QueueUnavailableError(Exception):
    """Raised when the PGMQ connection pool is not initialised or unavailable."""


async def init_queue_pool() -> None:
    """Create the shared async connection pool used for queue operations."""
    global _pool
    if _pool is not None:
        return
    settings = get_settings()
    # Prefer the direct/session-mode connection for the queue pool.
    # pgmq.read_with_poll() uses internal pg_sleep() polling which is
    # incompatible with PgBouncer/Supavisor transaction-mode (port 6543).
    # The transaction-mode pooler may also remap the connecting role,
    # causing "permission denied" even when the postgres role has grants.
    conninfo = settings.direct_url or settings.database_url
    _pool = AsyncConnectionPool(
        conninfo=conninfo,
        min_size=1,
        max_size=5,
        open=False,
        kwargs={"prepare_threshold": 0},
    )
    await _pool.open()

    # Diagnose the actual connection state for permission debugging
    async with _pool.connection() as conn:
        row = await conn.execute("SELECT current_user, session_user")
        result = await row.fetchone()
        host = conninfo.split("@")[1].split("/")[0] if "@" in conninfo else "unknown"
        logger.info(
            "PGMQ pool opened (current_user=%s, session_user=%s, host=%s)",
            result[0], result[1], host,
        )

        # Check table ownership, RLS, and privileges on the actual DB
        cur = await conn.execute("""
            SELECT t.tablename, t.tableowner,
                   c.relrowsecurity AS rls_enabled,
                   has_table_privilege(current_user, 'pgmq.' || t.tablename, 'SELECT') AS can_select,
                   has_table_privilege(current_user, 'pgmq.' || t.tablename, 'UPDATE') AS can_update
              FROM pg_tables t
              JOIN pg_class c ON c.relname = t.tablename
              JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = t.schemaname
             WHERE t.schemaname = 'pgmq'
               AND t.tablename LIKE 'q_%'
        """)
        rows = await cur.fetchall()
        for r in rows:
            logger.info(
                "  pgmq.%s — owner=%s rls=%s can_select=%s can_update=%s",
                r[0], r[1], r[2], r[3], r[4],
            )


async def close_queue_pool() -> None:
    """Gracefully close the queue pool."""
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None
        logger.info("PGMQ queue pool closed")


def _get_pool() -> AsyncConnectionPool:
    if _pool is None:
        raise QueueUnavailableError(
            "Queue pool not initialised — the job queue is currently unavailable"
        )
    return _pool


# ── Data class for messages ───────────────────────────────────────────────


@dataclass
class QueueMessage:
    msg_id: int
    read_ct: int
    enqueued_at: datetime
    vt: datetime
    message: dict


def _row_to_message(row: tuple) -> QueueMessage:
    return QueueMessage(
        msg_id=row[0],
        read_ct=row[1],
        enqueued_at=row[2],
        vt=row[3],
        message=row[4] if isinstance(row[4], dict) else json.loads(row[4]),
    )


# ── Public API ────────────────────────────────────────────────────────────


async def send_job(queue_name: str, payload: dict, delay: int = 0) -> int:
    """Send a message to a PGMQ queue.  Returns the message ID."""
    pool = _get_pool()
    async with pool.connection() as conn:
        row = await conn.execute(
            "SELECT * FROM pgmq.send(%s, %s::jsonb, %s)",
            [queue_name, json.dumps(payload), delay],
        )
        result = await row.fetchone()
        return result[0]


async def read_jobs(
    queue_name: str,
    vt: int = 600,
    qty: int = 1,
    max_poll_seconds: int = 5,
    poll_interval_ms: int = 200,
) -> list[QueueMessage]:
    """Long-poll for messages.  Returns up to *qty* messages."""
    pool = _get_pool()
    async with pool.connection() as conn:
        cur = await conn.execute(
            "SELECT * FROM pgmq.read_with_poll(%s, %s, %s, %s, %s)",
            [queue_name, vt, qty, max_poll_seconds, poll_interval_ms],
        )
        rows = await cur.fetchall()
        return [_row_to_message(r) for r in rows]


async def delete_job(queue_name: str, msg_id: int) -> bool:
    """Delete a message after successful processing."""
    pool = _get_pool()
    async with pool.connection() as conn:
        cur = await conn.execute(
            "SELECT pgmq.delete(%s, %s)",
            [queue_name, msg_id],
        )
        result = await cur.fetchone()
        return bool(result and result[0])


async def archive_job(queue_name: str, msg_id: int) -> bool:
    """Archive a message (moves to archive table instead of deleting)."""
    pool = _get_pool()
    async with pool.connection() as conn:
        cur = await conn.execute(
            "SELECT pgmq.archive(%s, %s)",
            [queue_name, msg_id],
        )
        result = await cur.fetchone()
        return bool(result and result[0])


async def queue_metrics(queue_name: str) -> dict:
    """Return queue depth, oldest message age and total message count.

    Wraps `pgmq.metrics(queue_name)`. Useful for admin dashboards.
    """
    pool = _get_pool()
    async with pool.connection() as conn:
        cur = await conn.execute(
            "SELECT queue_name, queue_length, newest_msg_age_sec, oldest_msg_age_sec,"
            " total_messages, scrape_time FROM pgmq.metrics(%s)",
            [queue_name],
        )
        row = await cur.fetchone()
        if not row:
            return {"queue_name": queue_name, "queue_length": 0}
        return {
            "queue_name": row[0],
            "queue_length": int(row[1]) if row[1] is not None else 0,
            "newest_msg_age_sec": int(row[2]) if row[2] is not None else None,
            "oldest_msg_age_sec": int(row[3]) if row[3] is not None else None,
            "total_messages": int(row[4]) if row[4] is not None else 0,
        }


async def list_queue_messages(queue_name: str, limit: int = 50) -> list[dict]:
    """Read pending messages from a queue WITHOUT taking them out (no VT change).

    For admin visibility only — uses a direct SELECT against pgmq.q_<name>.
    """
    pool = _get_pool()
    table = f"pgmq.q_{queue_name}"
    async with pool.connection() as conn:
        cur = await conn.execute(
            f"SELECT msg_id, read_ct, enqueued_at, vt, message"  # noqa: S608
            f" FROM {table}"
            " WHERE vt <= NOW()"
            " ORDER BY msg_id ASC"
            " LIMIT %s",
            [limit],
        )
        rows = await cur.fetchall()
        return [
            {
                "msg_id": int(r[0]),
                "read_ct": int(r[1]),
                "enqueued_at": r[2].isoformat() if r[2] else None,
                "vt": r[3].isoformat() if r[3] else None,
                "message": r[4] if isinstance(r[4], dict) else json.loads(r[4]),
            }
            for r in rows
        ]

