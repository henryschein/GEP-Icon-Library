#!/usr/bin/env python3
"""Vendor a pinned release of Tabler Icons (https://github.com/tabler/tabler-icons, MIT) into svg/tabler/.

  python python/vendor_tabler.py                 # re-vendor the version in third-party/tabler-icons/source.json
  python python/vendor_tabler.py --version 3.57.0

Downloads the npm package @tabler/icons, verifies npm's published sha512 integrity, and writes:
  svg/tabler/tabler-<name>.svg          outline icons (unmodified upstream files)
  svg/tabler/tabler-<name>-filled.svg   filled icons (unmodified upstream files)
  third-party/tabler-icons/LICENSE      upstream MIT license (must ship with the icons)
  third-party/tabler-icons/tags.json    upstream search tags, keyed by public id
  third-party/tabler-icons/source.json  version, tarball URL and integrity hash
The normal build then validates and normalizes these like any other asset.
"""
from __future__ import annotations

import argparse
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


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "gep-icon-library-vendor"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--version", help="Tabler Icons version (default: the pinned one, or 'latest').")
    args = ap.parse_args(argv)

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
        (DEST / fname).write_bytes(content)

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
