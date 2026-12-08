"""Interactive sprite build for local work.

This used to be the sprite generator. It now runs the same validated build that CI uses
(python/build.py), so a local build and the published site always match. For scripted use,
call build.py directly:  python python/build.py --out . --report-dir qa
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main() -> int:
    print("GEP Icon Library: rebuild the sprite and config in dist/ from the files in svg/.")
    print("Source SVGs are validated and never modified. A QA report is written to qa/.")
    answer = input("Continue? [Y/n] ").strip().lower()
    if answer not in ("", "y", "yes"):
        print("Cancelled.")
        return 0
    cmd = [sys.executable, str(ROOT / "python" / "build.py"), "--out", str(ROOT), "--report-dir", str(ROOT / "qa")]
    code = subprocess.call(cmd)
    if code == 0:
        print("\nDone. Open qa/review/index.html to check what changed, and qa/summary.md for the notes.")
    elif code == 1:
        print("\nThe build was blocked: at least one file was rejected. See qa/summary.md.")
    return code


if __name__ == "__main__":
    sys.exit(main())
