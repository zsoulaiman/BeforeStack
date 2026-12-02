"""LLM-as-judge answer scoring (gated behind ``ANTHROPIC_API_KEY``).

Phase 1/2 will score end-to-end answers against a rubric.  This module is the
single place that talks to the judge model.  When no key is present the judge
is *unavailable* and the caller skips the suite — the offline routing suite
still produces a baseline.

The judge uses the FAST tier by default (cheap, deterministic-ish at low
temperature); override with ``EVAL_JUDGE_MODEL``.
"""

from __future__ import annotations

import json
import os
import re
from typing import Optional

from config.models import model_fast


def judge_available() -> bool:
    return bool(os.getenv("ANTHROPIC_API_KEY"))


def judge_model() -> str:
    return os.getenv("EVAL_JUDGE_MODEL") or model_fast()


_RUBRIC_PROMPT = """You are a strict evaluator. Score the ASSISTANT ANSWER against the RUBRIC.

QUESTION:
{question}

ASSISTANT ANSWER:
{answer}

RUBRIC (what a correct answer must satisfy):
{rubric}

Respond with ONLY a JSON object: {{"score": <float 0..1>, "reason": "<one sentence>"}}.
A score of 1.0 means the answer fully satisfies the rubric; 0.0 means it fails entirely."""


def judge_answer(question: str, answer: str, rubric: str) -> Optional[float]:
    """Return a 0..1 quality score, or ``None`` if the judge is unavailable.

    Never raises — a judge/transport failure returns ``None`` so the eval run
    degrades to "skipped" rather than crashing CI.
    """
    if not judge_available():
        return None
    try:
        from anthropic import Anthropic

        client = Anthropic()
        resp = client.messages.create(
            model=judge_model(),
            max_tokens=256,
            messages=[
                {
                    "role": "user",
                    "content": _RUBRIC_PROMPT.format(
                        question=question, answer=answer, rubric=rubric
                    ),
                }
            ],
        )
        text = resp.content[0].text if resp and resp.content else ""
        match = re.search(r"\{[\s\S]*\}", text)
        if not match:
            return None
        score = float(json.loads(match.group(0)).get("score"))
        return max(0.0, min(1.0, score))
    except Exception:
        return None
