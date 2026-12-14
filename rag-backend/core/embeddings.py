from __future__ import annotations

import hashlib
import math
import os
from dataclasses import dataclass
from functools import lru_cache
import requests

EMBEDDING_DIM = 384
DEFAULT_BGE_MODEL = "BAAI/bge-small-en-v1.5"


class IncompatibleEmbeddingError(ValueError):
    """Raised when attempting to compare or mix vectors produced by different embedding versions."""


@dataclass(frozen=True)
class EmbeddingRecord:
    vector: list[float]
    model: str
    version: str
    dim: int = EMBEDDING_DIM


def _is_onnx_enabled() -> bool:
    return os.getenv("ENABLE_ONNX_EMBEDDINGS", "false").strip().lower() == "true"


@lru_cache(maxsize=1)
def _load_onnx_runtime():
    """Lazy-load ONNX Runtime + HuggingFace tokenizers only when explicitly enabled."""
    if not _is_onnx_enabled():
        return None
    model_path = os.getenv("ONNX_MODEL_PATH", "").strip()
    tokenizer_path = os.getenv("ONNX_TOKENIZER_PATH", "").strip()
    if not model_path or not tokenizer_path or not os.path.exists(model_path) or not os.path.exists(tokenizer_path):
        return None
    try:
        import onnxruntime as ort  # type: ignore
        from tokenizers import Tokenizer  # type: ignore

        opts = ort.SessionOptions()
        opts.intra_op_num_threads = int(os.getenv("ONNX_NUM_THREADS", "2"))
        session = ort.InferenceSession(model_path, sess_options=opts, providers=["CPUExecutionProvider"])
        tokenizer = Tokenizer.from_file(tokenizer_path)
        tokenizer.enable_truncation(max_length=512)
        tokenizer.enable_padding(length=512)
        return session, tokenizer
    except Exception:
        return None


def _compute_onnx_bge(text: str) -> list[float] | None:
    loaded = _load_onnx_runtime()
    if not loaded:
        return None
    session, tokenizer = loaded
    try:
        import numpy as np  # type: ignore

        encoded = tokenizer.encode(text[:4000])
        input_ids = np.array([encoded.ids], dtype=np.int64)
        attention_mask = np.array([encoded.attention_mask], dtype=np.int64)
        inputs = {"input_ids": input_ids, "attention_mask": attention_mask}
        input_names = {inp.name for inp in session.get_inputs()}
        if "token_type_ids" in input_names:
            inputs["token_type_ids"] = np.zeros_like(input_ids, dtype=np.int64)

        outputs = session.run(None, inputs)
        token_embeddings = outputs[0]  # (1, seq_len, 384)
        mask_expanded = np.expand_dims(attention_mask, axis=-1).astype(np.float32)
        summed = np.sum(token_embeddings * mask_expanded, axis=1)
        counts = np.clip(mask_expanded.sum(axis=1), a_min=1e-9, a_max=None)
        pooled = (summed / counts)[0]
        norm = float(np.linalg.norm(pooled)) or 1.0
        return [round(float(v) / norm, 6) for v in pooled[:EMBEDDING_DIM]]
    except Exception:
        return None


def _compute_trigram_embedding(text: str) -> list[float]:
    vec = [0.0] * EMBEDDING_DIM
    normalized = " " + text.lower().strip() + " "
    for i in range(max(1, len(normalized) - 2)):
        trigram = normalized[i:i + 3]
        h = int(hashlib.md5(trigram.encode("utf-8")).hexdigest(), 16)
        idx = h % EMBEDDING_DIM
        sign = 1.0 if ((h >> 8) & 1) == 0 else -1.0
        vec[idx] += sign

    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 6) for v in vec]


def get_active_embedding_metadata() -> tuple[str, str]:
    """Return (model_name, version_tag) for the currently configured embedding backend."""
    backend = os.getenv("EMBEDDING_BACKEND", "auto").strip().lower()
    configured_model = os.getenv("EMBEDDING_MODEL", DEFAULT_BGE_MODEL).strip()
    explicit_version = os.getenv("EMBEDDING_VERSION", "").strip()

    if backend in ("auto", "onnx") and _load_onnx_runtime() is not None:
        version = explicit_version or f"{configured_model}:onnx:{EMBEDDING_DIM}"
        return configured_model, version

    ollama_url = os.getenv("OLLAMA_URL", "").rstrip("/")
    embed_model = os.getenv("OLLAMA_EMBED_MODEL", "").strip()
    if backend in ("auto", "ollama") and ollama_url and embed_model:
        version = explicit_version or f"{embed_model}:ollama:{EMBEDDING_DIM}"
        return embed_model, version

    version = explicit_version or f"trigram-v1:{EMBEDDING_DIM}"
    return "trigram-v1", version


def compute_embedding_record(text: str) -> EmbeddingRecord:
    """Compute a 384-dim embedding tagged with its exact model and version."""
    backend = os.getenv("EMBEDDING_BACKEND", "auto").strip().lower()
    configured_model = os.getenv("EMBEDDING_MODEL", DEFAULT_BGE_MODEL).strip()
    explicit_version = os.getenv("EMBEDDING_VERSION", "").strip()

    if backend in ("auto", "onnx") and _is_onnx_enabled():
        vec = _compute_onnx_bge(text)
        if vec is not None:
            return EmbeddingRecord(
                vector=vec,
                model=configured_model,
                version=explicit_version or f"{configured_model}:onnx:{EMBEDDING_DIM}",
            )

    ollama_url = os.getenv("OLLAMA_URL", "").rstrip("/")
    embed_model = os.getenv("OLLAMA_EMBED_MODEL", "").strip()
    if backend in ("auto", "ollama") and ollama_url and embed_model:
        try:
            resp = requests.post(
                f"{ollama_url}/api/embeddings",
                json={"model": embed_model, "prompt": text[:2000]},
                timeout=10,
            )
            if resp.ok:
                vec = resp.json().get("embedding", [])
                if len(vec) >= EMBEDDING_DIM:
                    return EmbeddingRecord(
                        vector=vec[:EMBEDDING_DIM],
                        model=embed_model,
                        version=explicit_version or f"{embed_model}:ollama:{EMBEDDING_DIM}",
                    )
        except Exception:
            pass

    return EmbeddingRecord(
        vector=_compute_trigram_embedding(text),
        model="trigram-v1",
        version=explicit_version or f"trigram-v1:{EMBEDDING_DIM}",
    )


def compute_embedding(text: str) -> list[float]:
    """Compute a 384-dim embedding vector (preserves legacy signature)."""
    return compute_embedding_record(text).vector


def assert_compatible_embeddings(version_a: str, version_b: str) -> None:
    if not version_a or not version_b or version_a != version_b:
        raise IncompatibleEmbeddingError(
            f"Cannot mix incompatible embedding versions: '{version_a}' vs '{version_b}'"
        )


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    return sum(x * y for x, y in zip(a, b))


def cosine_similarity_checked(
    a: list[float],
    version_a: str,
    b: list[float],
    version_b: str,
) -> float:
    assert_compatible_embeddings(version_a, version_b)
    return cosine_similarity(a, b)
