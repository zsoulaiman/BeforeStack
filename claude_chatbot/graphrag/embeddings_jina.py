from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional

import httpx


@dataclass
class JinaEmbeddingsClient:
    api_key: str
    api_url: str = "https://api.jina.ai/v1/embeddings"
    model: str = "jina-embeddings-v4"
    dimensions: int = 2048
    timeout_s: float = 60.0

    def _headers(self) -> dict:
        return {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}",
        }

    def _payload(self, texts: List[str], task: str) -> dict:
        return {
            "model": self.model,
            "task": task,
            "late_chunking": True,
            "dimensions": self.dimensions,
            "input": texts,
        }

    def embed_texts(self, texts: List[str], task: str) -> List[List[float]]:
        with httpx.Client(timeout=self.timeout_s) as client:
            r = client.post(
                self.api_url,
                headers=self._headers(),
                json=self._payload(texts, task=task),
            )
            r.raise_for_status()
            data = r.json()
            return [item["embedding"] for item in data.get("data", [])]

    async def aembed_texts(self, texts: List[str], task: str) -> List[List[float]]:
        async with httpx.AsyncClient(timeout=self.timeout_s) as client:
            r = await client.post(
                self.api_url,
                headers=self._headers(),
                json=self._payload(texts, task=task),
            )
            r.raise_for_status()
            data = r.json()
            return [item["embedding"] for item in data.get("data", [])]

    def embed_query(self, query: str) -> List[float]:
        return self.embed_texts([query], task="retrieval.query")[0]

    def embed_passages(self, texts: List[str]) -> List[List[float]]:
        return self.embed_texts(texts, task="retrieval.passage")


def get_jina_client_from_env() -> Optional[JinaEmbeddingsClient]:
    import os

    api_key = os.getenv("JINA_API_KEY")
    if not api_key:
        return None
    return JinaEmbeddingsClient(api_key=api_key)
