# How to add icons and wireblocks

For the library maintainer. Only the maintainer adds assets; the site has no upload or contribution entry point.

## 1. Prepare the files

| Asset type | Folder | File name starts with | Example |
|---|---|---|---|
| Pictograph | `svg/pictographs/` | `pictograph_` | `pictograph_Business_Remote-Support.svg` |
| UI icon | `svg/ui icons/` | `UI_` | `UI_arrow-circle-left.svg` |
| Wireblock | `svg/wireblocks/` | `wireblock_` | `wireblock_Business-Concepts_Orbit.svg` |
| Wireblock background | `svg/non-scaling/` | `HS_US_EN_Wireblock_non-scaling-stroke-2_` | `HS_US_EN_Wireblock_non-scaling-stroke-2_Business-Concepts_Orbit.svg` |

- One SVG per asset, exported with its artboard so the `viewBox` is kept.
- Letters, numbers, hyphens and underscores only; no spaces.
- The public id is everything after the prefix. Pages reference it, so treat it as permanent.
- Pictographs: 110 × 110 artboard, 1.5 px strokes, strokes kept live.
- Single-color art is switched to `currentColor` automatically. Multicolor art is kept and flagged.
- Export with presentation attributes (no `<style>` block), no embedded images, text outlined.
- Figma exports: run `python python/import_figma.py <zip-or-folder> --plan`, check the plan, then `--apply`. It skips anything already in the sprite and never overwrites files.

## 2. Check locally (optional)

```bash
.venv/Scripts/python python/build.py --out . --report-dir qa
```

Open `qa/summary.md` and `qa/review/index.html` (before/after previews). `npx serve` then shows the new assets.

## 3. Open a pull request

Commit to a branch and push, or upload the files on GitHub with **Add file → Upload files** and **Create a new branch**. The **Validate assets** check posts a summary per file:

| Status | Meaning | Action |
|---|---|---|
| ✅ Passed | Ready as uploaded. | None. |
| 🧹 Safely normalized | Safe clean-up applied to the published copy only (metadata removed, ids namespaced, color → `currentColor`). | Glance at the preview. |
| 👀 Needs review | Allowed, but look first (multicolor, live text, exact duplicate, visible rendering difference). | Read the note and compare previews. |
| ⛔ Rejected | Unsafe or broken. Blocks the merge. | Fix and re-export, then push to the same branch. |

Previews: download the **asset-review** artifact from the check's Summary page and open `review/index.html`.

## 4. Tags

Open `tag-manager.html`, tag the new assets, click **Download icon-tags.json** and commit it as `dist/icon-tags.json`. (The tag manager keeps edits in your browser until you download; it can't write to the repository.) The QA summary lists untagged assets with starter entries.

Faster: run `python python/ai_tags.py` to have Claude describe and tag the new assets from their previews (see the README's AI tagging section), then `python python/ai_tags.py --apply` to copy those tags into `icon-tags.json`. Review the diff and fix anything off before committing.

## 5. Merge

Merge the pull request. **Build and deploy** rebuilds the sprite and site and uploads the `gep-icon-library-site` artifact (and deploys to Pages if enabled). For wireblock backgrounds, also upload the file to the DAM (`https://assets.henryschein.com/`), since the background generator loads them from there.

## Replacing or removing assets

Replacing a file keeps its id, so pages update automatically. Removing or renaming one breaks pages that use it; check with the web team first.
