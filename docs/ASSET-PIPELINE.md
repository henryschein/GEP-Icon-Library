# Asset pipeline: architecture, policies and operations

For the maintainer. Step-by-step instructions for adding assets: [ADDING-ASSETS.md](ADDING-ASSETS.md). Adding assets is maintainer-only: the site has no upload or contribution entry point.

## Architecture

```
svg/<folder>/*.svg  ──►  python/build.py  ──►  dist/hs-icons-master.svg          (GEP sprite)
dist/icon-tags.json        │                  dist/hs-icons-master-config.json  (viewer config)
python/pipeline-config.json│                  dist/icon-tags.json               (copied as-is)
                           │                  dist/hs-icons-tabler*.svg/json    (third-party sprite)
                           │                  licenses/tabler-icons.txt
                           ├─► --site        index.html, tag-manager.html, script/, styles/, meta/ (+ .nojekyll)
                           └─► --report-dir  qa-report.json, summary.md, review/ (sanitized previews)
```

- **`python/gep_icons/svgsafe.py`** parses each file as untrusted input (`defusedxml`, DTDs forbidden), rejects unsafe or broken content, and applies only safe normalization.
- **`python/gep_icons/build.py`** scans folders, derives public ids, runs cross-file checks (id collisions, duplicates, tags), and writes outputs. Output is deterministic: the same inputs give byte-identical files and the same `buildId`.
- **`python/gep_icons/report.py`** writes the JSON report, the GitHub job summary and the review page.
- **`tests/browser/visual-check.mjs`** renders the uploaded and published version of each changed file in headless Chrome or Edge and flags visible differences above 2 %.
- **`python/generate.py`** is now an interactive wrapper around `build.py`, for local use.
- The viewer (`script/main.js`) is unchanged in how it renders cards. `script/site.js` adds the hero, live counts, the Tabler tab and modal focus handling.

### Local commands

```bash
python -m venv .venv && .venv/Scripts/pip install -r requirements-dev.txt   # Windows; use .venv/bin on macOS/Linux
python python/build.py --out . --report-dir qa      # refresh dist/ in place for `npx serve`
python python/build.py --out _site --site           # build a deployable site
python -m pytest -q tests/python                    # unit tests
node tests/browser/smoke.mjs _site                  # browser smoke test (Node 22+, Chrome or Edge)
```

Exit codes: `0` ok (warnings allowed), `1` validation failed, `2` configuration or usage error.

## Folders and public ids

Configured in `python/pipeline-config.json` → `categories`.

| Folder | Type | Prefix | In GEP sprite | Recolor |
|---|---|---|---|---|
| `svg/pictographs` | pictograph | `pictograph_` | yes | single color → `currentColor` |
| `svg/ui icons` | UI | `UI_` | yes | single color → `currentColor` |
| `svg/wireblocks` | wireblock | `wireblock_` | yes | single color → `currentColor` |
| `svg/non-scaling` | background | (full name kept) | no; served from the DAM | none |
| `svg/tabler` | tabler | (none; ids get `tabler-`) | separate sprite | none (already `currentColor`) |

The public id is the file name without the prefix and `.svg`. Ids must be unique ignoring case across all folders. Unknown folders, subfolders and non-SVG files fail the build.

## Validation and normalization policy

**Rejected (blocks the build):** malformed XML, DTD or entity declarations, non-SVG root or missing SVG namespace, `<script>`, any `on*` attribute, external or `javascript:` references in `href`/`xlink:href`/`url()`, `<style>`, `<image>`, `<foreignObject>`, animation elements, unknown elements, broken internal references, duplicate internal ids, malformed path data or points, negative sizes, zero or invalid `viewBox`, no coordinate system, empty files, files over the limits below, and filenames or ids that break the naming rules.

**Safely normalized (published copy only; the source file is never touched):**
- Editor metadata and namespaces (Illustrator, Inkscape, Sketch, Figma) are removed.
- Referenced internal ids are namespaced to `<publicId>--<id>` so they can't clash inside the sprite; unreferenced ids are dropped.
- Effective root presentation attributes are moved to a wrapping `<g>` (the sprite drops root attributes).
- A single fixed color becomes `currentColor`.
- Whitespace between elements is removed.
- `vector-effect="non-scaling-stroke"` is added to the same elements as the original generator, so strokes keep their weight at any size.
- A missing `viewBox` is derived only from a numeric `width` and `height`.

**Needs review (allowed, a person confirms):** multicolor art, `currentColor` mixed with a fixed color (for example white knockouts), live text, exact duplicates of another asset, and visual differences found by the browser check.

**Never done automatically:** guessing a `viewBox`, flattening multicolor art, renaming public ids, deleting assets, editing tags.

**Limits** (`pipeline-config.json` → `limits`): 300 KB per file, 4,000 elements, depth 40, 300,000 characters of path data, `viewBox` dimensions up to 10,000.

**Duplicates:** an exact duplicate (same normalized content) is *Needs review*. Similar geometry is advisory only. Vendored sets skip both checks.

**Tags:** `dist/icon-tags.json` is copied to the output unchanged. The build checks it is valid JSON with the expected shape, warns about tags for assets that no longer exist, and lists new untagged assets with empty starter entries. It never invents tags.

## Third-party icons (Tabler)

**Currently disabled.** `"enabled": false` on the `tabler` category in `python/pipeline-config.json` keeps the files in `svg/tabler/` and `third-party/tabler-icons/` in the repository but leaves them out of the build, so the deployed site has no Tabler tab, sprite or license. Set it to `true` to bring them back. Any category can be switched off this way; a disabled category still reserves its id namespace.

`python/vendor_tabler.py` downloads a pinned `@tabler/icons` release from the npm registry, verifies its integrity hash, and writes `svg/tabler/`, plus `third-party/tabler-icons/` (LICENSE, tags, source). Each file is cleaned as it's written (`clean_svg`) so the icons match the pictographs: the paths are redrawn from Tabler's 24×24 grid onto the 110×110 pictograph grid (Tabler's 2–22 drawing area maps onto the pictographs' typical 14–96, a scale of 4.1), outline icons get the pictograph stroke width of 1.5 instead of Tabler's 2, `width`, `height` and `class` are dropped, and Tabler's invisible frame path is removed. Shapes are unchanged. The Tabler library uses `non_scaling_stroke` like the pictographs, so lines stay 1.5px at any size, and the viewer's snippets use the `hs-pictograph` class. To re-clean the files already in `svg/tabler/` without downloading, run `python python/vendor_tabler.py --clean-only`. Currently 3.56.0: 5,543 outline and 1,373 filled icons, MIT license. They're built into a separate sprite (`dist/hs-icons-tabler.svg`, about 4.4 MB uncompressed) that the viewer loads only when the Tabler tab is opened. The license is published at `licenses/tabler-icons.txt` and linked from the tab.

Tabler uses a 2 px stroke on a 24 px grid, which differs from GEP pictographs. Brand approval is needed before Tabler icons are used on customer-facing pages.

To update: `python python/vendor_tabler.py --version <x.y.z>`, then open a pull request.

## Search data and AI tagging

Two extra files feed the site search. The build validates them (they must be JSON objects of the expected shape), copies them to `dist/` and lists them under `search` in the config:

- `dist/icon-ai.json`: AI-written description, tags, synonyms and categories per asset, made by `python/ai_tags.py`. Human tags in `icon-tags.json` always take precedence.
- `dist/search-synonyms.json`: groups of interchangeable search words, edited by hand.

`ai_tags.py` renders previews with `tools/render-icons.mjs` (headless Edge or Chrome, `node tools/render-icons.mjs <sprite> <ids.json> <out-dir> [--size N] [--sheet N]`), then calls the Claude API (`claude-opus-5-5`, with server-side fallback to another model if it is overloaded). It needs `pip install -r requirements-ai.txt` and `ant auth login` (or `ANTHROPIC_API_KEY`). It runs locally only; CI never calls the API. Search engine unit tests: `node --test "tests/js/*.test.mjs"`.

## Figma imports

`python/import_figma.py` turns a Figma export (zip or folder) into cleaned SVGs in `svg/pictographs/`, skipping anything already in the sprite (compared visually) and never overwriting existing files. See [figma-import-2026-12.md](figma-import-2026-12.md) for the December 2026 import.

## GitHub Actions

| Workflow | Trigger | Permissions | What it does |
|---|---|---|---|
| `validate.yml` | pull requests touching assets, tags or tooling; manual | `contents: read`, no secrets | build + QA report, visual check, job summary, `asset-review` artifact, unit tests, subpath smoke test. Never deploys. |
| `deploy.yml` | push to `main` (same paths); manual | build: `contents: read`; deploy job only: `pages: write`, `id-token: write` | build, tests, smoke test, uploads `gep-icon-library-site` (90 days) and `asset-qa-report`, then deploys to Pages unless the repository variable `ENABLE_PAGES` is `false`. |

No workflow commits to the repository, so none can trigger itself. Deploys share a concurrency group and run one at a time. The committed `dist/` folder is a snapshot for local development; the deployed site is always rebuilt from `svg/`.

Actions are pinned to major versions (`@v4`). For stricter supply-chain control, pin them to full commit SHAs (Dependabot can keep those updated).

## One-time GitHub setup

1. **Branch protection** for `main` (Settings → Branches → Add rule, or a ruleset): require a pull request and the status check **Asset QA, tests and site smoke test**, and block force pushes. As the only maintainer, don't require approvals (you can't approve your own pull request), or allow yourself to bypass that rule.
2. **Actions** (Settings → Actions → General): allow GitHub Actions; workflow permissions "Read repository contents". For forks, require approval for outside collaborators.
3. **GitHub Pages**: Settings → Pages → Source: **GitHub Actions**, then re-run **Build and deploy** (Actions tab → Build and deploy → Run workflow). To stop Pages deploys, add the repository variable `ENABLE_PAGES` = `false` (Settings → Secrets and variables → Actions → Variables).
4. **Access**: keep *Write* and *Admin* to yourself. Anyone else who needs to see the repository gets *Read*, which can't push, upload or merge. In an organization, also set the base permission to *Read* or *None*.

> **A private repository does not make the Pages site private.** On most plans, a Pages site published from a private repository is still public on the internet. Restricting Pages visibility to organization members needs GitHub Enterprise Cloud. Check with IT before enabling Pages for anything that shouldn't be public.

## Hosting on Henry Schein servers

The site is static and every URL in it is relative, so it works under any path (tested under `/gep-icon-library/`).

1. Open the latest successful **Build and deploy** run and download **gep-icon-library-site**.
2. Unzip and copy the contents to the hosting location (currently `https://www.henryschein.com/us-en/images/gep-icon-library/`), replacing the old files.
3. Check the page loads and the Tabler tab works.

Caching: asset URLs in the built `index.html` carry `?v=<buildId>` and the viewer adds the same token when it loads the sprite and config, so a new build is picked up even with long cache lifetimes. Copy-ready code points at the production sprite with its own content hash (`…/dist/hs-icons-master.svg?v=<hash>#id`), and background code points at `https://assets.henryschein.com/<file>.svg?v=<hash>`. The hash changes only when that file's contents change, so henryschein.com's cache serves the new file to snippets copied after an update. Snippets already pasted into pages keep their old `?v=` and get updates only when that cache expires, or when they are copied again.

CORS: `<use href>` only works with sprites on the **same origin**, so pages on other domains must host or proxy the sprite. The background generator loads backgrounds from `https://assets.henryschein.com/` as CSS masks, which needs `Access-Control-Allow-Origin` on that server for whichever origin hosts the viewer. This wasn't testable from here: please confirm it on the final host.

## Rollback

- **Bad asset merged:** revert the pull request on GitHub (**Revert** button), merge the revert, and the site rebuilds.
- **Pages:** re-run **Build and deploy** on an earlier commit (Actions → the run → *Re-run all jobs*), or revert as above.
- **Henry Schein hosting:** keep the previous `gep-icon-library-site` artifact (90 days) and copy it back.

## Moving the repository to the Henry Schein organization

Nothing in the workflows names the owner; they use `github.repository`. Steps (needs an owner of both accounts or an org admin):

1. Settings → General → Danger Zone → **Transfer ownership**, and choose the Henry Schein organization (you need permission to create repositories there).
2. In the new location: re-apply branch protection and the Pages source (variables and environments don't always carry over), and grant team access.
3. GitHub redirects old URLs, but update bookmarks and local clones: `git remote set-url origin <new-url>`.
4. Check the organization's base permission and team access so that only you can write, then run **Build and deploy** once by hand.
