from __future__ import annotations

import os
import re
from typing import Any

EXTERNAL_LLM_PROVIDERS = {"gemini", "groq", "openai", "anthropic"}

_CONFIDENTIAL_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("classification_marker", re.compile(r"\b(CONFIDENTIAL|STRICTLY\s+CONFIDENTIAL|RESTRICTED|INTERNAL[_\s]ONLY|HR[_\s]CONFIDENTIAL)\b", re.IGNORECASE)),
    ("ssn", re.compile(r"\b\d{3}-\d{2}-\d{4}\b")),
    ("private_key", re.compile(r"-----BEGIN\s+(?:RSA|EC|OPENSSH|PGP|PRIVATE)\s+KEY-----")),
    ("oauth_or_api_token", re.compile(r"\b(?:ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,})\b")),
    ("compensation_pii", re.compile(r"\b(?:salary|compensation|payroll|bank_account|routing_number)\s*[:=]\s*[^\s,;]{2,}", re.IGNORECASE)),
]


class ConfidentialDataBlockedError(PermissionError):
    """Raised when confidential employee data is blocked from leaving to an external AI provider."""

    def __init__(self, categories: list[str], provider: str):
        self.categories = categories
        self.provider = provider
        super().__init__(
            f"Blocked external AI request to '{provider}': payload matched confidential data policy ({', '.join(categories)}). "
            "Set ALLOW_EXTERNAL_CONFIDENTIAL_DATA=true or explicitly authorize this request to override."
        )


def is_external_provider(provider: str) -> bool:
    return (provider or "").strip().lower() in EXTERNAL_LLM_PROVIDERS


def detect_confidential_categories(text: str) -> list[str]:
    if not text:
        return []
    matched: list[str] = []
    for name, pattern in _CONFIDENTIAL_PATTERNS:
        if pattern.search(text):
            matched.append(name)
    return matched


def enforce_external_ai_policy(
    provider: str,
    messages: list[dict[str, Any]] | str,
    explicitly_authorized: bool = False,
) -> None:
    """Block confidential employee data from external AI providers unless explicitly authorized."""
    if not is_external_provider(provider):
        return
    env_allowed = os.getenv("ALLOW_EXTERNAL_CONFIDENTIAL_DATA", "false").strip().lower() == "true"
    if env_allowed or explicitly_authorized:
        return

    if isinstance(messages, str):
        texts = [messages]
    else:
        texts = [str(m.get("content", "")) for m in messages if isinstance(m, dict)]

    categories: list[str] = []
    for t in texts:
        for cat in detect_confidential_categories(t):
            if cat not in categories:
                categories.append(cat)

    if categories:
        raise ConfidentialDataBlockedError(categories=categories, provider=provider)
