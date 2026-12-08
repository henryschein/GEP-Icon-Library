#!/usr/bin/env python3
"""Non-interactive build for the GEP Icon Library (used by CI and maintainers).

Validates every SVG under svg/, builds the sprite + config, copies the metadata, and writes
a QA report. Source files are never modified.

Examples
  python python/build.py --out _site --site                 # full deployable site
  python python/build.py --out .                            # refresh the committed dist/ for local dev
  python python/build.py --out _site --site --changed-files changed.txt --report-dir build/qa

Exit codes: 0 = ok, 1 = validation failed (rejected asset or invalid metadata), 2 = usage/config error.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from gep_icons import report as rpt  # noqa: E402
from gep_icons.build import BuildError, run_build, standalone_svg  # noqa: E402


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--out", required=True, help="Output folder. Sprite, config and tags go in <out>/dist/.")
    p.add_argument("--site", action="store_true", help="Also copy the viewer (HTML/JS/CSS) to make a deployable site.")
    p.add_argument("--config", help="Pipeline config (default: python/pipeline-config.json).")
    p.add_argument("--src", help="Source folder (default: from config, 'svg').")
    p.add_argument("--report-dir", help="Write qa-report.json, summary.md and review/ here.")
    p.add_argument("--staging-dir", help="Write normalized copies of every accepted asset here.")
    p.add_argument("--changed-files", help="Text file listing repo-relative paths changed in this PR/push. "
                                           "Without it, every asset is treated as changed.")
    p.add_argument("--review-all", action="store_true", help="Write previews for every asset, not only changed ones.")
    p.add_argument("--repo-url", help="Repository URL shown in the viewer's 'Contribute assets' panel.")
    p.add_argument("--branch", help="Default branch for contribution links.")
    p.add_argument("--fail-on-review", action="store_true", help="Also fail when a changed asset needs review.")
    p.add_argument("--quiet", action="store_true")
    args = p.parse_args(argv)

    changed = None
    if args.changed_files:
        try:
            lines = Path(args.changed_files).read_text(encoding="utf-8").splitlines()
        except OSError as e:
            print(f"error: can't read --changed-files: {e}", file=sys.stderr)
            return 2
        changed = {ln.strip().replace("\\", "/") for ln in lines if ln.strip()}

    try:
        build = run_build(config_path=args.config, src_dir=args.src, out_dir=Path(args.out), site=args.site,
                          staging_dir=Path(args.staging_dir) if args.staging_dir else None, changed=changed,
                          repo_url=args.repo_url, branch=args.branch)
    except BuildError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2

    cfg = build["cfg"]
    report = rpt.build_report(build, lambda r: standalone_svg(r, cfg))
    if args.report_dir:
        rdir = Path(args.report_dir)
        rpt.write_previews(build, report, rdir / "review", lambda r: standalone_svg(r, cfg), args.review_all)
        rpt.write_outputs(report, rdir)

    counts = report["counts"]
    if not args.quiet:
        icons = build["config"]["icons"]
        print(f"Build {build['build_id']}: {len(icons)} assets in config, "
              f"{sum(1 for i in icons if i['path'] is None)} symbols in sprite.")
        print("All files:     " + ", ".join(f"{k} {v}" for k, v in sorted(counts["all"].items())))
        print("Changed files: " + (", ".join(f"{k} {v}" for k, v in sorted(counts["changed"].items())) or "none"))
        for a in report["assets"]:
            if a["status"] == "rejected" or (a["changed"] and a["status"] == "needs_review"):
                print(f"  [{a['status']}] {a['path']}")
                for f in a["findings"]:
                    if f["level"] in ("error", "review"):
                        print(f"      - {f['message']}")
        for e in build["meta"]["errors"]:
            print(f"  [metadata error] {e}")

    if build["failed"]:
        print("FAILED: fix the rejected files above.", file=sys.stderr)
        return 1
    if args.fail_on_review and counts["changed"].get("needs_review"):
        print("FAILED: changed assets need review (--fail-on-review).", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
