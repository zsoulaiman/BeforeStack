"""Convention-based breadth for Diana's service-key canonicalization.

``_canonicalize_service_key`` powers the JSON-draft design path
(``main.py::_build_ai_draft``). With ``keep_unknown=True`` it must KEEP a
well-formed but uncatalogued service key — GCP/AWS/Azure expose far more
services than the static ``catalog/cloud_services.py`` enumerates — rather than
silently dropping it, while still rejecting malformed/garbage keys and
preserving the strict drop-unknown behaviour by default.
"""

from __future__ import annotations

from services.diana.helpers import _canonicalize_service_key

# A well-formed key that is intentionally NOT in any real cloud catalog.
_UNCATALOGUED = "cloud_quantum_zzz_test"


def test_catalogued_key_resolves():
    # A real, common GCP key still canonicalizes (exact or via the index).
    assert _canonicalize_service_key("cloud_run") is not None


def test_unknown_key_is_dropped_by_default():
    # Default behaviour (unchanged): an uncatalogued key returns None so callers
    # that rely on strict filtering keep working.
    assert _canonicalize_service_key(_UNCATALOGUED) is None


def test_keep_unknown_accepts_wellformed_uncatalogued_key():
    assert (
        _canonicalize_service_key(_UNCATALOGUED, keep_unknown=True) == _UNCATALOGUED
    )


def test_keep_unknown_normalizes_separators():
    # Display-style names (hyphens/spaces/caps) normalize to snake_case.
    assert (
        _canonicalize_service_key("Made-Up Service-Xyz", keep_unknown=True)
        == "made_up_service_xyz"
    )


def test_keep_unknown_still_rejects_garbage():
    # Leading digit / symbols / empty are not plausible service keys.
    assert _canonicalize_service_key("123-not valid!!", keep_unknown=True) is None
    assert _canonicalize_service_key("", keep_unknown=True) is None
