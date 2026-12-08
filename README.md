# GEP Icon Library

A comprehensive icon management system for GEP with visual generation, customization, and organizational tools.

**Live Demo:** https://www.henryschein.com/us-en/images/gep-icon-library/ (for designers)

This repository is for developers who want to clone, modify, and run the tool locally.

> **Adding icons or wireblocks** is done by the library maintainer: see [docs/ADDING-ASSETS.md](docs/ADDING-ASSETS.md). The build, validation rules, GitHub setup, deployment and rollback are in [docs/ASSET-PIPELINE.md](docs/ASSET-PIPELINE.md).

## 📋 Overview

GEP Icon Library is a complete icon management solution that allows you to:
- **Generate SVG sprite sheets** from individual icon files
- **Customize icons** with colors, scales, rotations, and effects
- **Organize icons** with categories and searchable tags
- **Manage metadata** through an intuitive tag manager interface
- **Export reusable CSS** for implementing icons in applications

---

## 🎯 Key Features

### 1. **Icon Viewer & Customizer**
- Browse icons organized by category (Pictographs, UI Icons, Wireblocks, Non-scaling)
- Preview icons with real-time customization:
  - Color selection from an extensive GEP color palette
  - Scale adjustment (100-200%)
  - Positioning controls (horizontal/vertical)
  - Rotation angles
  - Opacity levels
  - Mobile display toggles
- Search functionality to find icons by name or tags
- Copy individual icon CSS or bulk export

### 2. **Tag Manager Interface**
- Visually manage icon metadata
- Add/edit categories for each icon
- Create and assign searchable tags
- Saves your edits in this browser (localStorage) until you download `icon-tags.json`
- Upload an existing `icon-tags.json` to continue from it
- It can't write to the repository: commit the downloaded file (or upload it in a pull request)

### 3. **Validated Sprite Build**
- `python/build.py` builds the sprite, viewer config and QA report from `svg/` (the same build CI runs)
- Treats every SVG as untrusted: unsafe or broken files are rejected, safe clean-up is applied to the published copy only
- Deterministic output, cache-busting build id, optional deployable site (`--site`)
- `python/generate.py` is an interactive wrapper around it

### 4. **Third-party icons**
- [Tabler Icons](https://tabler.io/icons) (MIT) are vendored in `svg/tabler/` and built into their own sprite, loaded only when the Tabler tab is opened

---

## 📁 Project Structure

```
gep-icon-library/
├── index.html              # Main icon viewer & customizer interface
├── tag-manager.html        # Tag and category management UI
├── python/
│   ├── build.py            # Validated, non-interactive build (used by CI)
│   ├── generate.py         # Interactive wrapper around build.py
│   ├── pipeline-config.json# Folders, prefixes, limits, colors
│   ├── gep_icons/          # Validator, build and report modules
│   ├── vendor_tabler.py    # Downloads and pins Tabler Icons
│   ├── import_figma.py     # Imports Figma exports into svg/pictographs
│   ├── render_report.py    # Re-renders the QA summary
│   └── helpers/            # Older one-off utility scripts
│       ├── background.py
│       ├── category-generator.py
│       ├── check_icons.py
│       ├── convert-tags-format.py
│       ├── create-sprite.py
│       ├── icon_recolor-for-ui.py
│       ├── identify-duplicates.py
│       ├── non-scaling-stroke.py
│       ├── recolor_svg-cssmethod.py
│       └── remove-svg-dimensions.py
├── script/
│   ├── main.js             # Main application logic (cards, filters, exports)
│   ├── site.js             # Hero, counts, Tabler tab, modal focus
│   └── highlight.js        # Syntax highlighting
├── styles/
│   ├── main.css            # Application styling (cards)
│   └── site.css            # Hero, setup bar, library heading
├── svg/                    # Source icon files
│   ├── pictographs/
│   ├── ui icons/
│   ├── wireblocks/
│   ├── non-scaling/        # Wireblock backgrounds (served from the DAM)
│   └── tabler/             # Vendored Tabler Icons (MIT)
├── dist/                   # Built sprite + config (snapshot for local dev; CI rebuilds)
├── tests/                  # pytest suite, fixtures, browser smoke + visual checks
├── docs/                   # Pipeline docs and import records
├── .github/workflows/      # validate.yml (PRs), deploy.yml (main)
├── meta/                   # Metadata & assets
└── zbackup/               # Backup configurations
```

---

## 🚀 Getting Started

### Prerequisites
Before you begin, ensure you have the following installed:
- **Node.js & npm** - Required to run the local server ([install](https://nodejs.org/))
- **Python 3.6+** - Required for sprite generation

### View Icons Locally
1. Install dependencies:
   ```bash
   npm install -g serve
   ```

2. Start the local server from the project directory:
   ```bash
   npx serve
   ```

3. Open your browser and navigate to the URL shown (typically `http://localhost:3000`)

4. Access the icon viewer at `http://localhost:3000/index.html`

5. Select icon categories from the dropdown, search for specific icons, customize them with colors and positioning, and copy CSS

### Manage Icon Metadata
1. Navigate to `http://localhost:3000/tag-manager.html` (while server is running)
2. Search for icons by filename
3. Add categories and tags for organization
4. Edits are kept in this browser until you click **Download icon-tags.json**. Replace `dist/icon-tags.json` with the download and commit it (or upload it in a pull request)

### Build the Sprite
```bash
python -m venv .venv
.venv/Scripts/pip install -r requirements-dev.txt     # macOS/Linux: .venv/bin/pip
.venv/Scripts/python python/build.py --out . --report-dir qa
```
This validates every file in `svg/`, rewrites `dist/` and writes a QA report to `qa/` (`qa/review/index.html` shows before/after previews). Source SVGs are never modified. `python python/generate.py` does the same with a prompt.

Run the tests with `python -m pytest -q tests/python` and, with Node 22+ and Chrome or Edge installed, `python python/build.py --out _site --site && node tests/browser/smoke.mjs _site`.

---

## 📊 Data Structure

### icon-tags.json Format

Icons are organized with metadata stored in `icon-tags.json`:

```json
{
  "Business_110": {
    "tags": [
      "plug",
      "outlet",
      "socket",
      "connect",
      "connection",
      "power",
      "connectivity"
    ],
    "categories": [
      "business",
      "product"
    ]
  },
  "Business_Administration": {
    "tags": [
      "gear",
      "settings",
      "configuration",
      "admin",
      "manage"
    ],
    "categories": [
      "business",
      "corporate"
    ]
  }
}
      "protection",
      "ppe"
    ],
    "categories": [
      "medical",
      "product"
    ]
}
```

Each icon entry contains:
- **tags**: Array of searchable keywords (5-15 descriptive terms)
- **categories**: Array of organizational buckets (1-3 broad categories)

---

## 🎨 Color Palette

The system includes an extensive GEP color library organized into groups:

### Quick Colors (Primary)
- `hs-blue` (#0072BC)
- `hs-dark-blue` (#002F6E)
- `hs-light-blue` (#3DB5E6)
- `hs-green` (#008996)
- `hs-red` (#ED1C24)
- `hs-orange` (#F28B00)
- `hs-violet` (#831A5B)

### Extended Palette
Each primary color includes shade variations:
- `-s1`: Shade (darker)
- `-t1` through `-t4`: Tints (lighter variations)

### Neutrals
- `hs-dark-gray` (#474F50)
- `hs-gray` (#6B6F70)
- `hs-light-gray-1` (#F7F7F6)
- `hs-light-gray-2` (#E6E6E6)
- `hs-black` (#000000)
- `hs-white` (#FFFFFF)

---

## 📖 Usage Guide

### For Icon Viewers & Customizers

1. **Start the local server** using `npx serve` (see Getting Started)
2. **Browse icons** by category dropdown
3. **Search** for icons by name, tag, or category
4. **Customize** individual icons:
   - Select color from palette
   - Adjust scale (100-200%)
   - Reposition (horizontal/vertical offset)
   - Rotate to any angle
   - Adjust opacity
   - Toggle mobile visibility
5. **Copy CSS** for individual icons or download master CSS

### For Developers Implementing Icons

1. **Include Master CSS** from the exported styles
2. **Use icon classes** in your HTML:
   ```html
   <svg class="hs-pictograph hs-blue">
     <use href="https://www.henryschein.com/us-en/images/gep-icon-library/dist/hs-icons-master.svg#Business_24-7"></use>
   </svg>
   ```
3. **Apply color classes**:
   ```html
   <svg class="hs-icon hs-icon-lg hs-blue-t4">
     <use href="…/dist/hs-icons-master.svg#thumbs-up"></use>
   </svg>
   ```
4. **Size modifiers**: `hs-icon-sm`, `hs-icon-md`, `hs-icon-lg` (UI icons) and `hs-pictograph-sm`, `-md`, `-lg`

The sprite must be served from the **same origin** as the page (`<use>` doesn't load cross-origin sprites).

### For Icon Management & Tagging

1. **Start the local server** using `npx serve`
2. **Navigate to tag-manager.html** in your browser
3. **Search for icons** by filename
4. **Assign categories** (purple section):
   - Click quick tags for common categories
   - Add custom categories as needed
5. **Add tags** (blue section):
   - Enter descriptive keywords
   - Separate with commas
   - Can include visual, functional, and contextual terms
6. **Download icon-tags.json** - edits live in your browser until you download the file and commit it to `dist/icon-tags.json`

---

## ⚙️ Setup & Configuration

### Prerequisites
- **Node.js & npm** - Required for running the local server ([download](https://nodejs.org/))
- **Python 3.6+** - Required for sprite generation
- Modern web browser (Chrome, Firefox, Safari, Edge)

### Installation

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd gep-icon-library
   ```

2. **Install the serve package** (required for local development):
   ```bash
   npm install -g serve
   ```

3. **Place SVG icons** in appropriate `/svg` subdirectories:
   - `svg/pictographs/` - Illustrative icons
   - `svg/ui icons/` - User interface icons
   - `svg/wireblocks/` - Wireframe/decorative
   - `svg/non-scaling/` - Icons with non-scaling strokes

4. **Build the sprite** (when adding or updating icons):
   ```bash
   python python/build.py --out . --report-dir qa
   ```

5. **Start the local server** from the project root directory:
   ```bash
   npx serve
   ```

6. **Access the tools** in your browser:
   - Icon Viewer & Customizer: `http://localhost:3000/index.html`
   - Tag Manager: `http://localhost:3000/tag-manager.html`

**Important:** The application requires a web server to function properly due to JavaScript modules and local file references. Opening files directly (`file://`) will not work. Always use `npx serve`.

---

## 🛠️ Python Helper Scripts

Located in `python/helpers/`, these utilities assist with icon processing:

- **create-sprite.py** - Core sprite sheet generation
- **category-generator.py** - Bulk category assignment
- **check_icons.py** - Validate icon files
- **identify-duplicates.py** - Find similar/duplicate icons
- **recolor_svg-cssmethod.py** - Apply CSS-based recoloring
- **icon_recolor-for-ui.py** - Convert icons for UI use
- **remove-svg-dimensions.py** - Strip fixed dimensions
- **non-scaling-stroke.py** - Configure stroke scaling
- **convert-tags-format.py** - Transform tag data formats
- **background.py** - Add backgrounds to icons

---

## 🔍 Search & Filter Features

Search runs in the browser (`script/search.js`) over a ranked index of each asset's name, human tags, categories, collection and AI-written description, tags and synonyms (`dist/icon-ai.json`), plus shared synonym groups (`dist/search-synonyms.json`).

- **By meaning**: "tooth cleaning" finds the toothpaste pictograph; "drill" finds handpieces.
- **Forgives typos**: "dentsit" finds Dental_Dentist. Close spellings are used only when a word matches nothing as typed, and the page says so.
- **Joined or split words**: "xray" finds X-Ray.
- **All words must match**. If nothing matches all of them, assets matching some words are shown, with a note.
- `"exact phrase"` requires a phrase; `-word` excludes it.
- **Did you mean**: offered when nothing matches.
- **Refine chips** suggest tags common in the current results.
- **Tab counts** show how many matches each tab has, so a search on the wrong tab is obvious.
- Press `/` to jump to search and `Esc` to clear it.

Filters: categories (pick several), collection, color (single or multicolor), Tabler style (outline or filled), wireblock shape and background version, missing tags, and sort (best match, A–Z, Z–A, collection). The whole state is kept in the URL, so a filtered view can be shared as a link.

### Improving search results
- **Synonyms**: add a group of interchangeable words to `dist/search-synonyms.json` (for example `["drill", "handpiece", "turbine"]`). Avoid short or ambiguous words.
- **Human tags** in `dist/icon-tags.json` always rank above AI data.
- **AI tagging**: see [AI tagging](#-ai-tagging) below.

## 🤖 AI tagging

`python/ai_tags.py` renders each asset to PNG (`tools/render-icons.mjs`), shows the images to Claude (`claude-opus-5-5`) in batches of 8, and records a one-line description, 8–15 tags, synonyms and categories per asset in `dist/icon-ai.json`. Search reads that file directly; it never overwrites human tags.

```bash
pip install -r requirements-ai.txt
ant auth login                          # or set ANTHROPIC_API_KEY
python python/ai_tags.py --dry-run      # list what would be sent, no API calls
python python/ai_tags.py                # assets with no human tags
python python/ai_tags.py --all          # every GEP asset without AI data yet
python python/ai_tags.py --ids Dental_Wax --refresh
python python/ai_tags.py --apply        # copy AI tags into icon-tags.json, untagged assets only
```

Progress is saved after every batch, so an interrupted run can simply be rerun. Entries carry `"reviewed": false`; check them in the diff before committing.

---

## 💾 Export & Sharing

### Individual Icon CSS
1. Customize icon in viewer
2. Click "Copy CSS" button
3. Paste into your stylesheet

### Master CSS Export
1. Click "Export Master CSS" button
2. Includes all color variations and size modifiers
3. Ready to use in production

### Icon Metadata Export
1. In tag-manager.html, click "Download icon-tags.json"
2. Contains all categories and tags
3. Share with team or version control

---

## 🎯 Best Practices

### Tagging Icons
- **Categories** (1-3): Broad organizational buckets (business, medical, product)
- **Tags** (5-15): Specific descriptors (visual, functional, contextual)

### Visual Descriptions
Include what the icon looks like: `gear`, `person`, `heart`, `arrow`, `star`

### Functional Descriptions
Include what the icon represents: `settings`, `admin`, `health`, `navigation`

### Industry/Context Terms
Add domain-specific language: `medical`, `dental`, `equipment`, `product`

---

## 📝 Common Workflows

### Adding New Icons
1. Place SVG files in appropriate `/svg` subdirectory
2. Run `python generate.py`
3. New icons appear in sprite
4. Open tag-manager.html and tag new icons
5. Export updated `icon-tags.json`

### Updating Existing Icons
1. Edit SVG source files
2. Run `python generate.py` to regenerate sprite
3. Tag changes handled separately in tag-manager.html
4. Icon customization settings are independent

### Team Collaboration
1. Each person can tag different icon sets
2. Export individual `icon-tags.json` segments
3. Merge updates in version control
4. All tags combine without conflicts

---

## 🐛 Troubleshooting

### Icons not appearing
- Verify SVG files are in `/svg` subdirectories
- Check that `python/build.py` exited with 0 and read `qa/summary.md`
- Ensure `dist/` folder contains generated files

### Search not working
- Confirm `icon-tags.json`, `icon-ai.json` and `search-synonyms.json` load (browser Network tab)
- Check browser console for errors
- Verify JSON syntax in `icon-tags.json`

### Categories not showing
- Open tag-manager.html and add categories
- Export `icon-tags.json` to `/dist` folder
- Refresh index.html browser page

### CSS not copying
- Check browser console permissions
- Ensure JavaScript is enabled
- Try copying from different icon

---

## 📄 License

See [LICENSE](LICENSE) file for details.

---

## 🤝 Maintenance

This library is maintained by one person; assets are added only by the maintainer (see [docs/ADDING-ASSETS.md](docs/ADDING-ASSETS.md)). Every pull request runs the **Validate assets** workflow: the build, unit tests and a browser smoke test.

---

## 📞 Support

For issues or questions:
1. Check the embedded help (? button in index.html)
2. Review troubleshooting section above
3. Inspect browser console for error messages
4. Verify all files are in correct locations

### Data Flow

```
Tag Manager
    ↓
icon-tags.json
    ↓
Main Viewer (loads on startup)
    ↓
Category dropdown populated
    ↓
User filters/searches
    ↓
Icons filtered by categories & tags
```

---

## ❓ FAQ

**Q: How are categories different from tags?**
A: Categories are broad organizational buckets (business, medical). Tags are specific descriptors (gear, gloves, settings).

**Q: Can an icon have multiple categories?**
A: Yes! That's the benefit. An icon can be in "business" AND "product" AND "corporate".

**Q: Will running Python overwrite my categories/tags?**
A: No. The build copies icon-tags.json unchanged; it only checks it and lists untagged assets.

**Q: How do I add a new category?**
A: Just type it in the category input in the tag manager. It will appear in the dropdown automatically.

**Q: What if I don't tag an icon?**
A: It won't appear when filtering by category, but will still show in "All Categories" and can be found by name.

**Q: How do I backup my tags?**
A: Click "Download icon-tags.json" regularly. Save to Git or cloud storage.

**Q: Can I edit the JSON file directly?**
A: Yes! It's just JSON. But the tag manager is safer and easier.

**Q: Why do I need npx serve?**
A: The viewer fetches the sprite and JSON files, which browsers block for `file://` pages. Opening files directly in the browser won't work correctly.