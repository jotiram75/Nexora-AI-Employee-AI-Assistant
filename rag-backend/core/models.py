from __future__ import annotations
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Callable, Awaitable


class RiskLevel(str, Enum):
    READ = "READ"
    WRITE = "WRITE"
    SENSITIVE = "SENSITIVE"
    BLOCKED = "BLOCKED"


@dataclass
class ToolManifest:
    provider: str
    name: str
    description: str
    risk: RiskLevel
    input_schema: dict[str, Any]
    required_scopes: list[str] = field(default_factory=list)
    confirmation_template: str | None = None
    untrusted_output: bool = False


@dataclass
class ToolResult:
    ok: bool
    data: dict[str, Any] = field(default_factory=dict)
    summary: str = ""
    links: list[dict[str, str]] = field(default_factory=list)
    undo: dict[str, Any] | None = None
    error: dict[str, Any] | None = None


@dataclass
class CallContext:
    user_id: int
    request_id: str
    get_access_token: Callable[[str], Awaitable[str]]
    db_pool: Any = None


class Connector(ABC):
    provider_key: str
    required_scopes: list[str] = []

    @abstractmethod
    async def execute(self, tool: str, args: dict[str, Any], ctx: CallContext) -> ToolResult:
        ...

    async def health(self, ctx: CallContext) -> bool:
        return True

    def tools(self) -> list[ToolManifest]:
        return []
