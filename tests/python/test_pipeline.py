"""Tests for the asset ingestion pipeline (python/gep_icons).

Run: python -m pytest tests/python
"""
from __future__ import annotations

import json
import re
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))

from gep_icons.build import run_build, load_config, file_version  # noqa: E402
import build as build_cli  # noqa: E402

FIX = ROOT / "tests" / "fixtures"
FOLDERS = ["pictographs", "ui icons", "wireblocks", "non-scaling"]  # plus "tabler" where a test adds it


@pytest.fixture()
def workspace(tmp_path):
    """A throwaway source tree + config whose tags file lives in tmp."""
    src = tmp_path / "svg"
    for f in FOLDERS:
        (src / f).mkdir(parents=True)
    tags = tmp_path / "icon-tags.json"
    tags.write_text(json.dumps({"Fixture-Plain": {"tags": ["circle", "minus"], "categories": ["test"]}},
                               indent=2), encoding="utf-8")
    cfg = load_config()
    cfg["tags_file"] = str(tags)
    cfg_path = tmp_path / "pipeline-config.json"
    cfg_path.write_text(json.dumps(cfg), encoding="utf-8")
    return {"src": src, "cfg": cfg_path, "tags": tags, "tmp": tmp_path}


def copy_valid(ws):
    for f in FOLDERS:
        for p in (FIX / "valid" / f).glob("*.svg"):
            shutil.copy(p, ws["src"] / f / p.name)


def build(ws, **kw):
    return run_build(config_path=ws["cfg"], src_dir=ws["src"], out_dir=ws["tmp"] / "out", **kw)


def by_name(b):
    return {r.filename: r for r in b["results"]}


def symbol(sprite: bytes, sid: str) -> str:
    m = re.search(rf'<symbol id="{re.escape(sid)}".*?</symbol>', sprite.decode("utf-8"), re.S)
    assert m, f"symbol {sid} missing"
    return m.group(0)


# ---------------------------------------------------------------------------
# Valid assets reach the sprite and config
# ---------------------------------------------------------------------------

def test_valid_assets_build(workspace):
    copy_valid(workspace)
    b = build(workspace)
    r = by_name(b)
    assert not b["failed"]
    assert r["pictograph_Fixture-Plain.svg"].status == "passed"
    ids = {i["id"]: i for i in b["config"]["icons"]}
    assert ids["Fixture-Plain"]["type"] == "pictograph"
    assert ids["Fixture-No-ViewBox"]["type"] == "UI"
    assert ids["Fixture-Multicolor-Wide"]["type"] == "wireblock"
    bg = ids["HS_US_EN_Wireblock_non-scaling-stroke-2_Fixture-Multicolor-Wide"]
    assert bg["type"] == "background" and bg["path"].startswith("https://assets.henryschein.com/")
    # Cache busting: URLs used on henryschein.com carry a ?v= content hash.
    assert re.search(r"\.svg\?v=[0-9a-f]{10}$", bg["path"])
    public = b["config"]["publicSpriteUrl"]
    assert public.endswith(f"hs-icons-master.svg?v={file_version(b['sprite_bytes'])}")
    sprite = (workspace["tmp"] / "out" / "dist" / "hs-icons-master.svg").read_bytes()
    assert sprite == b["sprite_bytes"]
    assert '<symbol id="Fixture-Plain" viewBox="0 0 110 110">' in sprite.decode()
    # Backgrounds are not sprite symbols (they're loaded as CSS masks).
    assert 'non-scaling-stroke-2_Fixture' not in sprite.decode()


def test_wireblock_keeps_proportions_and_colors(workspace):
    copy_valid(workspace)
    b = build(workspace)
    r = by_name(b)["wireblock_Fixture-Multicolor-Wide.svg"]
    assert r.status == "needs_review"  # multicolor is flagged, not flattened
    assert r.view_box == "0 0 240 80"
    s = symbol(b["sprite_bytes"], "Fixture-Multicolor-Wide")
    assert 'viewBox="0 0 240 80"' in s
    assert "#0072BC" in s and "#3DB5E6" in s and "#002F6E" in s
    assert "currentColor" not in s
    # gradient id namespaced and reference updated
    assert 'id="Fixture-Multicolor-Wide--fade"' in s and "url(#Fixture-Multicolor-Wide--fade)" in s


def test_single_color_becomes_currentcolor_and_editor_junk_removed(workspace):
    copy_valid(workspace)
    b = build(workspace)
    r = by_name(b)["pictograph_Fixture-Illustrator-Black.svg"]
    assert r.status == "normalized"
    assert r.mono_color == "#000000"
    s = symbol(b["sprite_bytes"], "Fixture-Illustrator-Black")
    assert "#000" not in s and "currentColor" in s
    assert "inkscape" not in s and "data-name" not in s and "xmpmeta" not in s and "metadata" not in s
    assert 'id="' not in s.split(">", 1)[1]  # unused layer ids removed
    msgs = " ".join(f.message for f in r.findings)
    assert "DOCTYPE" in msgs and "currentColor" in msgs


def test_internal_ids_namespaced_no_collision(workspace):
    copy_valid(workspace)
    b = build(workspace)
    a = symbol(b["sprite_bytes"], "Fixture-Clip-A")
    c = symbol(b["sprite_bytes"], "Fixture-Clip-B")
    assert 'id="Fixture-Clip-A--clip0"' in a and "url(#Fixture-Clip-A--clip0)" in a
    assert 'id="Fixture-Clip-B--clip0"' in c and "url(#Fixture-Clip-B--clip0)" in c
    all_ids = re.findall(r'\sid="([^"]+)"', b["sprite_bytes"].decode())
    assert len(all_ids) == len(set(all_ids))


def test_viewbox_from_dimensions_and_root_style_preserved(workspace):
    copy_valid(workspace)
    b = build(workspace)
    r = by_name(b)
    assert r["UI_Fixture-No-ViewBox.svg"].view_box == "0 0 24 24"
    s = symbol(b["sprite_bytes"], "Fixture-Root-Style")
    # Root fill/stroke would be lost in a <symbol>; they must be carried on a group.
    assert re.search(r'<ns0:g fill="none" stroke="currentColor" stroke-width="1.5">', s)


def test_currentcolor_plus_white_knockout_is_kept_and_flagged(workspace):
    copy_valid(workspace)
    (workspace["src"] / "pictographs" / "pictograph_Knockout.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 110">'
        '<circle cx="55" cy="55" r="40" fill="currentColor"/><circle cx="55" cy="55" r="10" fill="#fff"/></svg>',
        encoding="utf-8")
    b = build(workspace)
    r = by_name(b)["pictograph_Knockout.svg"]
    assert r.status == "needs_review" and "knockouts" in r.findings[-1].message
    assert 'fill="#fff"' in symbol(b["sprite_bytes"], "Knockout")


def test_clip_path_colors_ignored_for_recolor(workspace):
    copy_valid(workspace)
    r = by_name(build(workspace))["pictograph_Fixture-Clip-A.svg"]
    assert r.status == "normalized" and r.mono_color is None  # white clip rect isn't "ink"


def enable_tabler(ws):
    cfg = json.loads(ws["cfg"].read_text(encoding="utf-8"))
    cfg["categories"]["tabler"]["enabled"] = True
    ws["cfg"].write_text(json.dumps(cfg), encoding="utf-8")


def test_vendored_library_gets_own_sprite(workspace):
    enable_tabler(workspace)   # disabled in the shipped config; the library support itself is still tested
    (workspace["src"] / "tabler").mkdir()
    shutil.copy(ROOT / "svg" / "tabler" / "tabler-search.svg", workspace["src"] / "tabler" / "tabler-search.svg")
    copy_valid(workspace)
    b = build(workspace)
    main_sprite = b["sprite_bytes"].decode()
    assert "tabler-search" not in main_sprite
    lib = (workspace["tmp"] / "out" / "dist" / "hs-icons-tabler.svg").read_text(encoding="utf-8")
    # Vendored on the 110 pictograph grid, with a 1.5 stroke that stays 1.5px at any size like pictographs.
    assert '<symbol id="tabler-search" viewBox="0 0 110 110">' in lib and "MIT License" in lib
    assert 'stroke="currentColor" stroke-linecap="round"' in lib and 'stroke-width="1.5"' in lib
    assert 'vector-effect="non-scaling-stroke"' in lib
    assert b["config"]["libraries"][0]["type"] == "tabler"
    assert (workspace["tmp"] / "out" / "licenses" / "tabler-icons.txt").exists()


def test_disabled_category_is_left_out_but_still_reserves_ids(workspace):
    cfg = json.loads(workspace["cfg"].read_text(encoding="utf-8"))
    cfg["categories"]["tabler"]["enabled"] = False
    workspace["cfg"].write_text(json.dumps(cfg), encoding="utf-8")
    (workspace["src"] / "tabler").mkdir()
    shutil.copy(ROOT / "svg" / "tabler" / "tabler-search.svg", workspace["src"] / "tabler" / "tabler-search.svg")
    copy_valid(workspace)
    b = build(workspace)
    assert not any(r.folder == "tabler" for r in b["results"])
    assert "libraries" not in b["config"] or b["config"]["libraries"] == []
    assert not (workspace["tmp"] / "out" / "dist" / "hs-icons-tabler.svg").exists()
    shutil.copy(FIX / "valid" / "pictographs" / "pictograph_Fixture-Plain.svg",
                workspace["src"] / "pictographs" / "tabler-sneaky.svg")
    r = by_name(build(workspace))["tabler-sneaky.svg"]
    assert r.status == "rejected" and "reserved" in r.findings[-1].message


def test_reserved_namespace(workspace):
    copy_valid(workspace)
    shutil.copy(FIX / "valid" / "pictographs" / "pictograph_Fixture-Plain.svg",
                workspace["src"] / "pictographs" / "tabler-sneaky.svg")
    r = by_name(build(workspace))["tabler-sneaky.svg"]
    assert r.status == "rejected" and "reserved" in r.findings[-1].message


def test_non_scaling_stroke_applied_like_before(workspace):
    copy_valid(workspace)
    b = build(workspace)
    s = symbol(b["sprite_bytes"], "Fixture-Plain")
    assert s.count('vector-effect="non-scaling-stroke"') == 2


def test_metadata_preserved_and_untagged_reported(workspace):
    copy_valid(workspace)
    before = workspace["tags"].read_bytes()
    b = build(workspace)
    assert (workspace["tmp"] / "out" / "dist" / "icon-tags.json").read_bytes() == before
    assert workspace["tags"].read_bytes() == before
    assert "Fixture-Plain" not in b["meta"]["untagged_changed"]
    assert "Fixture-Clip-A" in b["meta"]["untagged_changed"]
    assert b["meta"]["stub"]["Fixture-Clip-A"] == {"tags": [], "categories": []}


def test_invalid_tags_json_fails(workspace):
    copy_valid(workspace)
    workspace["tags"].write_text('{"Fixture-Plain": {"tags": "not-a-list"}}', encoding="utf-8")
    b = build(workspace)
    assert b["failed"] and b["meta"]["errors"]


def test_sources_are_never_modified(workspace):
    copy_valid(workspace)
    snap = {p: p.read_bytes() for p in workspace["src"].rglob("*.svg")}
    build(workspace, staging_dir=workspace["tmp"] / "staging")
    assert {p: p.read_bytes() for p in workspace["src"].rglob("*.svg")} == snap
    staged = workspace["tmp"] / "staging" / "pictographs" / "pictograph_Fixture-Illustrator-Black.svg"
    assert b"currentColor" in staged.read_bytes()


def test_deterministic(workspace):
    copy_valid(workspace)
    a = build(workspace)
    b = build(workspace)
    assert a["sprite_bytes"] == b["sprite_bytes"]
    assert a["config"] == b["config"] and a["build_id"] == b["build_id"]


# ---------------------------------------------------------------------------
# Unsafe / malformed uploads are rejected and never reach the sprite
# ---------------------------------------------------------------------------

INVALID = sorted(p.name for p in (FIX / "invalid").glob("*.svg"))


@pytest.mark.parametrize("name", INVALID)
def test_invalid_fixture_rejected(workspace, name):
    copy_valid(workspace)
    target = workspace["src"] / "pictographs" / f"pictograph_Bad-{name}"
    shutil.copy(FIX / "invalid" / name, target)
    b = build(workspace)
    r = by_name(b)[target.name]
    assert r.status == "rejected", [f.message for f in r.findings]
    assert b["failed"]
    assert all(f.message for f in r.findings if f.level == "error")
    pid = f"Bad-{name[:-4]}"
    assert f'id="{pid}"' not in b["sprite_bytes"].decode()
    assert pid not in {i["id"] for i in b["config"]["icons"]}
    # Content from the rejected file must never appear in outputs.
    assert b"alert(1)" not in b["sprite_bytes"]


def test_oversized_file_rejected(workspace):
    copy_valid(workspace)
    big = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">' + \
          '<path d="M0 0h10"/>' * 20000 + "</svg>"
    (workspace["src"] / "pictographs" / "pictograph_Huge.svg").write_text(big, encoding="utf-8")
    r = by_name(build(workspace))["pictograph_Huge.svg"]
    assert r.status == "rejected" and "KB" in r.findings[0].message


def test_too_many_elements_rejected(workspace):
    copy_valid(workspace)
    many = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">' + "<g/>" * 5000 + \
           '<path d="M0 0h1"/></svg>'
    (workspace["src"] / "pictographs" / "pictograph_Many.svg").write_text(many, encoding="utf-8")
    r = by_name(build(workspace))["pictograph_Many.svg"]
    assert r.status == "rejected" and "elements" in r.findings[-1].message


def test_duplicate_public_ids_across_folders(workspace):
    copy_valid(workspace)
    shutil.copy(FIX / "valid" / "pictographs" / "pictograph_Fixture-Plain.svg",
                workspace["src"] / "wireblocks" / "wireblock_Fixture-Plain.svg")
    b = build(workspace)
    r = by_name(b)
    for n in ("pictograph_Fixture-Plain.svg", "wireblock_Fixture-Plain.svg"):
        assert r[n].status == "rejected"
        assert any("Public id 'Fixture-Plain'" in f.message for f in r[n].findings)
    assert b["failed"]


def test_case_insensitive_id_collision(workspace):
    copy_valid(workspace)
    shutil.copy(FIX / "valid" / "pictographs" / "pictograph_Fixture-Plain.svg",
                workspace["src"] / "ui icons" / "UI_fixture-plain.svg")
    r = by_name(build(workspace))
    assert r["UI_fixture-plain.svg"].status == "rejected"
    assert any("upper/lower case" in f.message for f in r["UI_fixture-plain.svg"].findings)


def test_exact_duplicate_content_needs_review(workspace):
    copy_valid(workspace)
    shutil.copy(FIX / "valid" / "pictographs" / "pictograph_Fixture-Plain.svg",
                workspace["src"] / "pictographs" / "pictograph_Fixture-Plain-Copy.svg")
    r = by_name(build(workspace))["pictograph_Fixture-Plain-Copy.svg"]
    assert r.status == "needs_review"
    assert any("Exact duplicate" in f.message for f in r.findings)


@pytest.mark.parametrize("name,expect", [
    ("pictograph_has space.svg", "spaces or special characters"),
    ("pictograph_Logo.png", "Only .svg files"),
])
def test_bad_file_names(workspace, name, expect):
    copy_valid(workspace)
    (workspace["src"] / "pictographs" / name).write_bytes(b"x")
    r = by_name(build(workspace))[name]
    assert r.status == "rejected" and expect in r.findings[0].message


def test_wrong_folder_prefix(workspace):
    copy_valid(workspace)
    shutil.copy(FIX / "valid" / "pictographs" / "pictograph_Fixture-Plain.svg",
                workspace["src"] / "pictographs" / "wireblock_Misplaced.svg")
    r = by_name(build(workspace))["wireblock_Misplaced.svg"]
    assert r.status == "rejected" and "svg/wireblocks/" in r.findings[0].message


def test_unprefixed_file_uses_folder_type(workspace):
    copy_valid(workspace)
    shutil.copy(FIX / "valid" / "ui icons" / "UI_Fixture-Root-Style.svg",
                workspace["src"] / "ui icons" / "Checkmark.svg")
    b = build(workspace)
    assert {"id": "Checkmark", "type": "UI"}.items() <= {
        k: v for k, v in next(i for i in b["config"]["icons"] if i["id"] == "Checkmark").items()}.items()


def test_changed_files_scope(workspace):
    copy_valid(workspace)
    b = build(workspace, changed={"svg/pictographs/pictograph_Fixture-Plain.svg"})
    r = by_name(b)
    assert r["pictograph_Fixture-Plain.svg"].changed
    assert not r["pictograph_Fixture-Clip-A.svg"].changed
    assert b["meta"]["untagged_changed"] == []


def test_cli_exit_codes_and_report(workspace, tmp_path):
    copy_valid(workspace)
    out, rep = tmp_path / "site", tmp_path / "qa"
    args = ["--config", str(workspace["cfg"]), "--src", str(workspace["src"]), "--out", str(out),
            "--report-dir", str(rep), "--site", "--quiet"]
    assert build_cli.main(args) == 0
    report = json.loads((rep / "qa-report.json").read_text(encoding="utf-8"))
    assert report["result"] == "ok"
    assert {a["status"] for a in report["assets"]} <= {"passed", "normalized", "needs_review"}
    assert (rep / "summary.md").read_text(encoding="utf-8").startswith("## ✅")
    review = (rep / "review" / "index.html").read_text(encoding="utf-8")
    assert "Content-Security-Policy" in review and "<img" in review
    # Site contains only the viewer + generated data.
    names = {p.relative_to(out).as_posix().split("/")[0] for p in out.rglob("*")}
    expected = {".nojekyll", "index.html", "tag-manager.html", "dist", "script", "styles", "meta"}
    if any(c.get("enabled") is not False and c.get("license_file") for c in load_config()["categories"].values()):
        expected.add("licenses")   # third-party licenses ship only with an enabled vendored library
    assert names == expected
    page = (out / "index.html").read_text(encoding="utf-8")
    assert "?v=20260709" not in page
    # Every local script, style, icon and config link carries the site cache token.
    local = re.findall(r'(?:href|src|value)="(\./[^"]+)"', page)
    assert local and all(re.search(r"\?v=[0-9a-f]{12}$", u) for u in local), local

    shutil.copy(FIX / "invalid" / "script.svg", workspace["src"] / "pictographs" / "pictograph_Evil.svg")
    assert build_cli.main(args) == 1
    report = json.loads((rep / "qa-report.json").read_text(encoding="utf-8"))
    evil = next(a for a in report["assets"] if a["filename"] == "pictograph_Evil.svg")
    assert evil["status"] == "rejected" and "preview" not in evil
    assert not (rep / "review" / "original" / "svg__pictographs__pictograph_Evil.svg").exists()
    assert build_cli.main(["--out", str(out), "--config", str(tmp_path / "nope.json")]) == 2


# ---------------------------------------------------------------------------
# Backward compatibility with the real library
# ---------------------------------------------------------------------------

def test_real_library_backward_compatible(tmp_path):
    b = run_build(out_dir=tmp_path)
    assert not b["failed"], [(r.path, [f.message for f in r.findings]) for r in b["results"] if r.status == "rejected"]
    committed_cfg = json.loads((ROOT / "dist" / "hs-icons-master-config.json").read_text(encoding="utf-8"))
    # Every published entry (id, type, viewBox, background path) is still there, in the same relative order.
    # New assets may be added in between.
    legacy = ("id", "viewBox", "type", "path")  # newer builds may add keys (e.g. palette)
    pick = lambda e: {k: e.get(k) for k in legacy}
    committed = [pick(i) for i in committed_cfg["icons"]]
    new_entries = [pick(i) for i in b["config"]["icons"] if pick(i) in committed]
    assert new_entries == committed
    assert b["config"]["colors"] == committed_cfg["colors"]
    old = (ROOT / "dist" / "hs-icons-master.svg").read_bytes().decode("utf-8")
    new = b["sprite_bytes"].decode("utf-8")
    pat = re.compile(r'<symbol id="([^"]+)" viewBox="([^"]+)">(.*?)</symbol>', re.S)
    old_syms = {m.group(1): (m.group(2), m.group(3)) for m in pat.finditer(old)}
    new_syms = {m.group(1): (m.group(2), m.group(3)) for m in pat.finditer(new)}
    assert [k for k in new_syms if k in old_syms] == list(old_syms)

    def canon(body, sid):
        # Internal ids may be namespaced or dropped; nothing else may change.
        body = body.replace(f"{sid}--", "")
        body = re.sub(r'\s(?:id|data-name)="[^"]*"', "", body)
        return re.sub(r">\s+<", "><", body).strip()  # whitespace between elements is insignificant

    for sid, (vb, body) in old_syms.items():
        assert new_syms[sid][0] == vb, sid
        assert canon(new_syms[sid][1], sid) == canon(body, sid), sid
    # Metadata copied byte-for-byte.
    assert (tmp_path / "dist" / "icon-tags.json").read_bytes() == (ROOT / "dist" / "icon-tags.json").read_bytes()


# ---------------------------------------------------------------------------
# Search data
# ---------------------------------------------------------------------------
def _with_search_files(ws, ai_text, syn_text):
    ai, syn = ws["tmp"] / "icon-ai.json", ws["tmp"] / "search-synonyms.json"
    ai.write_text(ai_text, encoding="utf-8")
    syn.write_text(syn_text, encoding="utf-8")
    cfg = json.loads(ws["cfg"].read_text(encoding="utf-8"))
    cfg["search_files"] = {"ai": str(ai), "synonyms": str(syn)}
    ws["cfg"].write_text(json.dumps(cfg), encoding="utf-8")


def test_palette_marks_single_and_multicolor_assets(workspace):
    copy_valid(workspace)
    b = build(workspace)
    pal = {i["id"]: i.get("palette") for i in b["config"]["icons"]}
    assert pal["Fixture-Illustrator-Black"] == "mono"
    assert pal["Fixture-Multicolor-Wide"] == "multi"
    assert all(i.get("palette") is None for i in b["config"]["icons"] if i["type"] == "background")


def test_search_files_copied_and_listed(workspace):
    copy_valid(workspace)
    _with_search_files(workspace, '{"assets": {"Fixture-Plain": {"tags": ["ring"]}}}', '{"groups": [["a", "b"]]}')
    b = build(workspace)
    assert not b["failed"]
    assert b["config"]["search"] == {"ai": "./dist/icon-ai.json", "synonyms": "./dist/search-synonyms.json"}
    out = workspace["tmp"] / "out" / "dist"
    assert (out / "icon-ai.json").read_text(encoding="utf-8").startswith('{"assets"')
    assert (out / "search-synonyms.json").exists()


def test_invalid_search_file_fails(workspace):
    copy_valid(workspace)
    _with_search_files(workspace, '{"assets": ', '{"groups": []}')
    b = build(workspace)
    assert b["failed"] and any("icon-ai.json" in e for e in b["meta"]["errors"])


def test_ai_tags_apply_never_overwrites_human_tags(tmp_path, monkeypatch):
    import ai_tags
    tags = tmp_path / "icon-tags.json"
    tags.write_text(json.dumps({"A": {"tags": ["human"], "categories": ["business"]}}, indent=2), encoding="utf-8")
    monkeypatch.setattr(ai_tags, "TAGS", tags)
    ai = ai_tags.empty_ai()
    ai_tags.record(ai, "A", {"tags": ["robot"], "categories": ["business"]}, "test", ["business"])
    ai_tags.record(ai, "B", {"tags": ["New Tag", "new tag", "x"], "categories": ["business", "nope"]}, "test", ["business"])
    assert ai_tags.apply_to_tags(ai) == ["B"]
    data = json.loads(tags.read_text(encoding="utf-8"))
    assert data["A"]["tags"] == ["human"]
    assert data["B"] == {"tags": ["new tag", "x"], "categories": ["business"]}
