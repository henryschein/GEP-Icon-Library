#!/usr/bin/env python3
"""Vendor a pinned release of Tabler Icons (https://github.com/tabler/tabler-icons, MIT) into svg/tabler/.

  python python/vendor_tabler.py                 # re-vendor the version in third-party/tabler-icons/source.json
  python python/vendor_tabler.py --version 3.57.0
  python python/vendor_tabler.py --clean-only    # re-clean the files already in svg/tabler/, no download

Downloads the npm package @tabler/icons, verifies npm's published sha512 integrity, and writes:
  svg/tabler/tabler-<name>.svg          outline icons, cleaned (see clean_svg)
  svg/tabler/tabler-<name>-filled.svg   filled icons, cleaned
  third-party/tabler-icons/LICENSE      upstream MIT license (must ship with the icons)
  third-party/tabler-icons/tags.json    upstream search tags, keyed by public id
  third-party/tabler-icons/source.json  version, tarball URL and integrity hash
The normal build then validates and normalizes these like any other asset.
"""
from __future__ import annotations

import argparse
from xml.etree import ElementTree as ET
import base64
import hashlib
import io
import json
import re
import sys
import tarfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "svg" / "tabler"
META = ROOT / "third-party" / "tabler-icons"
REGISTRY = "https://registry.npmjs.org/@tabler/icons/"
NAME_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")

SVG_NS = "http://www.w3.org/2000/svg"
STROKE_WIDTH = "1.5"   # GEP line weight, as in the pictographs; upstream Tabler ships 2

# Redraw onto the pictograph grid. Pictographs are 110x110 and their artwork typically spans 14 to 96;
# Tabler draws within 2 to 22 of a 24 grid. Mapping 2 -> 14 and 22 -> 96 gives the same size and margins.
SOURCE_BOX = "0 0 24 24"
TARGET_BOX = "0 0 110 110"
SCALE = (96 - 14) / (22 - 2)       # 4.1
OFFSET = 14 - 2 * SCALE            # 5.8

# Path data: commands, and numbers in any form the SVG grammar allows ("1.5", ".5", "-.5e-3", "1.2.3")
PATH_TOKEN = re.compile(r"[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")
ARC_FLAG = re.compile(r"[\s,]*([01])")
PARAMS = {"m": 2, "l": 2, "h": 1, "v": 1, "c": 6, "s": 4, "q": 4, "t": 2, "a": 7, "z": 0}


def fmt(n: float) -> str:
    t = f"{n:.3f}".rstrip("0").rstrip(".")
    if t in ("-0", ""):
        return "0"
    return t.replace("0.", ".", 1) if t.startswith(("0.", "-0.")) else t   # ".5", "-.5": shorter, still valid


def transform_path(d: str) -> str:
    """Scale path data by SCALE and shift absolute coordinates by OFFSET.

    Relative coordinates are only scaled. In arcs, the radii are scaled and the rotation and the two
    flags are left alone (flags are read one digit at a time, since "011" can mean three values).
    """
    out, i, cmd = [], 0, None
    while i < len(d):
        if d[i] in " ,\t\r\n":
            i += 1
            continue
        m = PATH_TOKEN.match(d, i)
        if not m:
            raise ValueError(f"unreadable path data near {d[i:i + 12]!r}")
        tok = m.group(0)
        if tok.isalpha():
            cmd = tok
            out.append(tok)
            i = m.end()
            if cmd in "Zz":
                continue
            continue
        if cmd is None or cmd in "Zz":
            raise ValueError("number without a command")
        # One full parameter set for the current command (commands repeat implicitly).
        kind = cmd.lower()
        # A leading "m" is absolute: SVG reads the first moveto's coordinates from the origin.
        rel = cmd.islower() and not (kind == "m" and len(out) == 1)
        vals = []
        for k in range(PARAMS[kind]):
            if kind == "a" and k in (3, 4):
                fm = ARC_FLAG.match(d, i)
                if not fm:
                    raise ValueError("bad arc flag")
                vals.append(fm.group(1))
                i = fm.end()
                continue
            while i < len(d) and d[i] in " ,\t\r\n":
                i += 1
            nm = PATH_TOKEN.match(d, i)
            if not nm or nm.group(0).isalpha():
                raise ValueError(f"missing parameter for {cmd}")
            v = float(nm.group(0))
            i = nm.end()
            if kind == "a" and k == 2:            # x-axis rotation
                vals.append(fmt(v))
            elif kind == "a" and k in (0, 1):     # radii
                vals.append(fmt(v * SCALE))
            else:
                vals.append(fmt(v * SCALE + (0 if rel else OFFSET)))
        group = join_numbers(vals)
        if not out[-1].isalpha() and not group.startswith("-"):
            group = " " + group                 # implicit repeat: keep the groups apart
        out.append(group)
        if kind == "m":
            cmd = "l" if cmd == "m" else "L"     # extra pairs after a moveto are linetos, same case
    return "".join(out)


def join_numbers(vals: list[str]) -> str:
    """Join numbers with the fewest separators: none before a minus sign, a space otherwise."""
    text = vals[0]
    for v in vals[1:]:
        text += v if v.startswith("-") else " " + v
    return text

# Presentation attributes kept on the root <svg>, in this order. width, height and class are dropped:
# size and color come from the hs-icon classes.
ROOT_ATTRS = ("viewBox", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin")
BOUNDING_BOX = "M0 0h24v24H0z"   # Tabler's invisible 24x24 frame path, drawn with stroke="none"


def clean_svg(raw: bytes) -> bytes:
    """Return a Tabler icon as a compact, consistent SVG.

    Drops width, height and class, removes the invisible bounding-box path, redraws the paths from the
    24 grid onto the 110 pictograph grid (see SCALE), sets the stroke width to STROKE_WIDTH and writes
    one line with no namespace prefixes. Files already on the 110 grid are only normalized, so cleaning
    twice gives the same result.
    Raises ValueError if the file is not a single <svg> of <path> elements, so a format change upstream
    is noticed rather than mangled.
    """
    root = ET.fromstring(raw)
    if root.tag != f"{{{SVG_NS}}}svg":
        raise ValueError("root is not <svg>")
    attrs = {k: root.get(k) for k in ROOT_ATTRS if root.get(k) is not None}
    rescale = attrs.get("viewBox") == SOURCE_BOX
    if not rescale and attrs.get("viewBox") != TARGET_BOX:
        raise ValueError(f"unexpected viewBox {attrs.get('viewBox')!r}")
    attrs["viewBox"] = TARGET_BOX
    if "stroke-width" in attrs:
        attrs["stroke-width"] = STROKE_WIDTH
    paths = []
    for el in root:
        if el.tag != f"{{{SVG_NS}}}path":
            raise ValueError(f"unexpected element <{el.tag.split('}')[-1]}>")
        if el.get("d") == BOUNDING_BOX and el.get("stroke") == "none":
            continue
        if el.get("stroke-width") is not None:
            el.set("stroke-width", STROKE_WIDTH)
        if rescale:
            el.set("d", transform_path(el.get("d", "")))
        paths.append(el)
    if not paths:
        raise ValueError("no drawable paths")

    def attr_text(items):
        return "".join(f' {k}="{escape_attr(v)}"' for k, v in items)
    out = f'<svg xmlns="{SVG_NS}"{attr_text(attrs.items())}>'
    out += "".join(f"<path{attr_text(el.attrib.items())}/>" for el in paths)
    return (out + "</svg>\n").encode("utf-8")


def escape_attr(v: str) -> str:
    return v.replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;")


def clean_folder() -> int:
    files = sorted(DEST.glob("tabler-*.svg"))
    changed = 0
    for f in files:
        raw = f.read_bytes()
        try:
            new = clean_svg(raw)
        except (ValueError, ET.ParseError) as e:
            print(f"error: {f.name}: {e}", file=sys.stderr)
            return 1
        if new != raw:
            f.write_bytes(new)
            changed += 1
    print(f"Cleaned {changed} of {len(files)} Tabler icons in {DEST} (110 grid, stroke-width {STROKE_WIDTH}).")
    return 0


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "gep-icon-library-vendor"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--version", help="Tabler Icons version (default: the pinned one, or 'latest').")
    ap.add_argument("--clean-only", action="store_true", help="Clean the files already in svg/tabler/; no download.")
    args = ap.parse_args(argv)
    if args.clean_only:
        return clean_folder()

    pinned = META / "source.json"
    version = args.version or (json.loads(pinned.read_text())["version"] if pinned.exists() else "latest")
    meta = json.loads(fetch(REGISTRY + version))
    version, tarball, integrity = meta["version"], meta["dist"]["tarball"], meta["dist"]["integrity"]
    if meta.get("license") != "MIT":
        print(f"error: unexpected license {meta.get('license')!r}; review before vendoring.", file=sys.stderr)
        return 1
    data = fetch(tarball)
    algo, b64 = integrity.split("-", 1)
    if algo != "sha512" or base64.b64encode(hashlib.sha512(data).digest()).decode() != b64:
        print("error: tarball integrity check failed.", file=sys.stderr)
        return 1

    files: dict[str, bytes] = {}
    license_text = icons_json = None
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
        for m in tar.getmembers():
            if not m.isfile():
                continue
            parts = m.name.split("/")
            if parts[1:] == ["LICENSE"]:
                license_text = tar.extractfile(m).read()
            elif parts[1:] == ["icons.json"]:
                icons_json = json.loads(tar.extractfile(m).read())
            elif len(parts) == 4 and parts[1] == "icons" and parts[2] in ("outline", "filled") \
                    and parts[3].endswith(".svg"):
                name = parts[3][:-4]
                if not NAME_RE.match(name):
                    print(f"skip (unexpected name): {parts[3]}")
                    continue
                pid = f"tabler-{name}" + ("-filled" if parts[2] == "filled" else "")
                files[f"{pid}.svg"] = tar.extractfile(m).read()
    if not files or license_text is None or icons_json is None:
        print("error: package layout not recognised.", file=sys.stderr)
        return 1

    DEST.mkdir(parents=True, exist_ok=True)
    for old in DEST.glob("tabler-*.svg"):
        old.unlink()
    for fname, content in sorted(files.items()):
        try:
            (DEST / fname).write_bytes(clean_svg(content))
        except (ValueError, ET.ParseError) as e:
            print(f"error: {fname}: {e}; the upstream format may have changed.", file=sys.stderr)
            return 1

    tags = {}
    for name, info in sorted(icons_json.items()):
        extra = [info["category"].lower()] if info.get("category") else []
        entry = {"tags": sorted(set(t for t in info.get("tags", []) if isinstance(t, str)) | set(extra)),
                 "categories": []}
        for style in info.get("styles", {}):
            pid = f"tabler-{name}" + ("-filled" if style == "filled" else "")
            if f"{pid}.svg" in files:
                tags[pid] = entry
    META.mkdir(parents=True, exist_ok=True)
    (META / "LICENSE").write_bytes(license_text)
    # One entry per line: compact, but still diff-friendly when the version is bumped.
    lines = [f"{json.dumps(k)}:{json.dumps(v, separators=(',', ':'))}" for k, v in sorted(tags.items())]
    (META / "tags.json").write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8", newline="\n")
    (META / "source.json").write_text(json.dumps({
        "package": "@tabler/icons", "version": version, "license": "MIT",
        "homepage": "https://tabler.io/icons", "repository": "https://github.com/tabler/tabler-icons",
        "tarball": tarball, "integrity": integrity,
    }, indent=2) + "\n", encoding="utf-8", newline="\n")
    outline = sum(1 for f in files if not f.endswith("-filled.svg"))
    print(f"Vendored Tabler Icons {version}: {outline} outline + {len(files) - outline} filled into {DEST}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
