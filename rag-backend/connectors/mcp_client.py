from __future__ import annotations
from typing import Any
import httpx
from core.models import CallContext, Connector, RiskLevel, ToolManifest, ToolResult


class MCPClient:
    """Connects to HTTP JSON-RPC MCP servers to discover and execute tools."""

    async def list_tools(self, server_url: str, server_name: str, auth: dict[str, Any] | None = None) -> list[ToolManifest]:
        headers = {"Content-Type": "application/json"}
        if auth and auth.get("token"):
            headers["Authorization"] = f"Bearer {auth['token']}"

        async with httpx.AsyncClient(timeout=15.0) as client:
            # 1. initialize
            await client.post(
                server_url,
                headers=headers,
                json={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2024-11-05", "capabilities": {}}},
            )
            # 2. tools/list
            resp = await client.post(
                server_url,
                headers=headers,
                json={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
            )
            resp.raise_for_status()
            data = resp.json()

        tools = data.get("result", {}).get("tools", [])
        manifests: list[ToolManifest] = []
        for t in tools:
            raw_name = t.get("name", "")
            manifests.append(
                ToolManifest(
                    provider=f"mcp:{server_name}",
                    name=f"mcp.{server_name}.{raw_name}",
                    description=t.get("description", f"MCP tool {raw_name}"),
                    risk=RiskLevel.WRITE,
                    input_schema=t.get("inputSchema", {"type": "object", "properties": {}}),
                    confirmation_template=f"Run MCP tool {server_name}.{raw_name}?",
                )
            )
        return manifests

    async def call_tool(self, server_url: str, raw_tool_name: str, arguments: dict[str, Any], auth: dict[str, Any] | None = None) -> ToolResult:
        headers = {"Content-Type": "application/json"}
        if auth and auth.get("token"):
            headers["Authorization"] = f"Bearer {auth['token']}"

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                server_url,
                headers=headers,
                json={"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": raw_tool_name, "arguments": arguments}},
            )
            resp.raise_for_status()
            data = resp.json()

        if "error" in data:
            return ToolResult(ok=False, summary=f"MCP error: {data['error']}", error={"code": 500, "message": str(data["error"]), "retryable": False})
        result = data.get("result", {})
        return ToolResult(ok=True, data=result, summary=f"MCP tool {raw_tool_name} completed.")


class MCPConnector(Connector):
    provider_key = "mcp"

    def __init__(self, client: MCPClient, server_urls: dict[str, str]):
        self.client = client
        self.server_urls = server_urls  # server_name -> url

    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        # tool format: mcp.<server_name>.<raw_tool_name>
        parts = tool.split(".", 2)
        if len(parts) != 3:
            return ToolResult(ok=False, summary=f"Invalid MCP tool name: {tool}")
        _, server_name, raw_name = parts
        url = self.server_urls.get(server_name)
        if not url:
            return ToolResult(ok=False, summary=f"MCP server '{server_name}' not registered")
        return await self.client.call_tool(url, raw_name, args)
