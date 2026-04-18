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
    _pool = AsyncConnectionPool(
        conninfo=settings.database_url,
        min_size=1,
        max_size=5,
        open=False,
    )
    await _pool.open()
    logger.info("PGMQ queue pool opened")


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
