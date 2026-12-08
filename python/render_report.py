#!/usr/bin/env python3
"""Re-render summary.md and review/index.html from <report-dir>/qa-report.json
(e.g. after tests/browser/visual-check.mjs added its results).

  python python/render_report.py build/qa
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gep_icons.report import write_outputs  # noqa: E402

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    rdir = Path(sys.argv[1])
    report = json.loads((rdir / "qa-report.json").read_text(encoding="utf-8"))
    write_outputs(report, rdir)
    print(f"Wrote {rdir / 'summary.md'} and {rdir / 'review' / 'index.html'}")
