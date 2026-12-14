"""Background worker for scheduled workflows, webhooks, and async jobs (Redis Streams + DLQ)."""
from __future__ import annotations

import asyncio
import json
import os
import time
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from core.agent_orchestrator import AgentOrchestrator
from core.llm_provider import LLMProvider
from core.policy_engine import PolicyEngine
from core.redis_streams import RedisStreamConsumer, get_redis_client
from core.tool_registry import ToolRegistry


def get_db_pool() -> ConnectionPool:
    db_url = os.getenv("RAG_DATABASE_URL", os.getenv("DATABASE_URL", "")).strip()
    if db_url:
        return ConnectionPool(conninfo=db_url, min_size=1, max_size=5, kwargs={"row_factory": dict_row})
    conninfo = (
        f"host={os.getenv('RAG_DB_HOST', 'localhost')} "
        f"port={os.getenv('RAG_DB_PORT', '5432')} "
        f"dbname={os.getenv('RAG_DB_NAME', os.getenv('POSTGRES_DB', 'employee_chatbot'))} "
        f"user={os.getenv('RAG_DB_USER', os.getenv('POSTGRES_USER', 'postgres'))} "
        f"password={os.getenv('RAG_DB_PASSWORD', os.getenv('POSTGRES_PASSWORD', ''))}"
    )
    sslmode = os.getenv("RAG_DB_SSLMODE", "").strip()
    if sslmode:
        conninfo += f" sslmode={sslmode}"
    return ConnectionPool(conninfo=conninfo, min_size=1, max_size=5, kwargs={"row_factory": dict_row})


async def process_job(orchestrator: AgentOrchestrator, job: dict) -> None:
    user_id = int(job["user_id"])
    prompt_raw = job.get("prompt_or_steps", "{}")
    try:
        parsed = json.loads(prompt_raw) if isinstance(prompt_raw, str) else prompt_raw
        prompt = parsed.get("prompt") or str(parsed)
    except Exception:
        prompt = str(prompt_raw)

    async for _ in orchestrator.run_stream(user_id=user_id, message=prompt):
        pass


async def main() -> None:
    r = get_redis_client()
    pool = get_db_pool()
    registry = ToolRegistry()
    policy = PolicyEngine()
    llm = LLMProvider()
    orchestrator = AgentOrchestrator(registry=registry, policy=policy, llm=llm, db_pool=pool)
    consumer = RedisStreamConsumer(r=r, db_pool=pool)

    print(f"Worker started (stream={consumer.stream}, group={consumer.group}, consumer={consumer.consumer_name})")
    while True:
        try:
            await consumer.poll_once(lambda job: process_job(orchestrator, job), block_ms=5000, count=5)
        except Exception as e:
            print(f"Worker loop error: {e}")
            time.sleep(2)


if __name__ == "__main__":
    asyncio.run(main())
