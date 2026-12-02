from __future__ import annotations

from dataclasses import dataclass
from typing import List


@dataclass
class ChunkConfig:
    chunk_size: int = 1800
    chunk_overlap: int = 200


def chunk_text(text: str, cfg: ChunkConfig | None = None) -> List[str]:
    if cfg is None:
        cfg = ChunkConfig()
    t = (text or "").strip()
    if not t:
        return []

    chunks: List[str] = []
    i = 0
    n = len(t)
    while i < n:
        end = min(n, i + cfg.chunk_size)
        # try to break on a paragraph boundary
        window = t[i:end]
        cut = window.rfind("\n\n")
        if cut > 400:
            end = i + cut
        else:
            # try sentence boundary
            cut = window.rfind(". ")
            if cut > 400:
                end = i + cut + 1

        chunk = t[i:end].strip()
        if chunk:
            chunks.append(chunk)

        if end >= n:
            break
        i = max(0, end - cfg.chunk_overlap)

    return chunks
