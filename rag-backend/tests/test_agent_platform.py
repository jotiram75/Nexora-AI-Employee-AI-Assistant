import sys
from pathlib import Path
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from core.embeddings import compute_embedding, cosine_similarity
from core.models import RiskLevel
from core.policy_engine import PolicyEngine
from core.tool_registry import ToolRegistry


def test_tool_registry_loads_full_catalog():
    registry = ToolRegistry()
    assert len(registry.manifests) >= 40
    assert registry.get("gmail.send") is not None
    assert registry.get("calendar.create_event") is not None
    assert registry.get("drive.share") is not None
    assert registry.get("slack.post_message") is not None
    assert registry.get("jira.create_issue") is not None
    assert registry.get("github.create_issue") is not None
    assert registry.get("notion.create_page") is not None
    assert registry.get("internal.cross_search") is not None


def test_policy_engine_risk_classification_and_prompt_injection_defense():
    registry = ToolRegistry()
    policy = PolicyEngine(strict_write_confirm=False)

    gmail_send = registry.get("gmail.send")
    assert policy.classify(gmail_send, {"to": ["a@b.com"], "subject": "hi", "body": "test"}) == RiskLevel.SENSITIVE

    # Calendar create_event is WRITE normally, SENSITIVE with external attendees
    cal_create = registry.get("calendar.create_event")
    assert policy.classify(cal_create, {"title": "Sync", "start": "x", "end": "y"}) == RiskLevel.WRITE
    assert policy.classify(cal_create, {"title": "Sync", "start": "x", "end": "y", "attendees": ["ravi@co.com"]}) == RiskLevel.SENSITIVE

    # Prompt-injection defense: WRITE escalates to SENSITIVE when untrusted_seen=True
    jira_create = registry.get("jira.create_issue")
    assert policy.classify(jira_create, {"project": "PROJ", "summary": "Bug"}, untrusted_seen=False) == RiskLevel.WRITE
    assert policy.classify(jira_create, {"project": "PROJ", "summary": "Bug"}, untrusted_seen=True) == RiskLevel.SENSITIVE

    # Blocked rules: public share & bulk delete
    drive_share = registry.get("drive.share")
    assert policy.classify(drive_share, {"file_id": "123", "type": "anyone", "role": "public"}) == RiskLevel.BLOCKED

    gmail_trash = registry.get("gmail.trash")
    assert policy.classify(gmail_trash, {"message_id": "1", "ids": ["1", "2", "3", "4", "5", "6"]}) == RiskLevel.BLOCKED


def test_policy_redacts_sensitive_arguments():
    policy = PolicyEngine()
    redacted = policy.redact_arguments({"to": ["a@b.com"], "body": "super secret email body content"})
    assert redacted["to"] == ["a@b.com"]
    assert redacted["body"].startswith("[REDACTED sha256:")


def test_embeddings_deterministic_similarity():
    v1 = compute_embedding("schedule a meeting with Ravi tomorrow at 3 PM")
    v2 = compute_embedding("schedule a meeting with Ravi tomorrow")
    v3 = compute_embedding("quarterly financial spreadsheet budget")
    assert len(v1) == 384
    assert cosine_similarity(v1, v2) > cosine_similarity(v1, v3)


@pytest.mark.anyio
async def test_undo_window_expires_after_30s():
    import time
    from core.agent_orchestrator import AgentOrchestrator
    from core.llm_provider import LLMProvider

    orch = AgentOrchestrator(ToolRegistry(), PolicyEngine(), LLMProvider(), None)
    orch.undo_registry["step-expired"] = (1, "tasks.delete", {"task_id": "t1"}, time.time() - 5.0)
    res = await orch.undo_step("step-expired")
    assert res["ok"] is False
    assert res["expired"] is True

