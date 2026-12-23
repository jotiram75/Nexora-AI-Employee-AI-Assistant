import json
import sys
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "rag-backend"))

from core.confidential_guard import ConfidentialDataBlockedError, enforce_external_ai_policy
from core.embeddings import (
    IncompatibleEmbeddingError,
    compute_embedding_record,
    cosine_similarity_checked,
)
from core.llm_provider import LLMProvider
from core.redis_streams import RedisStreamConsumer, enqueue_workflow_job
from core.storage import StorageConfigError, SupabaseStorageClient, SupabaseStorageConfig


class _FakeRedisStream:
    """Lightweight in-memory Redis Streams double for testing consumer groups, retries, idempotency, and DLQ."""

    def __init__(self):
        self.streams: dict[str, list[tuple[str, dict[str, str]]]] = {}
        self.kv: dict[str, str] = {}
        self.acked: list[tuple[str, str, str]] = []
        self._seq = 0

    def xgroup_create(self, stream, group, id="0", mkstream=False):
        if mkstream and stream not in self.streams:
            self.streams[stream] = []

    def xadd(self, stream, fields, maxlen=None, approximate=True):
        self._seq += 1
        sid = f"{self._seq}-0"
        self.streams.setdefault(stream, []).append((sid, {k: str(v) for k, v in fields.items()}))
        return sid

    def get(self, key):
        return self.kv.get(key)

    def set(self, key, value, ex=None, nx=False):
        if nx and key in self.kv:
            return False
        self.kv[key] = str(value)
        return True

    def xack(self, stream, group, stream_id):
        self.acked.append((stream, group, stream_id))
        return 1


@pytest.mark.anyio
async def test_gemini_primary_uses_header_key_and_groq_fallback(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("LLM_MODEL", "gemini-2.5-flash")
    monkeypatch.setenv("LLM_API_KEY", "gem-test-key")
    monkeypatch.setenv("LLM_FALLBACK_PROVIDER", "groq")
    monkeypatch.setenv("LLM_FALLBACK_MODEL", "llama-3.3-70b-versatile")
    monkeypatch.setenv("LLM_FALLBACK_API_KEY", "groq-test-key")

    provider = LLMProvider()
    calls = []

    async def fake_post(self, url, headers=None, json=None, **kwargs):
        calls.append((url, headers, json))
        resp = MagicMock()
        if "generativelanguage.googleapis.com" in url:
            resp.raise_for_status.side_effect = RuntimeError("429 rate limited")
            return resp
        resp.raise_for_status.return_value = None
        resp.json.return_value = {
            "choices": [{"message": {"content": "Groq fallback response", "tool_calls": []}}]
        }
        return resp

    with patch("httpx.AsyncClient.post", new=fake_post):
        out = await provider.chat([{"role": "user", "content": "Summarize my tasks"}])

    assert out["text"] == "Groq fallback response"
    assert len(calls) == 2
    assert "key=" not in calls[0][0]
    assert calls[0][1]["x-goog-api-key"] == "gem-test-key"
    assert "api.groq.com" in calls[1][0]


@pytest.mark.anyio
async def test_confidential_data_blocked_for_external_llm_unless_authorized(monkeypatch):
    monkeypatch.setenv("ALLOW_EXTERNAL_CONFIDENTIAL_DATA", "false")
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("LLM_API_KEY", "gem-test-key")

    provider = LLMProvider()
    with pytest.raises(ConfidentialDataBlockedError):
        await provider.chat([{"role": "user", "content": "CONFIDENTIAL: Employee SSN 123-45-6789"}])

    # Local ollama must remain permitted
    enforce_external_ai_policy("ollama", [{"role": "user", "content": "CONFIDENTIAL: SSN 123-45-6789"}])

    # Explicit authorization permits external call
    enforce_external_ai_policy(
        "gemini",
        [{"role": "user", "content": "CONFIDENTIAL: SSN 123-45-6789"}],
        explicitly_authorized=True,
    )


def test_versioned_embeddings_and_incompatibility_guard(monkeypatch):
    monkeypatch.setenv("ENABLE_ONNX_EMBEDDINGS", "false")
    monkeypatch.setenv("EMBEDDING_BACKEND", "trigram")

    rec1 = compute_embedding_record("Quarterly engineering roadmap")
    rec2 = compute_embedding_record("Quarterly engineering roadmap")
    assert len(rec1.vector) == 384
    assert rec1.model == "trigram-v1"
    assert rec1.version == "trigram-v1:384"
    assert cosine_similarity_checked(rec1.vector, rec1.version, rec2.vector, rec2.version) > 0.99

    with pytest.raises(IncompatibleEmbeddingError):
        cosine_similarity_checked(rec1.vector, rec1.version, rec2.vector, "BAAI/bge-small-en-v1.5:onnx:384")


@pytest.mark.anyio
async def test_redis_stream_consumer_idempotency_retries_and_dlq():
    fake_redis = _FakeRedisStream()
    res = enqueue_workflow_job(fake_redis, {"workflow_id": 10, "user_id": 1, "prompt_or_steps": "hi"}, idempotency_key="job-1")
    assert res["status"] == "enqueued"
    assert res["idempotency_key"] == "job-1"

    consumer = RedisStreamConsumer(fake_redis, consumer_name="test-worker", max_retries=2)
    executed = []

    async def ok_handler(payload):
        executed.append(payload["workflow_id"])

    sid, fields = fake_redis.streams[consumer.stream][0]
    assert await consumer.process_entry(sid, fields, ok_handler) == "acked"
    assert await consumer.process_entry(sid, fields, ok_handler) == "duplicate_skipped"
    assert executed == [10]

    # Retry then DLQ
    res2 = enqueue_workflow_job(fake_redis, {"workflow_id": 20, "user_id": 1}, idempotency_key="job-2")
    assert res2["idempotency_key"] == "job-2"

    async def failing_handler(_payload):
        raise RuntimeError("transient outage")

    sid2, fields2 = fake_redis.streams[consumer.stream][1]
    assert await consumer.process_entry(sid2, fields2, failing_handler) == "retried"
    sid3, fields3 = fake_redis.streams[consumer.stream][2]
    assert await consumer.process_entry(sid3, fields3, failing_handler) == "dlq"
    assert len(fake_redis.streams[consumer.dlq_stream]) == 1


@pytest.mark.anyio
async def test_supabase_private_storage_client():
    unconfigured = SupabaseStorageClient(SupabaseStorageConfig(url="", service_role_key="", bucket="employee-documents"))
    with pytest.raises(StorageConfigError):
        await unconfigured.upload_private_document("user-1/doc.pdf", b"pdf-bytes")

    client = SupabaseStorageClient(
        SupabaseStorageConfig(
            url="https://demo.supabase.co",
            service_role_key="service-role-test",
            bucket="employee-documents",
        )
    )

    async def fake_post(self, url, headers=None, content=None, json=None, **kwargs):
        resp = MagicMock()
        resp.raise_for_status.return_value = None
        if "/sign/" in url:
            resp.json.return_value = {"signedURL": "/object/sign/employee-documents/user-1/doc.pdf?token=abc"}
        return resp

    with patch("httpx.AsyncClient.post", new=fake_post):
        uploaded = await client.upload_private_document("user-1/doc.pdf", b"hello", "text/plain")
        signed = await client.create_signed_url("user-1/doc.pdf", expires_in=120)

    assert uploaded["object_key"] == "user-1/doc.pdf"
    assert signed.startswith("https://demo.supabase.co/storage/v1/object/sign/")


def test_cloud_infra_configs_and_manual_gating():
    compose_cloud = (ROOT / "compose.cloud.yaml").read_text(encoding="utf-8")
    render_yaml = (ROOT / "render.yaml").read_text(encoding="utf-8")
    caddyfile = (ROOT / "infra/caddy/Caddyfile").read_text(encoding="utf-8")
    deploy_wf = (ROOT / ".github/workflows/deploy-cloud.yml").read_text(encoding="utf-8")

    assert "--maxmemory-policy" in compose_cloud and "noeviction" in compose_cloud
    assert "--appendonly" in compose_cloud
    assert "ENABLE_ONNX_EMBEDDINGS" in render_yaml and 'value: "false"' in render_yaml
    assert "flush_interval -1" in caddyfile
    assert "workflow_dispatch:" in deploy_wf
    on_block = deploy_wf.split("\njobs:", 1)[0]
    assert "\n  push:" not in on_block
    assert "APPROVE_CLOUD_DEPLOY" in deploy_wf
