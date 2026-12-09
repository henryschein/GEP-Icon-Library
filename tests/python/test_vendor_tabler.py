"""Tabler cleanup: redraw from the 24 grid onto the 110 pictograph grid without changing the shapes."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "python"))
from vendor_tabler import OFFSET, SCALE, clean_svg, transform_path  # noqa: E402

UPSTREAM = (b'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" '
            b'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" '
            b'class="icon icon-tabler"><path stroke="none" d="M0 0h24v24H0z" fill="none" />'
            b'<path d="M5 12l-2 0l9 -9" /></svg>')


def test_maps_tabler_content_box_onto_pictograph_margins():
    assert 2 * SCALE + OFFSET == pytest.approx(14) and 22 * SCALE + OFFSET == pytest.approx(96)


def test_absolute_points_shift_relative_points_only_scale():
    assert transform_path("M2 2L22 22") == "M14 14L96 96"
    assert transform_path("M2 2l20 20") == "M14 14l82 82"
    assert transform_path("H22V2h-20") == "H96V14h-82"


def test_arcs_scale_radii_and_keep_rotation_and_flags():
    assert transform_path("M2 12a10 10 0 1 0 20 0") == "M14 55a41 41 0 1 0 82 0"
    assert transform_path("M2 12a10 10 45 0110 10") == "M14 55a41 41 45 0 1 41 41"   # packed flags


def test_implicit_commands_and_leading_relative_moveto():
    assert transform_path("m1 1 2 2") == "m9.9 9.9 8.2 8.2"     # first pair absolute, then relative lineto
    assert transform_path("M1 1 2 2") == "M9.9 9.9 14 14"
    assert transform_path("M1-2.5.5.5") == "M9.9-4.45 7.85 7.85"  # numbers packed without separators


def test_clean_svg_output_and_idempotence():
    out = clean_svg(UPSTREAM).decode()
    assert 'viewBox="0 0 110 110"' in out and 'stroke-width="1.5"' in out
    assert "class=" not in out and "width=" not in out.replace("stroke-width", "") and "M0 0h24v24H0z" not in out
    assert '<path d="M26.3 55l-8.2 0l36.9-36.9"/>' in out
    assert clean_svg(out.encode()).decode() == out


def test_rejects_unexpected_content():
    with pytest.raises(ValueError):
        clean_svg(b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle r="1"/></svg>')
    with pytest.raises(ValueError):
        clean_svg(b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M1 1"/></svg>')
