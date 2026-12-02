"""WS0.1 — architecture state repository tests (filesystem backend, offline)."""

from __future__ import annotations

import os

from repositories.architecture_state import (
    FilesystemArchitectureStateRepository,
    get_architecture_state_repository,
    reset_repository_cache,
)


def test_filesystem_roundtrip(tmp_path):
    repo = FilesystemArchitectureStateRepository(str(tmp_path))
    # Default state when nothing has been saved yet.
    assert repo.load("s1") == {
        "services": [],
        "connections": [],
        "description": "",
        "history": [],
    }
    arch = {
        "services": [{"id": "a"}],
        "connections": [],
        "description": "x",
        "history": [],
    }
    repo.save("s1", arch)
    loaded = repo.load("s1")
    assert loaded["services"] == [{"id": "a"}]
    assert loaded["description"] == "x"


def test_session_id_is_path_sanitised(tmp_path):
    repo = FilesystemArchitectureStateRepository(str(tmp_path))
    repo.save("a/b\\c", _empty())
    files = os.listdir(tmp_path)
    assert files, "a file should have been written"
    assert all("/" not in f and "\\" not in f for f in files)


def test_factory_defaults_to_filesystem(tmp_path, monkeypatch):
    monkeypatch.delenv("ARCHITECTURE_STATE_BACKEND", raising=False)
    reset_repository_cache()
    try:
        repo = get_architecture_state_repository(str(tmp_path))
        assert isinstance(repo, FilesystemArchitectureStateRepository)
    finally:
        reset_repository_cache()


def _empty():
    return {"services": [], "connections": [], "description": "", "history": []}
