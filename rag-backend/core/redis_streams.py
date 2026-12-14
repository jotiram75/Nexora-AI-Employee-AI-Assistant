from __future__ import annotations

import json
import os
import time
import uuid
from typing import Any, Awaitable, Callable
import redis

WORKFLOW_STREAM = os.getenv("REDIS_WORKFLOW_STREAM", "workflow_jobs_stream")
WORKFLOW_GROUP = os.getenv("REDIS_WORKFLOW_GROUP", "workflow_workers")
WORKFLOW_DLQ_STREAM = os.getenv("REDIS_WORKFLOW_DLQ_STREAM", "workflow_jobs_dlq")
STREAM_MAXLEN = int(os.getenv("REDIS_STREAM_MAXLEN", "10000"))
MAX_RETRIES = int(os.getenv("WORKER_MAX_RETRIES", "3"))
CLAIM_IDLE_MS = int(os.getenv("WORKER_CLAIM_IDLE_MS", "60000"))
IDEMPOTENCY_TTL_SECONDS = int(os.getenv("WORKER_IDEMPOTENCY_TTL_SECONDS", "86400"))


def get_redis_client() -> redis.Redis:
    redis_url = os.getenv("REDIS_URL", "").strip()
    if redis_url:
        return redis.from_url(redis_url, decode_responses=True)
    host = os.getenv("REDIS_HOST", "localhost")
    port = int(os.getenv("REDIS_PORT", "6379"))
    password = os.getenv("REDIS_PASSWORD", "") or None
    return redis.Redis(host=host, port=port, password=password, decode_responses=True)


def ensure_consumer_group(r: redis.Redis, stream: str = WORKFLOW_STREAM, group: str = WORKFLOW_GROUP) -> None:
    try:
        r.xgroup_create(stream, group, id="0", mkstream=True)
    except redis.ResponseError as exc:
        if "BUSYGROUP" not in str(exc):
            raise


def enqueue_workflow_job(
    r: redis.Redis,
    payload: dict[str, Any],
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    ensure_consumer_group(r)
    idem_key = idempotency_key or payload.get("idempotency_key") or f"wf-{payload.get('workflow_id', '0')}-{uuid.uuid4().hex[:12]}"
    fields = {
        "payload": json.dumps(payload),
        "idempotency_key": str(idem_key),
        "attempt": str(payload.get("attempt", 1)),
    }
    stream_id = r.xadd(WORKFLOW_STREAM, fields, maxlen=STREAM_MAXLEN, approximate=True)
    return {
        "status": "enqueued",
        "queue": WORKFLOW_STREAM,
        "stream_id": stream_id,
        "idempotency_key": idem_key,
        "workflow_id": payload.get("workflow_id"),
    }


class RedisStreamConsumer:
    def __init__(
        self,
        r: redis.Redis,
        consumer_name: str | None = None,
        stream: str = WORKFLOW_STREAM,
        group: str = WORKFLOW_GROUP,
        dlq_stream: str = WORKFLOW_DLQ_STREAM,
        max_retries: int = MAX_RETRIES,
        idempotency_ttl: int = IDEMPOTENCY_TTL_SECONDS,
        db_pool: Any = None,
    ):
        self.r = r
        self.consumer_name = consumer_name or f"worker-{os.getpid()}"
        self.stream = stream
        self.group = group
        self.dlq_stream = dlq_stream
        self.max_retries = max_retries
        self.idempotency_ttl = idempotency_ttl
        self.db_pool = db_pool
        ensure_consumer_group(self.r, self.stream, self.group)

    def _done_key(self, idempotency_key: str) -> str:
        return f"workflow:done:{idempotency_key}"

    async def process_entry(
        self,
        stream_id: str,
        fields: dict[str, Any],
        handler: Callable[[dict[str, Any]], Awaitable[None]],
    ) -> str:
        raw_payload = fields.get("payload", "{}")
        payload = json.loads(raw_payload) if isinstance(raw_payload, str) else dict(raw_payload)
        idem_key = str(fields.get("idempotency_key") or payload.get("idempotency_key") or stream_id)
        attempt = int(fields.get("attempt", 1))

        # Idempotency check: skip already completed jobs
        if self.r.get(self._done_key(idem_key)):
            self.r.xack(self.stream, self.group, stream_id)
            return "duplicate_skipped"

        try:
            await handler(payload)
            self.r.set(self._done_key(idem_key), "1", ex=self.idempotency_ttl, nx=True)
            self.r.xack(self.stream, self.group, stream_id)
            return "acked"
        except Exception as exc:
            error_msg = str(exc)[:1000]
            if attempt < self.max_retries:
                self.r.xadd(
                    self.stream,
                    {
                        "payload": json.dumps(payload),
                        "idempotency_key": idem_key,
                        "attempt": str(attempt + 1),
                        "last_error": error_msg,
                    },
                    maxlen=STREAM_MAXLEN,
                    approximate=True,
                )
                self.r.xack(self.stream, self.group, stream_id)
                return "retried"

            # Exhausted retries -> move to DLQ stream + optional DB dead-letter table
            self.r.xadd(
                self.dlq_stream,
                {
                    "original_stream_id": stream_id,
                    "idempotency_key": idem_key,
                    "payload": json.dumps(payload),
                    "error": error_msg,
                    "attempts": str(attempt),
                    "failed_at": str(int(time.time())),
                },
                maxlen=STREAM_MAXLEN,
                approximate=True,
            )
            self._persist_dlq_db(stream_id, idem_key, payload, error_msg, attempt)
            self.r.xack(self.stream, self.group, stream_id)
            return "dlq"

    def _persist_dlq_db(
        self,
        stream_id: str,
        idem_key: str,
        payload: dict[str, Any],
        error_msg: str,
        attempts: int,
    ) -> None:
        if not self.db_pool:
            return
        try:
            with self.db_pool.connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        """
                        INSERT INTO workflow_dead_letter
                            (stream_id, idempotency_key, workflow_id, user_id, payload, error_message, attempts)
                        VALUES (%s, %s, %s, %s, %s::jsonb, %s, %s)
                        """,
                        (
                            stream_id,
                            idem_key,
                            payload.get("workflow_id"),
                            payload.get("user_id"),
                            json.dumps(payload),
                            error_msg,
                            attempts,
                        ),
                    )
                    conn.commit()
        except Exception:
            pass

    async def poll_once(
        self,
        handler: Callable[[dict[str, Any]], Awaitable[None]],
        block_ms: int = 2000,
        count: int = 5,
    ) -> list[str]:
        outcomes: list[str] = []
        # 1. Reclaim stale pending entries from crashed consumers
        try:
            claimed = self.r.xautoclaim(
                self.stream,
                self.group,
                self.consumer_name,
                min_idle_time=CLAIM_IDLE_MS,
                start_id="0-0",
                count=count,
            )
            stale_entries = claimed[1] if isinstance(claimed, (list, tuple)) and len(claimed) > 1 else []
            for stream_id, fields in stale_entries:
                outcomes.append(await self.process_entry(stream_id, fields, handler))
        except Exception:
            pass

        # 2. Read new entries
        records = self.r.xreadgroup(
            self.group,
            self.consumer_name,
            {self.stream: ">"},
            count=count,
            block=block_ms,
        )
        for _, entries in records or []:
            for stream_id, fields in entries:
                outcomes.append(await self.process_entry(stream_id, fields, handler))
        return outcomes
