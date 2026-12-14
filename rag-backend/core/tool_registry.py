from __future__ import annotations
import json
from pathlib import Path
from typing import Any
from core.models import RiskLevel, ToolManifest


class ToolRegistry:
    def __init__(self, manifest_path: Path | None = None):
        if manifest_path is None:
            manifest_path = Path(__file__).resolve().parent.parent / "manifests" / "catalog.json"
        self.manifest_path = manifest_path
        self.manifests: dict[str, ToolManifest] = {}
        self.mcp_manifests: dict[str, ToolManifest] = {}
        self.load_catalog()

    def load_catalog(self) -> None:
        if not self.manifest_path.exists():
            return
        items = json.loads(self.manifest_path.read_text(encoding="utf-8"))
        for item in items:
            m = ToolManifest(
                provider=item["provider"],
                name=item["name"],
                description=item["description"],
                risk=RiskLevel(item.get("risk", "READ")),
                input_schema=item.get("input_schema", {"type": "object", "properties": {}}),
                required_scopes=item.get("required_scopes", []),
                confirmation_template=item.get("confirmation_template"),
                untrusted_output=bool(item.get("untrusted_output", False)),
            )
            self.manifests[m.name] = m

    def sync_to_db(self, pool: Any) -> None:
        if not pool:
            return
        with pool.connection() as conn:
            with conn.cursor() as cur:
                for m in self.manifests.values():
                    cur.execute(
                        """
                        INSERT INTO tool_definitions (provider_key, name, description, input_schema, risk_level, enabled)
                        VALUES (%s, %s, %s, %s::jsonb, %s, TRUE)
                        ON CONFLICT (name) DO UPDATE SET
                            provider_key = EXCLUDED.provider_key,
                            description = EXCLUDED.description,
                            input_schema = EXCLUDED.input_schema,
                            risk_level = EXCLUDED.risk_level
                        """,
                        (m.provider, m.name, m.description, json.dumps(m.input_schema), m.risk.value),
                    )
                conn.commit()

    def register_mcp_tools(self, tools: list[ToolManifest]) -> None:
        for t in tools:
            self.mcp_manifests[t.name] = t

    def get(self, name: str) -> ToolManifest | None:
        return self.manifests.get(name) or self.mcp_manifests.get(name)

    def tools_for(self, user_id: int, pool: Any = None) -> list[ToolManifest]:
        connected_providers: set[str] = {"internal"}
        if pool:
            with pool.connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT provider_key FROM integration_connections WHERE user_id = %s AND status = 'CONNECTED'",
                        (user_id,),
                    )
                    for row in cur.fetchall():
                        connected_providers.add(row["provider_key"])

        result: list[ToolManifest] = []
        for m in self.manifests.values():
            if m.provider in connected_providers:
                result.append(m)
        result.extend(self.mcp_manifests.values())
        return result
