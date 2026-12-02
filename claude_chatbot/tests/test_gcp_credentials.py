"""WS0.2 — GCP credential resolution tests (offline, no real credentials)."""

from __future__ import annotations

from config.gcp_credentials import env_is_local, get_storage_client


def test_env_is_local_detection(monkeypatch):
    monkeypatch.delenv("ENVIRONMENT", raising=False)
    monkeypatch.setenv("ENV", "local")
    assert env_is_local() is True
    monkeypatch.setenv("ENV", "production")
    assert env_is_local() is False
    monkeypatch.delenv("ENV", raising=False)
    assert env_is_local() is False


def test_non_local_without_creds_refuses_local_key(monkeypatch, tmp_path):
    # A key file exists and is pointed to, but ENV is NOT local -> it must be
    # ignored (no key read off disk in non-local environments).
    key = tmp_path / "sa.json"
    key.write_text('{"type": "service_account"}', encoding="utf-8")
    monkeypatch.delenv("ENV", raising=False)
    monkeypatch.delenv("ENVIRONMENT", raising=False)
    monkeypatch.delenv("GCP_SA_SECRET_NAME", raising=False)
    monkeypatch.setenv("GOOGLE_APPLICATION_CREDENTIALS", str(key))
    # Must not raise; with no ADC in the test env it resolves to None.
    assert get_storage_client() is None


def test_resolution_never_raises(monkeypatch):
    monkeypatch.delenv("GCP_SA_SECRET_NAME", raising=False)
    # Smoke: resolution must never raise regardless of environment.
    get_storage_client()
