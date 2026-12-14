import sys
from pathlib import Path
from unittest.mock import AsyncMock, patch
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from connectors.google_suite import (
    CalendarConnector,
    ContactsConnector,
    DocsConnector,
    DriveConnector,
    GmailConnector,
    SheetsConnector,
    TasksConnector,
)
from connectors.third_party import (
    GitHubConnector,
    JiraConnector,
    NotionConnector,
    SlackConnector,
    TeamsConnector,
    TrelloConnector,
    ZoomConnector,
)
from core.models import CallContext, RiskLevel
from core.policy_engine import PolicyEngine
from core.tool_registry import ToolRegistry


def _ctx() -> CallContext:
    async def _tok(provider: str) -> str:
        return f"mock-token-{provider}"

    return CallContext(user_id=1, request_id="req-1", get_access_token=_tok)


@pytest.mark.anyio
async def test_google_connectors_request_shape_and_error_mapping():
    ctx = _ctx()
    with patch("connectors.google_suite._google_request", new_callable=AsyncMock) as mock_req:
        mock_req.return_value = (200, {"messages": [{"id": "m1"}]})
        res = await GmailConnector().execute("gmail.search", {"query": "urgent"}, ctx)
        assert res.ok is True
        assert mock_req.call_args[0][0] == "GET"

        mock_req.return_value = (200, {"items": []})
        res = await CalendarConnector().execute("calendar.list_events", {}, ctx)
        assert res.ok is True

        mock_req.return_value = (200, {"files": []})
        res = await DriveConnector().execute("drive.search", {"query": "Q3"}, ctx)
        assert res.ok is True

        mock_req.return_value = (200, {"documentId": "d1", "title": "Spec"})
        res = await DocsConnector().execute("docs.create", {"title": "Spec"}, ctx)
        assert res.ok is True

        mock_req.return_value = (200, {"values": [["A1"]]})
        res = await SheetsConnector().execute("sheets.read_range", {"spreadsheet_id": "s1", "range": "A1:B2"}, ctx)
        assert res.ok is True

        mock_req.return_value = (200, {"items": []})
        res = await TasksConnector().execute("tasks.list", {}, ctx)
        assert res.ok is True

        mock_req.return_value = (200, {"results": []})
        res = await ContactsConnector().execute("contacts.search", {"query": "Ravi"}, ctx)
        assert res.ok is True

        # Verify error mapping for 401, 403, 404, 429, 500
        for code, expected_retryable in [(401, False), (403, False), (404, False), (429, True), (500, True)]:
            mock_req.return_value = (code, {"error": {"message": f"HTTP {code}"}})
            err_res = await GmailConnector().execute("gmail.search", {"query": "x"}, ctx)
            assert err_res.ok is False
            assert err_res.error["code"] == code
            assert err_res.error["retryable"] is expected_retryable


@pytest.mark.anyio
async def test_third_party_connectors_request_shape():
    ctx = _ctx()
    with patch("connectors.third_party._rest_call", new_callable=AsyncMock) as mock_rest:
        mock_rest.return_value = (200, {"ok": True, "channels": []})
        assert (await SlackConnector().execute("slack.list_channels", {}, ctx)).ok is True

        mock_rest.return_value = (200, {"issues": []})
        assert (await JiraConnector().execute("jira.search_issues", {"jql": "assignee=currentUser()"}, ctx)).ok is True

        mock_rest.return_value = (200, [])
        assert (await GitHubConnector().execute("github.list_prs", {"repo": "org/repo"}, ctx)).ok is True

        mock_rest.return_value = (200, {"results": []})
        assert (await NotionConnector().execute("notion.search", {"query": "roadmap"}, ctx)).ok is True

        mock_rest.return_value = (200, [])
        assert (await TrelloConnector().execute("trello.list_boards", {}, ctx)).ok is True

        mock_rest.return_value = (200, {"value": []})
        assert (await TeamsConnector().execute("teams.list_channels", {"team_id": "t1"}, ctx)).ok is True

        mock_rest.return_value = (200, {"meetings": []})
        assert (await ZoomConnector().execute("zoom.list_meetings", {}, ctx)).ok is True


@pytest.mark.anyio
async def test_mcp_client_discovery_and_execution():
    from connectors.mcp_client import MCPClient, MCPConnector

    client = MCPClient()

    class FakeResp:
        def __init__(self, payload):
            self._payload = payload

        def raise_for_status(self):
            return None

        def json(self):
            return self._payload

    async def fake_post(self, url, headers=None, json=None):
        method = json.get("method")
        if method == "initialize":
            return FakeResp({"jsonrpc": "2.0", "id": 1, "result": {"protocolVersion": "2024-11-05"}})
        if method == "tools/list":
            return FakeResp({"jsonrpc": "2.0", "id": 2, "result": {"tools": [{"name": "ping", "description": "Ping MCP"}]}})
        if method == "tools/call":
            return FakeResp({"jsonrpc": "2.0", "id": 3, "result": {"pong": True}})
        return FakeResp({})

    with patch("httpx.AsyncClient.post", new=fake_post):
        tools = await client.list_tools("https://mcp.example.com/rpc", "demo")
        assert len(tools) == 1
        assert tools[0].name == "mcp.demo.ping"

        conn = MCPConnector(client, {"demo": "https://mcp.example.com/rpc"})
        res = await conn.execute("mcp.demo.ping", {}, _ctx())
        assert res.ok is True
        assert res.data["pong"] is True


def test_policy_engine_sensitive_and_bulk_delete_blocked():
    registry = ToolRegistry()
    policy = PolicyEngine(strict_write_confirm=False)

    assert policy.classify(registry.get("gmail.send"), {"to": ["a@b.com"], "subject": "s", "body": "b"}) == RiskLevel.SENSITIVE
    assert policy.classify(registry.get("drive.share"), {"file_id": "f1", "email": "a@b.com", "role": "reader"}) == RiskLevel.SENSITIVE
    assert policy.classify(registry.get("gmail.trash"), {"message_id": "m1"}) == RiskLevel.SENSITIVE
    assert policy.classify(registry.get("calendar.delete_event"), {"event_id": "e1"}) == RiskLevel.SENSITIVE
    assert policy.classify(registry.get("drive.delete"), {"file_id": "f1"}) == RiskLevel.SENSITIVE

    # Bulk delete -> BLOCKED
    assert policy.classify(registry.get("gmail.trash"), {"ids": ["1", "2", "3", "4", "5", "6"]}) == RiskLevel.BLOCKED
    assert policy.classify(registry.get("drive.delete"), {"all": True}) == RiskLevel.BLOCKED
