#!/usr/bin/env python3
"""Maintainer tool: bring Figma pictograph exports into svg/pictographs/ in the library's format.

  python python/import_figma.py new-icons/ --plan build/figma-plan.json            # analyse only
  python python/import_figma.py new-icons/ --plan build/figma-plan.json --visual   # + visual duplicate check
  python python/import_figma.py --apply build/figma-plan.json                      # write the "add" items

Inputs are .zip files or folders of Figma exports laid out like
"Pictograph/110px/<Category>/<Name>.svg" or "Pictograph Product/110px/<Category>/<Name>.svg".

Cleaning applied to each export (each change is listed in the plan):
  * Removes a full-artboard white background rectangle (Figma frame fill).
  * Near-black ink colors (e.g. #363636) become currentColor so the icon follows hs-* color classes.
  * Stroke widths of 1.4–2 are set to 1.5, the library standard. Other widths are left alone and flagged.
  * Anything else (white knockouts, grey tones, filled outlines) is kept as drawn and flagged for review.
Every cleaned file must then pass the normal validation in python/build.py.

Duplicate detection: an export is "existing" when its name matches an existing pictograph id, or
(with --visual and Node + Chrome/Edge available) when its rendering closely matches an existing one.
"""
from __future__ import annotations

import argparse
import io
import json
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gep_icons import svgsafe  # noqa: E402
from gep_icons.build import REPO_ROOT, load_config  # noqa: E402

CATEGORY_SLUGS = {
    "product categories": "Product-Categories", "hs cares": "HS-Cares",
    "team schein values": "Team-Schein-Values", "service first": "Service-First",
}
STROKE_STANDARD = "1.5"
STROKE_NORMALIZE = {"1.4", "1.44949", "2", "1.5"}
# Calibrated on this library: every pair at >= 0.985 was the same artwork; 0.85-0.985 mixed real
# duplicates with genuine variants (e.g. £/€/$ versions), so those need a person's decision.
VISUAL_SAME = 0.985
VISUAL_MAYBE = 0.85


def slug(text: str) -> str:
    text = text.replace("&", " ")
    return re.sub(r"[^A-Za-z0-9]+", "-", text).strip("-")


def norm_key(text: str) -> str:
    words = re.findall(r"[a-z0-9]+", text.lower().replace("&", " "))
    words = [w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w for w in words]
    return "".join(words)


def read_inputs(paths: list[Path]) -> list[tuple[str, bytes]]:
    out = []
    for p in paths:
        if p.is_dir():
            for f in sorted(p.rglob("*")):
                if f.suffix.lower() == ".zip":
                    out += read_inputs([f])
                elif f.suffix.lower() == ".svg":
                    out.append((f.relative_to(p).as_posix(), f.read_bytes()))
        elif p.suffix.lower() == ".zip":
            with zipfile.ZipFile(p) as z:
                for info in z.infolist():
                    name = info.filename.replace("\\", "/")
                    if info.is_dir() or not name.lower().endswith(".svg"):
                        continue
                    if name.startswith("/") or ".." in name.split("/") or info.file_size > 2_000_000:
                        continue  # never trust archive paths/sizes
                    out.append((f"{p.name}/{name}", z.read(info)))
        elif p.suffix.lower() == ".svg":
            out.append((p.name, p.read_bytes()))
    return out


def classify_path(rel: str) -> tuple[str, str] | None:
    parts = rel.split("/")
    if len(parts) >= 4 and re.match(r"^\d+px$", parts[-3]):
        return parts[-2], parts[-1][:-4]
    m = re.match(r"^HS_[A-Za-z]+_[A-Z]{2}_Pictograph(?:-Product)?_([^_]+)_(.+)\.svg$", parts[-1])
    if m:
        return m.group(1).replace("-", " "), m.group(2).replace("-", " ")
    return None


def luminance(hexv: str) -> float:
    h = hexv.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def clean(raw: bytes) -> tuple[bytes | None, list[str], list[str], dict]:
    """Return (cleaned svg bytes, changes, review notes, facts)."""
    res = svgsafe.AssetResult(path="", folder="pictographs", filename="x.svg")
    root = svgsafe.safe_parse(raw, res)
    if root is None:
        return None, [], [f.message for f in res.findings], {}
    changes, review = [], []
    vb = svgsafe.parse_viewbox(root.get("viewBox")) or (0, 0, 0, 0)
    # 1. Figma frame background
    def drop_background(parent):
        for el in list(parent):
            name = svgsafe.local(el.tag)
            if name in ("defs", "clipPath", "mask", "pattern", "symbol", "marker"):
                continue  # a white rect there defines a clip/mask region, not a background
            w, h = svgsafe.parse_length(el.get("width")), svgsafe.parse_length(el.get("height"))
            if name == "rect" and (el.get("fill") or "").lower() in ("white", "#fff", "#ffffff") \
                    and not el.get("stroke") and float(el.get("x", 0) or 0) <= vb[0] \
                    and float(el.get("y", 0) or 0) <= vb[1] and w and h and w >= vb[2] and h >= vb[3]:
                parent.remove(el)
                changes.append("removed the white artboard background")
            elif name == "g":
                drop_background(el)
    drop_background(root)
    # 2./3. colors and stroke widths
    stroked = filled = False
    whites = others = 0
    widths = set()
    for el in root.iter():
        name = svgsafe.local(el.tag)
        for prop in ("fill", "stroke", "stop-color"):
            v = el.get(prop)
            if not v or v.lower() in ("none", "currentcolor"):
                continue
            hx = svgsafe.normalize_hex(v)
            if hx and luminance(hx) < 0.3:
                el.set(prop, "currentColor")
            elif hx == "#ffffff":
                whites += 1
            else:
                others += 1
            if name in svgsafe.DRAWABLE:
                stroked |= prop == "stroke"
                filled |= prop == "fill"
        sw = el.get("stroke-width")
        if sw is not None:
            if sw in STROKE_NORMALIZE and sw != STROKE_STANDARD:
                widths.add(sw)
                el.set("stroke-width", STROKE_STANDARD)
            elif sw != STROKE_STANDARD:
                review.append(f"unusual stroke-width {sw} kept as drawn")
    changes.append("ink color → currentColor")
    if widths:
        changes.append(f"stroke-width {', '.join(sorted(widths))} → {STROKE_STANDARD}")
    if whites:
        review.append(f"{whites} white shape(s) kept (knockouts show as white on colored backgrounds)")
    if others:
        review.append(f"{others} grey/colored value(s) kept as drawn")
    if filled and not stroked:
        review.append("filled outlines (no strokes): line weight scales with size instead of staying 1.5 px")
    elif filled and stroked:
        review.append("mix of strokes and filled outlines")
    out = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    return out, changes, review, {"stroked": stroked, "filled": filled}


def visual_matches(items: list[dict], existing_dir: Path) -> dict | None:
    node = shutil.which("node")
    script = REPO_ROOT / "tools" / "visual-match.mjs"
    if not node or not script.exists():
        print("visual check skipped: node or tools/visual-match.mjs not available")
        return None
    def ink(svg: bytes) -> str:  # render ink in black regardless of currentColor
        return svg.decode("utf-8")
    existing = [{"key": p.stem.split("_", 1)[1], "svg": ink(p.read_bytes())}
                for p in sorted(existing_dir.glob("pictograph_*.svg"))]
    cands = [{"key": it["source"], "svg": it["_svg"]} for it in items if it.get("_svg")]
    with tempfile.TemporaryDirectory() as td:
        inp, outp = Path(td) / "in.json", Path(td) / "out.json"
        inp.write_text(json.dumps({"existing": existing, "candidates": cands}), encoding="utf-8")
        r = subprocess.run([node, str(script), str(inp), str(outp)], capture_output=True, text=True)
        if r.returncode != 0:
            print("visual check failed:", r.stderr[-500:])
            return None
        return json.loads(outp.read_text(encoding="utf-8"))


def analyse(inputs: list[Path], use_visual: bool, decisions: dict | None = None) -> dict:
    decisions = decisions or {}
    cfg = load_config()
    conf = json.loads((REPO_ROOT / "dist" / f"{cfg['sprite_name']}-config.json").read_text(encoding="utf-8"))
    existing_ids = [i["id"] for i in conf["icons"] if i["type"] == "pictograph"]
    # Also count anything already in svg/pictographs (e.g. added since the last dist refresh).
    src_dir = REPO_ROOT / "svg" / "pictographs"
    existing_ids = sorted(set(existing_ids) | {p.stem.split("_", 1)[1] for p in src_dir.glob("pictograph_*.svg")})
    by_key: dict[str, list[str]] = {}
    for e in existing_ids:
        by_key.setdefault(norm_key(e.partition("_")[2]), []).append(e)
        by_key.setdefault(norm_key(e), []).append(e)
    lower_ids = {e.lower() for e in existing_ids}

    items = []
    for rel, raw in read_inputs(inputs):
        cls = classify_path(rel)
        item = {"source": rel}
        items.append(item)
        if not cls:
            item.update(action="skip", reason="unrecognised file layout")
            continue
        category, name = cls
        cat_slug = CATEGORY_SLUGS.get(category.lower(), slug(category))
        item["id"] = f"{cat_slug}_{slug(name)}"
        cleaned, changes, review, facts = clean(raw)
        if cleaned is None:
            item.update(action="skip", reason="; ".join(review))
            continue
        item.update(changes=changes, review=review, **facts)
        item["_svg"] = cleaned.decode("utf-8")
        hits = by_key.get(norm_key(name)) or by_key.get(norm_key(f"{category} {name}"))
        if item["id"].lower() in lower_ids:
            hits = [item["id"]]
        if hits:
            item.update(action="existing", match=hits, reason="name matches an existing pictograph")
        else:
            item["action"] = "add"

    if use_visual:
        vm = visual_matches(items, src_dir)
        if vm:
            by_src = {m["key"]: m["best"] for m in vm["vsExisting"]}
            dup_src = {m["key"]: m["best"] for m in vm["vsCand"]}
            for it in items:
                best = by_src.get(it["source"])
                if best:
                    it["visual"] = best[:2]
                if it.get("action") == "add" and best and best[0]["score"] >= VISUAL_SAME:
                    it.update(action="existing", match=[best[0]["key"]],
                              reason=f"looks the same as {best[0]['key']} ({best[0]['score']:.0%})")
                elif it.get("action") == "add" and best and best[0]["score"] >= VISUAL_MAYBE:
                    it.update(action="review", match=[best[0]["key"]],
                              reason=f"similar to {best[0]['key']} ({best[0]['score']:.1%}); needs a decision")
            # Duplicates inside the export itself: keep the first, skip later look-alikes/same ids.
            kept: dict[str, dict] = {}
            for it in items:
                if it.get("action") != "add":
                    continue
                twin = next((k for k in kept.values() if k["id"].lower() == it["id"].lower()), None)
                if not twin:
                    for o in dup_src.get(it["source"], []):  # only near-identical renderings
                        if o["score"] >= VISUAL_SAME and o["key"] in kept:
                            twin = kept[o["key"]]
                            break
                if twin:
                    it.update(action="duplicate", match=[twin["id"]],
                              reason=f"same as another export ({twin['source']})")
                else:
                    kept[it["source"]] = it
    # Recorded human decisions win over automatic matching.
    for it in items:
        d = decisions.get(it.get("id"))
        if d and it.get("action") in ("add", "review", "existing", "duplicate"):
            it.update(action=d["action"], reason=f"decision: {d.get('note', '')}".strip())
            if d.get("rename"):
                it["original_id"], it["id"] = it["id"], d["rename"]
            if d.get("match"):
                it["match"] = [d["match"]]
    if not use_visual:
        seen = set()
        for it in items:
            if it.get("action") == "add":
                if it["id"].lower() in seen:
                    it.update(action="duplicate", reason="same id as another export")
                seen.add(it["id"].lower())
    return {"items": items}


def apply(plan_path: Path) -> int:
    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    dest = REPO_ROOT / "svg" / "pictographs"
    n = 0
    for it in plan["items"]:
        if it.get("action") != "add":
            continue
        target = dest / f"pictograph_{it['id']}.svg"
        if target.exists():
            print(f"exists, not overwritten: {target.name}")
            continue
        target.write_text(it["_svg"], encoding="utf-8", newline="\n")
        n += 1
    print(f"Added {n} file(s) to {dest}. Run python/build.py to validate.")
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("inputs", nargs="*", type=Path)
    ap.add_argument("--plan", type=Path, help="Where to write the analysis (JSON).")
    ap.add_argument("--visual", action="store_true", help="Also compare renderings (needs Node + Chrome/Edge).")
    ap.add_argument("--decisions", type=Path, help="JSON of reviewed decisions (see docs/figma-import-decisions.json).")
    ap.add_argument("--apply", type=Path, help="Write the 'add' items from a plan into svg/pictographs/.")
    args = ap.parse_args(argv)
    if args.apply:
        return apply(args.apply)
    if not args.inputs or not args.plan:
        ap.error("give input zips/folders and --plan")
    decisions = json.loads(args.decisions.read_text(encoding="utf-8"))["decisions"] if args.decisions else {}
    plan = analyse(args.inputs, args.visual, decisions)
    args.plan.parent.mkdir(parents=True, exist_ok=True)
    args.plan.write_text(json.dumps(plan, indent=1, ensure_ascii=False), encoding="utf-8")
    from collections import Counter
    print(Counter(it.get("action") for it in plan["items"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
