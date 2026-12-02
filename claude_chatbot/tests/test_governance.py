"""C6 — retrieval governance (ACL + PII) pure-function tests."""

from __future__ import annotations

from graphrag.governance import (
    apply_governance,
    governance_enabled,
    redact_pii,
)


def _chunk(text, *, ns=None, pii=None, cid="c"):
    md = {"chunk_id": cid, "source": "s"}
    if ns is not None:
        md["namespace"] = ns
    if pii is not None:
        md["pii"] = pii
    return {"text": text, "score": 1.0, "metadata": md}


# --- flag --------------------------------------------------------------------


def test_governance_flag(monkeypatch):
    monkeypatch.delenv("RETRIEVAL_GOVERNANCE", raising=False)
    assert governance_enabled() is False
    monkeypatch.setenv("RETRIEVAL_GOVERNANCE", "1")
    assert governance_enabled() is True


# --- PII redaction -----------------------------------------------------------


def test_redact_emails_secrets_phones():
    out = redact_pii("mail alice@example.com call 415-555-0142 key sk-ABCDEFGHIJKLMNOP12345")
    assert "[REDACTED_EMAIL]" in out
    assert "[REDACTED_PHONE]" in out
    assert "[REDACTED_SECRET]" in out
    assert "alice@example.com" not in out


def test_redact_is_noop_on_clean_text():
    clean = "Cloud Run scales container instances based on concurrency."
    assert redact_pii(clean) == clean


# --- ACL ---------------------------------------------------------------------


def test_acl_filters_to_allowed_namespaces():
    chunks = [_chunk("a", ns="runbooks", cid="1"), _chunk("b", ns="design_corpus", cid="2")]
    out = apply_governance(chunks, allowed_namespaces=["runbooks"])
    assert [c["metadata"]["chunk_id"] for c in out] == ["1"]


def test_acl_unlabeled_allowed_by_default_but_can_fail_closed():
    chunks = [_chunk("a", ns=None, cid="1"), _chunk("b", ns="runbooks", cid="2")]
    # default: unlabeled chunk is treated as public → allowed
    out = apply_governance(chunks, allowed_namespaces=["runbooks"])
    assert {c["metadata"]["chunk_id"] for c in out} == {"1", "2"}
    # fail-closed: unlabeled chunk is dropped
    strict = apply_governance(chunks, allowed_namespaces=["runbooks"], allow_unlabeled=False)
    assert [c["metadata"]["chunk_id"] for c in strict] == ["2"]


def test_no_allowed_set_keeps_all():
    chunks = [_chunk("a", ns="x"), _chunk("b", ns="y")]
    assert len(apply_governance(chunks)) == 2


# --- PII drop + redact + immutability ---------------------------------------


def test_pii_flagged_chunks_dropped():
    chunks = [_chunk("public", cid="1"), _chunk("secret stuff", pii=True, cid="2")]
    out = apply_governance(chunks)
    assert [c["metadata"]["chunk_id"] for c in out] == ["1"]


def test_pii_flag_false_is_kept():
    chunks = [_chunk("ok", pii=False, cid="1")]
    assert len(apply_governance(chunks)) == 1


def test_redaction_applied_without_mutating_input():
    chunks = [_chunk("reach me at bob@corp.io", cid="1")]
    out = apply_governance(chunks)
    assert "[REDACTED_EMAIL]" in out[0]["text"]
    # input dict untouched
    assert chunks[0]["text"] == "reach me at bob@corp.io"


def test_redact_can_be_disabled():
    chunks = [_chunk("reach me at bob@corp.io", cid="1")]
    out = apply_governance(chunks, redact=False)
    assert out[0]["text"] == "reach me at bob@corp.io"
