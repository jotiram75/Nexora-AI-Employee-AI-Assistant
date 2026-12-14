from __future__ import annotations
import json
import os
import re
from typing import Any
import httpx


from core.confidential_guard import ConfidentialDataBlockedError, enforce_external_ai_policy


class LLMProvider:
    def __init__(self):
        self.provider = os.getenv("LLM_PROVIDER", "ollama").lower()
        self.model = os.getenv("LLM_MODEL", os.getenv("OLLAMA_MODEL", "llama3.2:latest"))
        self.ollama_url = os.getenv("OLLAMA_URL", "http://localhost:11434").rstrip("/")
        self.api_key = os.getenv("LLM_API_KEY", "")
        self.fallback_provider = os.getenv("LLM_FALLBACK_PROVIDER", "").lower().strip()
        self.fallback_model = os.getenv("LLM_FALLBACK_MODEL", "").strip()
        self.fallback_api_key = os.getenv("LLM_FALLBACK_API_KEY", "").strip()

    async def chat(
        self,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None = None,
        timeout: float = 120.0,
        allow_confidential_external: bool = False,
    ) -> dict[str, Any]:
        try:
            return await self._dispatch_chat(
                self.provider, self.model, self.api_key, messages, tools, timeout, allow_confidential_external
            )
        except ConfidentialDataBlockedError:
            raise
        except Exception:
            if self.fallback_provider and self.fallback_provider != self.provider:
                fb_model = self.fallback_model or self.model
                fb_key = self.fallback_api_key or self.api_key
                return await self._dispatch_chat(
                    self.fallback_provider, fb_model, fb_key, messages, tools, timeout, allow_confidential_external
                )
            raise

    async def _dispatch_chat(
        self,
        provider: str,
        model: str,
        api_key: str,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None,
        timeout: float,
        allow_confidential_external: bool,
    ) -> dict[str, Any]:
        enforce_external_ai_policy(provider, messages, explicitly_authorized=allow_confidential_external)
        if provider == "openai":
            return await self._chat_openai_compatible(
                "https://api.openai.com/v1/chat/completions", api_key, model, messages, tools, timeout
            )
        if provider == "groq":
            return await self._chat_openai_compatible(
                "https://api.groq.com/openai/v1/chat/completions", api_key, model, messages, tools, timeout
            )
        if provider == "gemini":
            return await self._chat_gemini(messages, tools, timeout, model=model, api_key=api_key)
        if provider == "anthropic":
            return await self._chat_anthropic(messages, tools, timeout, model=model, api_key=api_key)
        return await self._chat_ollama(messages, tools, timeout, model=model)

    async def _chat_ollama(
        self,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None,
        timeout: float,
        model: str | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "model": model or self.model,
            "messages": messages,
            "stream": False,
        }
        if tools:
            payload["tools"] = [
                {
                    "type": "function",
                    "function": {
                        "name": t["name"],
                        "description": t["description"],
                        "parameters": t["input_schema"],
                    },
                }
                for t in tools
            ]

        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(f"{self.ollama_url}/api/chat", json=payload)
            resp.raise_for_status()
            data = resp.json()

        msg = data.get("message", {})
        content = msg.get("content", "") or ""
        raw_calls = msg.get("tool_calls") or []
        tool_calls = []
        for tc in raw_calls:
            fn = tc.get("function", {})
            args = fn.get("arguments", {})
            if isinstance(args, str):
                try:
                    args = json.loads(args)
                except Exception:
                    args = {}
            tool_calls.append({"name": fn.get("name", ""), "arguments": args})

        # Fallback: parse JSON tool call if model emitted JSON in text
        if not tool_calls and content.strip():
            parsed = self._extract_json_tool_calls(content)
            if parsed:
                tool_calls = parsed
                content = ""

        return {"text": content, "tool_calls": tool_calls}

    async def _chat_openai_compatible(
        self,
        endpoint: str,
        api_key: str,
        model: str,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None,
        timeout: float,
    ) -> dict[str, Any]:
        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        payload: dict[str, Any] = {"model": model, "messages": messages}
        if tools:
            payload["tools"] = [
                {
                    "type": "function",
                    "function": {
                        "name": t["name"],
                        "description": t["description"],
                        "parameters": t["input_schema"],
                    },
                }
                for t in tools
            ]
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(endpoint, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
        choice = data["choices"][0]["message"]
        tool_calls = []
        for tc in choice.get("tool_calls") or []:
            fn = tc.get("function", {})
            args = json.loads(fn.get("arguments", "{}"))
            tool_calls.append({"name": fn.get("name", ""), "arguments": args})
        return {"text": choice.get("content") or "", "tool_calls": tool_calls}

    async def _chat_gemini(
        self,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None,
        timeout: float,
        model: str | None = None,
        api_key: str | None = None,
    ) -> dict[str, Any]:
        active_model = model or self.model
        active_key = api_key if api_key is not None else self.api_key
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{active_model}:generateContent"
        headers = {"x-goog-api-key": active_key, "Content-Type": "application/json"}
        contents = [
            {"role": "user" if m["role"] in ("user", "system") else "model", "parts": [{"text": str(m.get("content", ""))}]}
            for m in messages
        ]
        payload: dict[str, Any] = {"contents": contents}
        if tools:
            payload["tools"] = [{
                "functionDeclarations": [
                    {"name": t["name"], "description": t["description"], "parameters": t["input_schema"]}
                    for t in tools
                ]
            }]
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
        parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
        text_parts = [p.get("text", "") for p in parts if "text" in p]
        tool_calls = [
            {"name": p["functionCall"]["name"], "arguments": p["functionCall"].get("args", {})}
            for p in parts if "functionCall" in p
        ]
        return {"text": "\n".join(text_parts), "tool_calls": tool_calls}

    async def _chat_anthropic(
        self,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None,
        timeout: float,
        model: str | None = None,
        api_key: str | None = None,
    ) -> dict[str, Any]:
        active_model = model or self.model
        active_key = api_key if api_key is not None else self.api_key
        headers = {
            "x-api-key": active_key,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }
        system_msg = "\n".join(m["content"] for m in messages if m["role"] == "system")
        user_msgs = [m for m in messages if m["role"] != "system"]
        payload: dict[str, Any] = {"model": active_model, "max_tokens": 2048, "system": system_msg, "messages": user_msgs}
        if tools:
            payload["tools"] = [
                {"name": t["name"], "description": t["description"], "input_schema": t["input_schema"]}
                for t in tools
            ]
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post("https://api.anthropic.com/v1/messages", headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
        blocks = data.get("content", [])
        text = "\n".join(b.get("text", "") for b in blocks if b.get("type") == "text")
        tool_calls = [
            {"name": b["name"], "arguments": b.get("input", {})}
            for b in blocks if b.get("type") == "tool_use"
        ]
        return {"text": text, "tool_calls": tool_calls}

    def _extract_json_tool_calls(self, text: str) -> list[dict[str, Any]]:
        match = re.search(r"\{.*(?:\"tool\"|\"name\"|\"function\").*\}", text, re.DOTALL)
        if not match:
            return []
        try:
            obj = json.loads(match.group(0))
            if "tool" in obj:
                return [{"name": obj["tool"], "arguments": obj.get("arguments", {})}]
            if "function" in obj and isinstance(obj["function"], dict):
                fn = obj["function"]
                return [{"name": fn.get("name", ""), "arguments": fn.get("parameters", fn.get("arguments", {}))}]
            if "name" in obj and ("parameters" in obj or "arguments" in obj):
                return [{"name": obj["name"], "arguments": obj.get("parameters", obj.get("arguments", {}))}]
        except Exception:
            pass
        return []
