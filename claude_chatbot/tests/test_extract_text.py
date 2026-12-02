"""Regression tests for POST /api/documents/extract-text.

Covers the chat-attachment extraction flow (no LLM involved): XLSX
workbooks, plain-text passthrough, and unsupported-format errors.
"""

from __future__ import annotations

import io


def _build_xlsx() -> bytes:
    import openpyxl

    workbook = openpyxl.Workbook()
    costs = workbook.active
    costs.title = "Costs"
    costs.append(["Service", "Region", "Monthly USD"])
    costs.append(["Cloud SQL", "us-central1", 412.5])
    costs.append(["GKE", "us-central1", 1280])
    costs.append([None, None, None])  # fully-empty row must be skipped

    assets = workbook.create_sheet("Assets")
    assets.append(["Asset", "Count"])
    assets.append(["VM", 12])

    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def test_extract_text_xlsx(client):
    response = client.post(
        "/api/documents/extract-text",
        files={
            "file": (
                "report.xlsx",
                _build_xlsx(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["filename"] == "report.xlsx"
    text = body["text"]
    assert "=== SHEET: Costs ===" in text
    assert "Service | Region | Monthly USD" in text
    assert "Cloud SQL | us-central1 | 412.5" in text
    assert "=== SHEET: Assets ===" in text
    assert "VM | 12" in text
    # The empty row must not produce a blank line inside the sheet block
    assert "\n\n\n" not in text


def test_extract_text_plain_text(client):
    response = client.post(
        "/api/documents/extract-text",
        files={"file": ("notes.txt", b"hello diana", "text/plain")},
    )
    assert response.status_code == 200
    assert response.json()["text"] == "hello diana"


def test_extract_text_legacy_xls_rejected(client):
    response = client.post(
        "/api/documents/extract-text",
        files={"file": ("old.xls", b"\xd0\xcf\x11\xe0", "application/vnd.ms-excel")},
    )
    assert response.status_code == 415
    assert ".xlsx" in response.json()["detail"]


def test_extract_text_unsupported_format(client):
    response = client.post(
        "/api/documents/extract-text",
        files={"file": ("photo.png", b"\x89PNG", "image/png")},
    )
    assert response.status_code == 415
