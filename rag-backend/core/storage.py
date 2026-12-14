from __future__ import annotations

import os
from dataclasses import dataclass
import httpx


class StorageConfigError(RuntimeError):
    """Raised when Supabase private storage is requested without required configuration."""


@dataclass(frozen=True)
class SupabaseStorageConfig:
    url: str
    service_role_key: str
    bucket: str


class SupabaseStorageClient:
    """Private document storage client for Supabase Storage (service-role authenticated)."""

    def __init__(self, config: SupabaseStorageConfig | None = None):
        if config is None:
            config = SupabaseStorageConfig(
                url=os.getenv("SUPABASE_URL", "").rstrip("/"),
                service_role_key=os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip(),
                bucket=os.getenv("SUPABASE_STORAGE_BUCKET", "employee-documents").strip(),
            )
        self.config = config

    @property
    def is_configured(self) -> bool:
        return bool(self.config.url and self.config.service_role_key and self.config.bucket)

    def _require_config(self) -> None:
        if not self.is_configured:
            raise StorageConfigError(
                "Supabase storage is not configured. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_STORAGE_BUCKET."
            )

    def _headers(self, content_type: str | None = None) -> dict[str, str]:
        headers = {
            "Authorization": f"Bearer {self.config.service_role_key}",
            "apikey": self.config.service_role_key,
        }
        if content_type:
            headers["Content-Type"] = content_type
        return headers

    def _clean_key(self, object_key: str) -> str:
        cleaned = object_key.lstrip("/").replace("..", "")
        if not cleaned:
            raise ValueError("object_key must not be empty")
        return cleaned

    async def upload_private_document(
        self,
        object_key: str,
        content: bytes,
        content_type: str = "application/octet-stream",
    ) -> dict[str, str]:
        self._require_config()
        key = self._clean_key(object_key)
        url = f"{self.config.url}/storage/v1/object/{self.config.bucket}/{key}"
        headers = {**self._headers(content_type), "x-upsert": "true"}
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, headers=headers, content=content)
            resp.raise_for_status()
        return {"bucket": self.config.bucket, "object_key": key}

    async def create_signed_url(self, object_key: str, expires_in: int = 300) -> str:
        self._require_config()
        key = self._clean_key(object_key)
        url = f"{self.config.url}/storage/v1/object/sign/{self.config.bucket}/{key}"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                url,
                headers=self._headers("application/json"),
                json={"expiresIn": max(30, min(expires_in, 3600))},
            )
            resp.raise_for_status()
            data = resp.json()
        signed_path = data.get("signedURL") or data.get("signedUrl") or ""
        if signed_path.startswith("http"):
            return signed_path
        return f"{self.config.url}/storage/v1{signed_path}"

    async def download_private_document(self, object_key: str) -> bytes:
        self._require_config()
        key = self._clean_key(object_key)
        url = f"{self.config.url}/storage/v1/object/authenticated/{self.config.bucket}/{key}"
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(url, headers=self._headers())
            resp.raise_for_status()
            return resp.content

    async def delete_private_document(self, object_key: str) -> None:
        self._require_config()
        key = self._clean_key(object_key)
        url = f"{self.config.url}/storage/v1/object/{self.config.bucket}"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.request(
                "DELETE",
                url,
                headers=self._headers("application/json"),
                json={"prefixes": [key]},
            )
            resp.raise_for_status()
