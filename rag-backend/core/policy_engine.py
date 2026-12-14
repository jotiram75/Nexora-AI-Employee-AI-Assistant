from __future__ import annotations
import hashlib
import os
import re
from typing import Any
from core.models import RiskLevel, ToolManifest


SENSITIVE_REDACT_KEYS = {"body", "content", "password", "token", "access_token", "refresh_token", "secret"}


class PolicyEngine:
    def __init__(self, strict_write_confirm: bool | None = None):
        if strict_write_confirm is None:
            strict_write_confirm = os.getenv("AGENT_STRICT_WRITE_CONFIRM", "false").lower() == "true"
        self.strict_write_confirm = strict_write_confirm

    def classify(
        self,
        manifest: ToolManifest,
        args: dict[str, Any],
        untrusted_seen: bool = False,
        granted_scopes: list[str] | None = None,
    ) -> RiskLevel:
        # 1. Blocked checks: bulk deletes or public sharing
        if self._is_blocked(manifest, args, granted_scopes):
            return RiskLevel.BLOCKED

        risk = manifest.risk

        # 2. Dynamic escalation: calendar.create_event with external attendees -> SENSITIVE
        if manifest.name == "calendar.create_event" and args.get("attendees"):
            risk = RiskLevel.SENSITIVE

        # 3. Prompt-injection defense: any WRITE right after reading untrusted content -> SENSITIVE
        if risk == RiskLevel.WRITE and (untrusted_seen or self.strict_write_confirm):
            risk = RiskLevel.SENSITIVE

        return risk

    def _is_blocked(
        self,
        manifest: ToolManifest,
        args: dict[str, Any],
        granted_scopes: list[str] | None,
    ) -> bool:
        # Bulk delete protection
        if "delete" in manifest.name or "trash" in manifest.name:
            ids = args.get("ids") or args.get("message_ids") or args.get("file_ids")
            if isinstance(ids, list) and len(ids) > 5:
                return True
            if args.get("all") is True or args.get("query") == "*":
                return True

        # Public share protection
        if manifest.name == "drive.share":
            role = str(args.get("role", "")).lower()
            share_type = str(args.get("type", "")).lower()
            if share_type == "anyone" or role == "public":
                return True

        # Scope check if scopes are provided
        if granted_scopes is not None and manifest.required_scopes:
            granted_set = set(granted_scopes)
            if not any(s in granted_set for s in manifest.required_scopes):
                return True

        return False

    def build_confirmation_card(self, manifest: ToolManifest, args: dict[str, Any], step_id: str) -> dict[str, Any]:
        template = manifest.confirmation_template or f"Approve {manifest.name}?"
        prompt = template
        for k, v in args.items():
            prompt = prompt.replace("{" + str(k) + "}", str(v))
        # Clean any unreplaced placeholders
        prompt = re.sub(r"\{[a-zA-Z0-9_]+\}", "", prompt).strip()
        return {
            "step_id": step_id,
            "tool": manifest.name,
            "provider": manifest.provider,
            "description": manifest.description,
            "prompt": prompt,
            "arguments": args,
            "risk": RiskLevel.SENSITIVE.value,
        }

    def redact_arguments(self, args: dict[str, Any]) -> dict[str, Any]:
        redacted: dict[str, Any] = {}
        for k, v in args.items():
            if k.lower() in SENSITIVE_REDACT_KEYS and isinstance(v, str):
                digest = hashlib.sha256(v.encode("utf-8")).hexdigest()[:12]
                preview = v[:40] + "..." if len(v) > 40 else v
                redacted[k] = f"[REDACTED sha256:{digest} preview:{preview}]"
            else:
                redacted[k] = v
        return redacted
