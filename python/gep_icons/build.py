"""Deterministic, non-interactive sprite/site build with QA reporting."""
from __future__ import annotations

import copy
import hashlib
import json
import os
import re
import shutil
from collections import Counter
from pathlib import Path
from xml.etree import ElementTree as ET

from . import svgsafe
from .svgsafe import AssetResult, SVG_NS, local

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CONFIG = REPO_ROOT / "python" / "pipeline-config.json"

# Static files that make up the hosted viewer. Nothing else from the repo is published.
SITE_FILES = ["index.html", "tag-manager.html"]
SITE_DIRS = ["script", "styles", "meta"]
CACHE_TOKEN_RE = re.compile(r"\?v=\d{8}\b")


class BuildError(Exception):
    """A configuration/usage problem (exit code 2)."""


def load_config(path: Path | None = None) -> dict:
    path = Path(path or DEFAULT_CONFIG)
    try:
        cfg = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        raise BuildError(f"Can't read pipeline config {path}: {e}") from e
    for key in ("sprite_name", "source_dir", "tags_file", "categories", "limits", "colors"):
        if key not in cfg:
            raise BuildError(f"Pipeline config is missing '{key}'.")
    return cfg


def sort_key(name: str):
    # Matches the order the original generator produced on Windows (NTFS), on every OS.
    return (name.upper(), name)


# ---------------------------------------------------------------------------
# Scanning + per-file processing
# ---------------------------------------------------------------------------

def derive_public_id(result: AssetResult, cfg: dict) -> None:
    cats = cfg["categories"]
    cat = cats[result.folder]
    base = result.filename[:-4]
    prefix = cat.get("prefix")
    result.asset_type = cat["type"]
    if prefix and base.lower().startswith(prefix.lower()):
        pid = base[len(prefix):]
    else:
        for other_folder, other in sorted(cats.items()):
            op = other.get("prefix")
            if other_folder != result.folder and op and base.lower().startswith(op.lower()):
                result.add("error", f"The file name starts with '{op}', which is the naming for "
                                    f"svg/{other_folder}/, but it was added to svg/{result.folder}/. "
                                    f"Move it to svg/{other_folder}/ or rename it.")
                return
        pid = base
        if prefix:
            result.add("advisory", f"File name has no '{prefix}' prefix. That's fine: its public id will be "
                                   f"'{pid}'. Adding the prefix keeps names consistent with existing files.")
    for other_folder, other in sorted(cats.items()):
        ns = other.get("id_namespace")
        if ns and other_folder != result.folder and pid.lower().startswith(ns.lower()):
            result.add("error", f"Ids starting with '{ns}' are reserved for svg/{other_folder}/. Rename the file.")
            return
    if not pid or not svgsafe.PUBLIC_ID_RE.match(pid):
        result.add("error", f"'{pid}' can't be used as an asset id. Use only letters, numbers, hyphens, "
                            "underscores and dots.")
        return
    result.public_id = pid


def scan_sources(cfg: dict, src_dir: Path) -> list[AssetResult]:
    results: list[AssetResult] = []
    cats = cfg["categories"]
    if not src_dir.is_dir():
        raise BuildError(f"Source folder '{src_dir}' not found.")
    for folder in sorted(os.listdir(src_dir), key=sort_key):
        fpath = src_dir / folder
        rel_folder = f"{cfg['source_dir']}/{folder}"
        if folder.startswith("."):
            continue
        if fpath.is_dir() and cats.get(folder, {}).get("enabled") is False:
            continue  # kept in the repo, left out of the build ("enabled": false in the config)
        if not fpath.is_dir():
            r = AssetResult(path=f"{cfg['source_dir']}/{folder}", folder="", filename=folder)
            r.add("error", "Files must go inside one of the category folders: " +
                  ", ".join(f"svg/{c}/" for c in sorted(cats)) + ".")
            results.append(r)
            continue
        for name in sorted(os.listdir(fpath), key=sort_key):
            if name.startswith("."):
                continue  # .gitkeep, .DS_Store etc.
            r = AssetResult(path=f"{rel_folder}/{name}", folder=folder, filename=name)
            results.append(r)
            if folder not in cats:
                r.add("error", f"'svg/{folder}/' isn't a known asset folder. Use one of: " +
                      ", ".join(f"svg/{c}/" for c in sorted(cats)) + ".")
                continue
            if (fpath / name).is_dir():
                r.add("error", "Sub-folders aren't supported. Put SVG files directly in the category folder.")
                continue
            if not name.lower().endswith(".svg"):
                r.add("error", "Only .svg files can be added to the asset folders.")
                continue
            if not svgsafe.FILENAME_RE.match(name):
                suggestion = re.sub(r"[^A-Za-z0-9_.-]+", "-", name[:-4]).strip("-") + ".svg"
                r.add("error", f"The file name has spaces or special characters. Rename it, for example to "
                               f"'{suggestion}'.")
                continue
            derive_public_id(r, cfg)
            if r.status == "rejected":
                continue
            raw = (fpath / name).read_bytes()
            svgsafe.process(raw, r, cats[folder], cfg["limits"])
    return results


# ---------------------------------------------------------------------------
# Cross-file checks
# ---------------------------------------------------------------------------

def file_version(data: bytes | None) -> str:
    """Short content hash for ?v= cache busting: it changes only when the file's bytes change."""
    return hashlib.sha256(data or b"").hexdigest()[:10]


def versioned(url: str | None, data: bytes | None) -> str | None:
    """Adds ?v=<content hash> so caches (henryschein.com caches hard) fetch the new file after a change."""
    if not url:
        return url
    return f"{url}{'&' if '?' in url else '?'}v={file_version(data)}"


def content_hash(r: AssetResult) -> str:
    h = hashlib.sha256()
    h.update((r.view_box or "").encode())
    prefix = f"{r.public_id}--"
    for el in r.root.iter():
        if el is r.root:
            continue
        attrs = sorted((k, v.replace(prefix, "")) for k, v in el.attrib.items() if k != "id")
        h.update(local(el.tag).encode() + repr(attrs).encode())
    return h.hexdigest()


def similarity(a: list[int], b: list[int]) -> float:
    if not a or not b:
        return 0.0
    ca, cb = Counter(a), Counter(b)
    inter = sum((ca & cb).values())
    union = sum((ca | cb).values())
    return inter / union if union else 0.0


def cross_checks(results: list[AssetResult], cfg: dict) -> None:
    ok = [r for r in results if r.public_id]
    # 1. Public id collisions (case-insensitive) across all folders.
    by_id: dict[str, list[AssetResult]] = {}
    for r in ok:
        by_id.setdefault(r.public_id.lower(), []).append(r)
    for group in by_id.values():
        if len(group) > 1:
            for r in group:
                others = ", ".join(o.path for o in group if o is not r)
                exact = any(o.public_id == r.public_id for o in group if o is not r)
                kind = "the same" if exact else "the same (ignoring upper/lower case)"
                r.add("error", f"Public id '{r.public_id}' is {kind} as {others}. Ids must be unique "
                               "because pages reference icons by id. Rename one of the files.")

    # 2. Background naming + DAM reminder; wireblock/background pairing.
    cats = cfg["categories"]
    bg_folders = [f for f, c in cats.items() if c["type"] == "background"]
    wire_ids = {r.public_id for r in ok if r.asset_type == "wireblock"}
    bg_ids = {r.public_id for r in ok if r.asset_type == "background"}
    for r in ok:
        if r.asset_type == "background":
            pat = cats[r.folder].get("name_pattern")
            if pat and not re.match(pat, r.public_id):
                r.add("review", "Background file names must look like "
                                "'HS_US_EN_Wireblock_non-scaling-stroke-2_<wireblock name>.svg' to be linked from "
                                "a wireblock's 'Generate Background' button.")
            else:
                m = re.match(r"^HS_US_EN_Wireblock_non-scaling-stroke-2_(.+)$", r.public_id)
                if m and m.group(1) not in wire_ids:
                    r.add("advisory", f"No wireblock named '{m.group(1)}' exists, so no 'Generate Background' "
                                      "button will open this background.")
            if r.changed and r.status != "rejected":
                base = cfg.get("background_base_url", "")
                r.add("review", f"Manual step: the viewer loads backgrounds from {base}{r.filename}. Upload this "
                                "file to the asset server (DAM) too, or the preview and CSS won't work.")
        elif r.asset_type == "wireblock" and r.changed and bg_folders:
            if f"HS_US_EN_Wireblock_non-scaling-stroke-2_{r.public_id}" not in bg_ids:
                r.add("advisory", f"No matching background (svg/{bg_folders[0]}/HS_US_EN_Wireblock_non-scaling-"
                                  f"stroke-2_{r.public_id}.svg). The 'Generate Background' button will say "
                                  "'not found' until one is added.")

    # 3. Exact duplicates and similar geometry (sprite assets only).
    # Vendored third-party sets are checked for safety, but not for duplicates (upstream curates them).
    accepted = [r for r in ok if r.root is not None and r.status != "rejected" and cats[r.folder].get("in_sprite")
                and not cats[r.folder].get("vendored")]
    for r in accepted:
        r.content_hash = content_hash(r)
    by_hash: dict[str, list[AssetResult]] = {}
    for r in accepted:
        by_hash.setdefault(r.content_hash, []).append(r)
    policy = cfg.get("duplicate_policy", {})
    dup_level = {"error": "error", "needs_review": "review", "warning": "review"}.get(
        policy.get("exact_content", "needs_review"), "review")
    for group in by_hash.values():
        if len(group) > 1:
            for r in group:
                if r.changed:
                    others = ", ".join(o.path for o in group if o is not r)
                    r.add(dup_level, f"Exact duplicate of {others}. If this is intentional (e.g. a renamed copy), "
                                     "a reviewer should confirm it. Otherwise remove one.")
    threshold = float(policy.get("similarity_threshold", 0.92))
    if policy.get("similar_geometry", "advisory") != "off":
        for r in accepted:
            if not r.changed:
                continue
            best = None
            for o in accepted:
                if o is r or o.folder != r.folder or o.content_hash == r.content_hash or o.view_box != r.view_box:
                    continue
                s = similarity(r.geometry or [], o.geometry or [])
                if s >= threshold and (best is None or s > best[0]):
                    best = (s, o)
            if best:
                r.add("advisory", f"Looks similar to {best[1].path} ({best[0]:.0%} of shapes match). "
                                  "Advisory only. Check it isn't a near-duplicate.")


# ---------------------------------------------------------------------------
# Metadata
# ---------------------------------------------------------------------------

def check_tags(tags_path: Path, results: list[AssetResult], skip_types: set | None = None) -> tuple[bytes | None, dict]:
    skip_types = skip_types or set()
    meta = {"errors": [], "warnings": [], "untagged_changed": [], "stub": {}}
    try:
        raw = tags_path.read_bytes()
        data = json.loads(raw.decode("utf-8"))
    except FileNotFoundError:
        meta["errors"].append(f"{tags_path.name} not found.")
        return None, meta
    except (UnicodeDecodeError, json.JSONDecodeError) as e:
        meta["errors"].append(f"icon-tags.json isn't valid JSON: {e}")
        return None, meta
    if not isinstance(data, dict):
        meta["errors"].append("icon-tags.json must be an object keyed by asset id.")
        return None, meta
    for key, entry in data.items():
        if not isinstance(entry, dict):
            meta["errors"].append(f"Entry '{key}' must be an object with 'tags' and 'categories'.")
            continue
        for field in ("tags", "categories"):
            v = entry.get(field, [])
            if not isinstance(v, list) or not all(isinstance(x, str) for x in v):
                meta["errors"].append(f"Entry '{key}': '{field}' must be a list of text values.")
        extra = set(entry) - {"tags", "categories"}
        if extra:
            meta["warnings"].append(f"Entry '{key}' has unexpected fields: {', '.join(sorted(extra))}.")
    results = [r for r in results if r.asset_type not in skip_types]
    ids = {r.public_id for r in results if r.public_id and r.status != "rejected"}
    orphans = sorted(k for k in data if k not in ids)
    if orphans:
        meta["warnings"].append(f"{len(orphans)} tag entr{'y' if len(orphans) == 1 else 'ies'} refer to assets "
                                f"that don't exist (kept unchanged): {', '.join(orphans[:10])}"
                                f"{'…' if len(orphans) > 10 else ''}")
    for r in results:
        if r.changed and r.public_id and r.status != "rejected" and r.asset_type != "background" \
                and r.public_id not in data:
            meta["untagged_changed"].append(r.public_id)
            meta["stub"][r.public_id] = {"tags": [], "categories": []}
    return raw, meta


# ---------------------------------------------------------------------------
# Output
# ---------------------------------------------------------------------------

def sprite_of(cfg: dict, folder: str) -> str | None:
    cat = cfg["categories"][folder]
    return cat.get("sprite", cfg["sprite_name"]) if cat.get("in_sprite") else None


def build_sprite(results: list[AssetResult], cfg: dict, sprite_name: str, comment: str | None = None) -> bytes:
    # Same structure and serialization as the original generator (keeps output compatible).
    sprite_root = ET.Element("svg", {"xmlns": SVG_NS, "style": "display: none;"})
    for r in results:
        if r.status == "rejected" or sprite_of(cfg, r.folder) != sprite_name:
            continue
        symbol = ET.SubElement(sprite_root, "symbol", {"id": r.public_id, "viewBox": r.view_box})
        for child in r.root:
            symbol.append(copy.deepcopy(child))
    out = ET.tostring(sprite_root, encoding="utf-8", xml_declaration=True)
    if comment:
        head, rest = out.split(b"\n", 1)
        out = head + b"\n<!-- " + comment.replace("--", "-").encode("utf-8") + b" -->\n" + rest
    return out


def standalone_svg(r: AssetResult, cfg: dict) -> bytes:
    """Normalized asset as its own file (for staging and review previews)."""
    if cfg["categories"][r.folder].get("in_sprite"):
        vb = svgsafe.parse_viewbox(r.view_box)
        root = ET.Element(f"{{{SVG_NS}}}svg", {"viewBox": r.view_box, "width": svgsafe.fmt_num(vb[2]),
                                               "height": svgsafe.fmt_num(vb[3])})
        root.text = "\n"
        for child in r.root:
            root.append(copy.deepcopy(child))
        return ET.tostring(root, encoding="utf-8", xml_declaration=True)
    return ET.tostring(r.root, encoding="utf-8", xml_declaration=True)


def icon_entries(results, cfg, sprite_name) -> list[dict]:
    """Entries for one config file. Backgrounds (no sprite) belong to the main config."""
    out = []
    base = cfg.get("background_base_url", "https://assets.henryschein.com/")
    for r in results:
        if r.status == "rejected" or not r.public_id:
            continue
        if (sprite_of(cfg, r.folder) or cfg["sprite_name"]) != sprite_name:
            continue
        cat = cfg["categories"][r.folder]
        is_bg = not cat.get("in_sprite")
        entry = {
            "id": r.public_id,
            "viewBox": r.view_box,
            "type": r.asset_type,
            "path": versioned(f"{base}{r.filename[:-4]}.svg", r.original_sanitized) if is_bg else None,
        }
        if not is_bg and not cat.get("vendored") and r.root is not None:
            # "mono" artwork follows the CSS color class entirely; "multi" keeps fixed colors.
            colors, servers, unknown, _current = svgsafe.collect_colors(r.root)
            entry["palette"] = "multi" if (colors or servers or unknown) else "mono"
        out.append(entry)
    return out


def load_search_files(cfg: dict, meta: dict) -> dict:
    """Optional search data (AI descriptions, synonyms): validated JSON, copied byte-for-byte."""
    out = {}
    for key, rel in (cfg.get("search_files") or {}).items():
        path = REPO_ROOT / rel
        if not path.exists():
            continue
        raw = path.read_bytes()
        try:
            data = json.loads(raw)
        except ValueError as e:
            meta["errors"].append(f"{rel} isn't valid JSON: {e}")
            continue
        if not isinstance(data, dict):
            meta["errors"].append(f"{rel} must be a JSON object.")
            continue
        out[key] = (Path(rel).name, raw)
    return out


def library_info(cfg: dict) -> list[dict]:
    """Extra icon sets that have their own sprite (e.g. vendored Tabler Icons)."""
    libs = []
    for folder, cat in sorted(cfg["categories"].items()):
        if cat.get("enabled") is False:
            continue
        if not cat.get("in_sprite") or cat.get("sprite", cfg["sprite_name"]) == cfg["sprite_name"]:
            continue
        src = {}
        if cat.get("source_file") and (REPO_ROOT / cat["source_file"]).exists():
            src = json.loads((REPO_ROOT / cat["source_file"]).read_text(encoding="utf-8"))
        libs.append({"folder": folder, "cat": cat, "sprite": cat["sprite"], "source": src})
    return libs


def site_version(build_id: str) -> str:
    """Cache token for the viewer's own files: changes when the icons/tags (build_id) or any page,
    script, style or meta file changes, so a code-only deploy still busts caches."""
    h = hashlib.sha256(build_id.encode())
    paths = [REPO_ROOT / f for f in SITE_FILES]
    for d in SITE_DIRS:
        paths += sorted(p for p in (REPO_ROOT / d).rglob("*") if p.is_file())
    for p in paths:
        h.update(p.relative_to(REPO_ROOT).as_posix().encode() + b"\0")
        h.update(p.read_bytes().replace(b"\r\n", b"\n"))
    return h.hexdigest()[:12]


def copy_site(out_dir: Path, build_id: str) -> None:
    token = f"?v={site_version(build_id)}"
    for f in SITE_FILES:
        text = (REPO_ROOT / f).read_text(encoding="utf-8")
        (out_dir / f).write_text(CACHE_TOKEN_RE.sub(token, text), encoding="utf-8", newline="\n")
    for d in SITE_DIRS:
        shutil.copytree(REPO_ROOT / d, out_dir / d, dirs_exist_ok=True)
    (out_dir / ".nojekyll").write_bytes(b"")


def run_build(*, config_path=None, src_dir=None, out_dir: Path, site: bool = False,
              staging_dir: Path | None = None, changed: set[str] | None = None,
              repo_url: str | None = None, branch: str | None = None) -> dict:
    cfg = load_config(config_path)
    src = Path(src_dir) if src_dir else REPO_ROOT / cfg["source_dir"]
    results = scan_sources(cfg, src)
    if changed is not None:
        for r in results:
            r.changed = r.path in changed
    cross_checks(results, cfg)
    libs = library_info(cfg)
    lib_types = {lib["cat"]["type"] for lib in libs}
    tags_raw, meta = check_tags(REPO_ROOT / cfg["tags_file"] if not Path(cfg["tags_file"]).is_absolute()
                                else Path(cfg["tags_file"]), results, skip_types=lib_types)

    sprite_bytes = build_sprite(results, cfg, cfg["sprite_name"])
    icons = icon_entries(results, cfg, cfg["sprite_name"])
    sprite_file = f"{cfg['sprite_name']}.svg"
    public_sprite = cfg.get("public_sprite_url") or None

    # Extra libraries: own sprite, own config, own (upstream) tags, license shipped alongside.
    lib_outputs = []
    for lib in libs:
        cat, name, src = lib["cat"], lib["sprite"], lib["source"]
        comment = None
        if src:
            comment = (f"{cat.get('label', name)} {src.get('version', '')} ({src.get('license', '')} License) "
                       f"{src.get('repository', '')}. License text: licenses/{lib['folder']}-icons.txt")
        lib_sprite = build_sprite(results, cfg, name, comment)
        lib_icons = icon_entries(results, cfg, name)
        lib_tags = None
        if cat.get("tags_file"):
            try:
                lib_tags = (REPO_ROOT / cat["tags_file"]).read_bytes()
                json.loads(lib_tags)
            except (OSError, ValueError) as e:
                meta["errors"].append(f"{cat['tags_file']} can't be read: {e}")
                lib_tags = None
        license_bytes = (REPO_ROOT / cat["license_file"]).read_bytes() if cat.get("license_file") else None
        if cat.get("license_file") and not license_bytes:
            meta["errors"].append(f"{cat['license_file']} is missing; third-party icons can't ship without it.")
        lib_outputs.append({"lib": lib, "sprite": lib_sprite, "icons": lib_icons, "tags": lib_tags,
                            "license": license_bytes})

    search_files = load_search_files(cfg, meta)
    h = hashlib.sha256(sprite_bytes + json.dumps(icons, sort_keys=True).encode() +
                       json.dumps(cfg["colors"], sort_keys=True).encode() + (tags_raw or b""))
    for _key, (_name, raw) in sorted(search_files.items()):
        h.update(raw)
    for lo in lib_outputs:
        h.update(lo["sprite"] + json.dumps(lo["icons"], sort_keys=True).encode() + (lo["tags"] or b""))
    build_id = h.hexdigest()[:12]
    config = {
        "spriteName": cfg["sprite_name"],
        "spriteUrl": f"./dist/{sprite_file}",
        "spriteFile": f"./dist/{sprite_file}",
        "icons": icons,
        "colors": cfg["colors"],
        "publicSpriteUrl": versioned(public_sprite, sprite_bytes),
        "buildId": build_id,
    }
    if lib_outputs:
        config["libraries"] = []
    for lo in lib_outputs:
        lib, name = lo["lib"], lo["lib"]["sprite"]
        entry = {
            "type": lib["cat"]["type"],
            "label": lib["cat"].get("label", name),
            "config": f"./dist/{name}-config.json",
            "count": len(lo["icons"]),
        }
        if lo["tags"] is not None:
            entry["tags"] = f"./dist/{name}-tags.json"
        if lo["license"]:
            entry["license"] = f"./licenses/{lib['folder']}-icons.txt"
        src = lib["source"]
        if src:
            entry["version"] = src.get("version")
            entry["homepage"] = src.get("homepage") or src.get("repository")
            entry["licenseName"] = src.get("license")
        config["libraries"].append(entry)
    if search_files:
        config["search"] = {key: f"./dist/{name}" for key, (name, _raw) in sorted(search_files.items())}
    if repo_url:
        config["repository"] = {
            "url": repo_url.rstrip("/"),
            "branch": branch or cfg.get("default_branch", "main"),
            "folders": {c["type"]: f"{cfg['source_dir']}/{f}" for f, c in cfg["categories"].items()},
        }

    failed = any(r.status == "rejected" for r in results) or bool(meta["errors"])

    out_dir = Path(out_dir)
    dist = out_dir / "dist"
    dist.mkdir(parents=True, exist_ok=True)
    (dist / sprite_file).write_bytes(sprite_bytes)
    with open(dist / f"{cfg['sprite_name']}-config.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(config, f, indent=2)
    if tags_raw is not None:
        (dist / Path(cfg["tags_file"]).name).write_bytes(tags_raw)
    for _key, (name, raw) in search_files.items():
        (dist / name).write_bytes(raw)
    for lo in lib_outputs:
        name = lo["lib"]["sprite"]
        (dist / f"{name}.svg").write_bytes(lo["sprite"])
        lib_cfg = {
            "spriteName": name,
            "spriteUrl": f"./dist/{name}.svg",
            "spriteFile": f"./dist/{name}.svg",
            "icons": lo["icons"],
            "publicSpriteUrl": versioned(public_sprite.rsplit("/", 1)[0] + f"/{name}.svg", lo["sprite"])
            if public_sprite else None,
            "buildId": build_id,
        }
        with open(dist / f"{name}-config.json", "w", encoding="utf-8", newline="\n") as f:
            json.dump(lib_cfg, f, indent=1)
        if lo["tags"] is not None:
            (dist / f"{name}-tags.json").write_bytes(lo["tags"])
        if lo["license"]:
            lic = out_dir / "licenses"
            lic.mkdir(exist_ok=True)
            (lic / f"{lo['lib']['folder']}-icons.txt").write_bytes(lo["license"])
    if site:
        copy_site(out_dir, build_id)

    if staging_dir:
        staging_dir = Path(staging_dir)
        for r in results:
            if r.root is not None and r.status != "rejected":
                p = staging_dir / r.folder / r.filename
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(standalone_svg(r, cfg))

    return {"cfg": cfg, "results": results, "meta": meta, "build_id": build_id, "failed": failed,
            "config": config, "sprite_bytes": sprite_bytes}
