from __future__ import annotations

from decimal import Decimal

import pytest

from pricing_agent.snapshot import (
    SnapshotParseError,
    controls,
    estimated_total,
    find_controls,
    parse_aria_snapshot,
    product_cards,
    rename_boxes,
    render,
)


def _value(nodes, role, name):
    found = find_controls(nodes, role, name)
    assert len(found) == 1, f"{role} {name!r}: {found}"
    return found[0]


def test_reads_every_configured_control(configured_yaml):
    nodes = parse_aria_snapshot(configured_yaml)
    assert _value(nodes, "spinbutton", "Number of instances*").value == "2"
    assert _value(nodes, "spinbutton", "Total instance usage time*").value == "1460"
    assert _value(nodes, "combobox", "Machine type").value == "n4-standard-8"
    assert _value(nodes, "combobox", "Region").value == "Dammam (me-central2)"
    assert (
        _value(nodes, "combobox", "Operating System / Software").value
        == "Paid: Windows Server"
    )
    assert _value(nodes, "spinbutton", "Boot disk size (GiB) tooltip").value == "200"
    assert _value(nodes, "radio", "Regular").checked
    assert _value(nodes, "radio", "Hyperdisk Balanced").checked
    assert not _value(nodes, "radio", "Spot (Preemptible VM)").checked


def test_estimated_total_and_group_names(configured_yaml, two_groups_yaml):
    assert estimated_total(parse_aria_snapshot(configured_yaml)) == Decimal("1435.98")
    two = parse_aria_snapshot(two_groups_yaml)
    assert [(b.name, b.value) for b in rename_boxes(two)] == [
        ("Rename web-servers", "web-servers"),
        ("Rename db", "db"),
    ]
    assert estimated_total(two) == Decimal("182.63")


def test_product_cards_from_catalog_dialog(dialog_yaml):
    cards = product_cards(parse_aria_snapshot(dialog_yaml))
    assert {"Compute Engine", "Cloud SQL", "Cloud Storage", "BigQuery"} <= set(cards)


def test_render_drops_page_chrome_but_keeps_every_form_control(configured_yaml):
    nodes = parse_aria_snapshot(configured_yaml)
    text = render(nodes)
    assert "banner" not in text and "contentinfo" not in text
    assert 'button "tooltip"' not in text and "Increment" not in text
    # Site header search and footer language picker are chrome, not the form.
    assert 'textbox "Search"' not in text and "English" not in text
    form = [
        c
        for c in controls(nodes)
        if c.name not in ("Search",) and "English" not in c.name
    ]
    assert len(form) > 15
    for control in form:
        if control.role != "slider":
            assert f'{control.role} "{control.name}"' in text
    assert len(text.splitlines()) < len(configured_yaml.splitlines()) / 3


def test_duplicate_controls_are_numbered_in_page_order():
    nodes = parse_aria_snapshot(
        '- spinbutton "Amount of data tooltip": "1"\n'
        '- combobox "Unit": TiB\n'
        '- spinbutton "Amount of data tooltip": "0"\n'
        '- combobox "Unit": PiB\n'
        '- combobox "Region": Iowa (us-central1)\n'
    )
    text = render(nodes)
    assert 'combobox "Unit" [#1]: TiB' in text and 'combobox "Unit" [#2]: PiB' in text
    assert 'spinbutton "Amount of data tooltip" [#2]: 0' in text
    assert 'combobox "Region": Iowa' in text  # unique names stay unnumbered


def test_yaml_scalars_stay_strings_and_unknown_shapes_survive():
    nodes = parse_aria_snapshot(
        '- combobox "Answer": No\n'
        '- switch "Flag" [checked]\n'
        '- button "Say \\"hi\\""\n'
        "- weird key with no role shape: x\n"
    )
    assert nodes[0].value == "No"  # not coerced to False
    assert nodes[1].checked
    assert nodes[2].name == 'Say "hi"'
    assert nodes[3].role == "unknown"


def test_invalid_yaml_raises():
    with pytest.raises(SnapshotParseError):
        parse_aria_snapshot("- [unclosed")
