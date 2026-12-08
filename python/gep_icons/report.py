"""QA report outputs: machine-readable JSON, GitHub Actions summary (Markdown), review page (HTML)."""
from __future__ import annotations

import html
import json
from collections import Counter
from pathlib import Path

STATUS_LABEL = {
    "passed": "✅ Passed",
    "normalized": "🧹 Safely normalized",
    "needs_review": "👀 Needs review",
    "rejected": "⛔ Rejected",
}
STATUS_ORDER = ["rejected", "needs_review", "normalized", "passed"]

POLICY = {
    "rejected": "Blocks the build. Fix the file and push again.",
    "needs_review": "Doesn't block the build. A reviewer must read the note and confirm before approving.",
    "normalized": "Safe automatic changes were made to the published copy. The uploaded source file is unchanged.",
    "exact_duplicates": "Needs review (configurable in python/pipeline-config.json).",
    "similar_geometry": "Advisory only. Nothing is deleted automatically.",
    "visual_check": "Where a browser is available, original and normalized renderings are compared pixel by pixel.",
}


def safe_name(path: str) -> str:
    return path.replace("/", "__").replace(" ", "_")


def build_report(build: dict, standalone) -> dict:
    """standalone: callable(result) -> bytes of normalized standalone SVG."""
    results = build["results"]
    assets = []
    for r in results:
        assets.append({
            "path": r.path,
            "folder": r.folder,
            "filename": r.filename,
            "publicId": r.public_id,
            "type": r.asset_type,
            "viewBox": r.view_box,
            "status": r.status,
            "changed": r.changed,
            "monoColor": r.mono_color,
            "findings": [f.to_dict() for f in r.findings],
        })
    counts_all = Counter(a["status"] for a in assets)
    counts_changed = Counter(a["status"] for a in assets if a["changed"])
    return {
        "tool": "gep-icons-build",
        "schemaVersion": 1,
        "buildId": build["build_id"],
        "spriteName": build["cfg"]["sprite_name"],
        "result": "failed" if build["failed"] else "ok",
        "counts": {"all": dict(counts_all), "changed": dict(counts_changed)},
        "totalsByType": dict(Counter(i["type"] for i in build["config"]["icons"])),
        "metadata": build["meta"],
        "policy": POLICY,
        "assets": assets,
    }


def write_previews(build: dict, report: dict, review_dir: Path, standalone, include_all=False) -> None:
    """Write sanitized original + normalized SVGs for review. Rejected files get no preview."""
    by_path = {r.path: r for r in build["results"]}
    (review_dir / "original").mkdir(parents=True, exist_ok=True)
    (review_dir / "normalized").mkdir(parents=True, exist_ok=True)
    for a in report["assets"]:
        if not (a["changed"] or include_all):
            continue
        r = by_path[a["path"]]
        if a["status"] == "rejected" or r.root is None or r.original_sanitized is None:
            continue
        name = safe_name(a["path"])
        (review_dir / "original" / name).write_bytes(r.original_sanitized)
        (review_dir / "normalized" / name).write_bytes(standalone(r))
        a["preview"] = {"original": f"original/{name}", "normalized": f"normalized/{name}"}


def _asset_rows(assets, limit=None):
    lines = ["| Status | File | Public id | Notes |", "|---|---|---|---|"]
    shown = 0
    for status in STATUS_ORDER:
        for a in assets:
            if a["status"] != status:
                continue
            if limit and shown >= limit:
                continue
            notes = [f["message"] for f in a["findings"] if f["level"] in ("error", "review", "change")]
            adv = [f["message"] for f in a["findings"] if f["level"] == "advisory"]
            note = "<br>".join(html.escape(n) for n in notes + [f"ℹ️ {x}" for x in adv]) or "—"
            if a.get("visual"):
                note += f"<br>🔍 {html.escape(a['visual']['message'])}"
            lines.append(f"| {STATUS_LABEL[status]} | `{a['path']}` | `{a['publicId'] or '—'}` | {note} |")
            shown += 1
    return lines, shown


def summary_markdown(report: dict) -> str:
    changed = [a for a in report["assets"] if a["changed"]]
    c = report["counts"]["changed"]
    out = []
    ok = report["result"] == "ok"
    out.append(f"## {'✅' if ok else '⛔'} GEP asset QA: {'ready' if ok else 'blocked'}")
    out.append("")
    if changed:
        out.append(f"**{len(changed)} asset file(s) in this change:** " + " · ".join(
            f"{STATUS_LABEL[s]} {c.get(s, 0)}" for s in STATUS_ORDER if c.get(s)))
    else:
        out.append("No asset files changed in this run. The full library was still validated and rebuilt.")
    out.append("")
    if changed:
        limit = 150  # GitHub job summaries are capped at 1 MiB; the full list is in qa-report.json
        rows, shown = _asset_rows(changed, limit=limit)
        out += rows
        if len(changed) > shown:
            out.append("")
            out.append(f"…and {len(changed) - shown} more (most severe shown first). See qa-report.json in the "
                       "asset-review artifact for every file.")
        out.append("")
    needs = [a for a in changed if a["status"] == "needs_review"]
    if needs:
        out.append("> **Reviewer:** read each 👀 note above and open the *asset-review* artifact to compare "
                   "the original and the published version side by side before approving.")
        out.append("")
    meta = report["metadata"]
    if meta["errors"] or meta["warnings"] or meta["untagged_changed"]:
        out.append("### Metadata (`dist/icon-tags.json`)")
        for e in meta["errors"]:
            out.append(f"- ⛔ {html.escape(e)}")
        for w in meta["warnings"]:
            out.append(f"- ℹ️ {html.escape(w)}")
        if meta["untagged_changed"]:
            out.append(f"- 🏷️ {len(meta['untagged_changed'])} new asset(s) have no tags yet. They still appear in "
                       "their tab and can be found by name. Add tags and categories in the Tag Manager "
                       "(tag-manager.html), then commit the exported icon-tags.json. Starter entries:")
            out.append("")
            out.append("```json")
            out.append(json.dumps(meta["stub"], indent=2)[:4000])
            out.append("```")
        out.append("")
    allc = report["counts"]["all"]
    out.append("<details><summary>Whole library</summary>")
    out.append("")
    out.append("Sprite build `" + report["buildId"] + "`: " + ", ".join(
        f"{n} {t}" for t, n in sorted(report["totalsByType"].items())) + ".")
    out.append("")
    out.append("All files: " + " · ".join(f"{STATUS_LABEL[s]} {allc.get(s, 0)}" for s in STATUS_ORDER) + ".")
    legacy_bad = [a for a in report["assets"] if not a["changed"] and a["status"] == "rejected"]
    if legacy_bad:
        out.append("")
        out.append("**Existing files that fail validation (these block the build too):**")
        out.append("")
        rows, _ = _asset_rows(legacy_bad, limit=50)
        out += rows
    out.append("")
    out.append("Automated checks catch unsafe and malformed files and flag risky changes. They can't confirm "
               "the artwork looks right, so a person still reviews the previews.")
    out.append("</details>")
    return "\n".join(out) + "\n"


REVIEW_CSS = """
body{font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;margin:0;background:#F5F7F9;color:#1d2a3a}
header{background:#002F6E;color:#fff;padding:24px 32px}header h1{margin:0 0 4px;font-size:22px}
header p{margin:0;opacity:.85}main{padding:24px 32px;max-width:1300px}
.item{background:#fff;border:1px solid #E6EBF1;border-radius:10px;padding:16px 20px;margin-bottom:16px}
.item h2{font-size:15px;margin:0 0 6px;word-break:break-all}.badge{display:inline-block;border-radius:4px;
padding:2px 8px;font-size:12px;font-weight:600;margin-right:8px}.rejected{background:#FEE9EA;color:#a3141a}
.needs_review{background:#FEF4E6;color:#8a4f00}.normalized{background:#E6F1F9;color:#004b7c}
.passed{background:#E6F4F5;color:#005a63}ul{margin:8px 0 12px;padding-left:20px;font-size:14px;line-height:1.5}
.pair{display:flex;gap:16px;flex-wrap:wrap}.pair figure{margin:0}.pair figcaption{font-size:12px;color:#6B6F70;margin-bottom:4px}
.frame{width:220px;height:220px;display:flex;align-items:center;justify-content:center;border:1px solid #E6EBF1;
border-radius:8px;background:#fff repeating-conic-gradient(#f3f5f8 0% 25%,#fff 0% 50%) 50%/16px 16px;color:#0072BC}
.frame img{max-width:180px;max-height:180px}.err{font-size:14px;color:#a3141a}
"""


def review_html(report: dict) -> str:
    items = [a for a in report["assets"] if a["changed"]]
    items.sort(key=lambda a: (STATUS_ORDER.index(a["status"]), a["path"]))
    parts = [f"<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'><title>GEP asset review</title>"
             f"<meta http-equiv='Content-Security-Policy' content=\"default-src 'none'; img-src 'self'; "
             f"style-src 'unsafe-inline'\"><style>{REVIEW_CSS}</style></head><body>",
             f"<header><h1>GEP asset review: build {html.escape(report['buildId'])}</h1>"
             f"<p>{len(items)} changed file(s). Previews are sanitized and shown as images, so no file content runs "
             f"as code. Rejected files are not previewed.</p></header><main>"]
    if not items:
        parts.append("<p>No asset files changed.</p>")
    for a in items:
        parts.append(f"<section class='item'><h2>{html.escape(a['path'])}</h2>"
                     f"<span class='badge {a['status']}'>{html.escape(STATUS_LABEL[a['status']])}</span>"
                     f"<code>{html.escape(a['publicId'] or '')}</code> "
                     f"<small>viewBox {html.escape(a['viewBox'] or 'n/a')}</small><ul>")
        for f in a["findings"]:
            parts.append(f"<li><strong>{html.escape(f['level'])}:</strong> {html.escape(f['message'])}</li>")
        if a.get("visual"):
            parts.append(f"<li><strong>visual check:</strong> {html.escape(a['visual']['message'])}</li>")
        parts.append("</ul>")
        if a.get("preview"):
            parts.append("<div class='pair'>")
            for label, key in (("Uploaded (sanitized)", "original"), ("Published (normalized)", "normalized")):
                parts.append(f"<figure><figcaption>{label}</figcaption><div class='frame'>"
                             f"<img alt='' src='{html.escape(a['preview'][key])}'></div></figure>")
            parts.append("</div>")
        elif a["status"] == "rejected":
            parts.append("<p class='err'>Not previewed: this file failed validation.</p>")
        parts.append("</section>")
    parts.append("</main></body></html>")
    return "".join(parts)


def write_outputs(report: dict, report_dir: Path) -> None:
    report_dir.mkdir(parents=True, exist_ok=True)
    (report_dir / "qa-report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n",
                                               encoding="utf-8", newline="\n")
    (report_dir / "summary.md").write_text(summary_markdown(report), encoding="utf-8", newline="\n")
    (report_dir / "review").mkdir(exist_ok=True)
    (report_dir / "review" / "index.html").write_text(review_html(report), encoding="utf-8", newline="\n")
