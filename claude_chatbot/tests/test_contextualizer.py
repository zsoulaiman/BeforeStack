"""WS2.3 — contextual chunk preprocessing tests (offline; LLM call faked)."""

from __future__ import annotations

from graphrag.contextualizer import (
    Contextualizer,
    build_context_prompt,
    compose,
    contextual_chunking_enabled,
    strip_context,
)


class _FakeBlock:
    def __init__(self, text):
        self.text = text


class _FakeResp:
    def __init__(self, text):
        self.content = [_FakeBlock(text)]


class _FakeMessages:
    def create(self, **kwargs):
        return _FakeResp("This chunk is about GCS storage classes.")


class _FakeClient:
    def __init__(self):
        self.messages = _FakeMessages()


def test_flag_default_off(monkeypatch):
    monkeypatch.delenv("RETRIEVAL_CONTEXTUAL", raising=False)
    assert contextual_chunking_enabled() is False
    monkeypatch.setenv("RETRIEVAL_CONTEXTUAL", "1")
    assert contextual_chunking_enabled() is True


def test_build_prompt_contains_document_and_chunk():
    prompt = build_context_prompt("FULL DOC TEXT", "THE CHUNK")
    assert "FULL DOC TEXT" in prompt
    assert "THE CHUNK" in prompt


def test_strip_context_is_idempotent():
    raw = "Nearline is for monthly access."
    blocked = compose("about storage classes", raw)
    assert strip_context(blocked) == raw
    assert strip_context(raw) == raw  # nothing to strip
    assert strip_context(strip_context(blocked)) == raw


def test_contextualize_disabled_returns_raw(monkeypatch):
    monkeypatch.delenv("RETRIEVAL_CONTEXTUAL", raising=False)
    c = Contextualizer(client=_FakeClient(), model="m")
    assert c.contextualize("doc", "raw chunk") == "raw chunk"


def test_contextualize_prepends_block(monkeypatch):
    monkeypatch.setenv("RETRIEVAL_CONTEXTUAL", "1")
    c = Contextualizer(client=_FakeClient(), model="m")
    out = c.contextualize("Full GCS doc...", "Nearline is for monthly access.")
    assert out.startswith("<context>")
    assert "This chunk is about GCS storage classes." in out
    assert "Nearline is for monthly access." in out


def test_contextualize_is_idempotent(monkeypatch):
    monkeypatch.setenv("RETRIEVAL_CONTEXTUAL", "1")
    c = Contextualizer(client=_FakeClient(), model="m")
    once = c.contextualize("doc", "raw chunk")
    twice = c.contextualize("doc", once)  # feed already-contextualized text back in
    assert twice.count("<context>") == 1
    assert once == twice


def test_contextualize_without_client_returns_raw(monkeypatch):
    monkeypatch.setenv("RETRIEVAL_CONTEXTUAL", "1")

    class _NoClient(Contextualizer):
        @property
        def client(self):
            return None

    assert _NoClient(model="m").contextualize("doc", "raw chunk") == "raw chunk"
