let currentConfig = null;
let spriteText = '';
let observer = null;
let debounceTimer;
let currentTab = 'pictograph'; // Track current tab - default to Pictographs

// 1. CALCULATE DYNAMIC BASE PATH (works at a domain root, a GitHub Pages project path or a nested folder)
const baseUrl = new URL('.', window.location.href).href;
let iconTagsData = null; // Will store the icon-tags.json data

// Build-time version (cache-busting) and per-library sprite data
let assetVersion = '';            // '?v=<buildId>' once the config is loaded
const spriteTexts = {};           // sprite file URL -> sprite text (for SVG/PNG downloads)
const loadedLibraries = {};       // library type -> Promise
const iconIndex = new Map();      // id -> icon entry

function resolveUrl(path) {
    return new URL(path, baseUrl).href;
}

// URL used to render previews on this page (versioned so a new build is never served from a stale cache)
function renderSpriteUrl(item) {
    return (item && item.spriteUrl ? item.spriteUrl : currentConfig.spriteUrl) + assetVersion;
}

// URL shown in copy-ready code. Pages that use the icons reference the production sprite, because
// SVG <use> only works with a same-origin file.
function snippetSpriteUrl(item) {
    if (item && item.publicSpriteUrl) return item.publicSpriteUrl;
    if (item && item.spriteUrl) return item.spriteUrl;
    return currentConfig.publicSpriteUrl || currentConfig.spriteUrl;
}

async function getSpriteText(item) {
    const url = item && item.spriteUrl ? item.spriteUrl : currentConfig.spriteFile;
    if (spriteTexts[url] === undefined) {
        const response = await fetch(url + assetVersion);
        spriteTexts[url] = await response.text();
    }
    return spriteTexts[url];
}

// Loads an extra icon set (e.g. Tabler Icons) with its own sprite the first time its tab opens.
function loadLibrary(type) {
    const lib = (currentConfig.libraries || []).find(l => l.type === type);
    if (!lib) return Promise.resolve(false);
    if (!loadedLibraries[type]) {
        loadedLibraries[type] = (async () => {
            const cfg = await (await fetch(resolveUrl(lib.config) + assetVersion)).json();
            const spriteUrl = resolveUrl(cfg.spriteUrl);
            cfg.icons.forEach(icon => {
                icon.spriteUrl = spriteUrl;
                icon.publicSpriteUrl = cfg.publicSpriteUrl || null;
                currentConfig.icons.push(icon);
                iconIndex.set(icon.id, icon);
            });
            if (lib.tags) {
                try {
                    const tags = await (await fetch(resolveUrl(lib.tags) + assetVersion)).json();
                    iconTagsData = iconTagsData || {};
                    for (const [id, entry] of Object.entries(tags)) {
                        if (!iconTagsData[id]) iconTagsData[id] = entry; // never overrides curated GEP tags
                    }
                } catch (e) { console.log('Library tags not available:', e.message); }
            }
            return true;
        })().catch(e => { delete loadedLibraries[type]; throw e; });
    }
    return loadedLibraries[type];
}



// Reset settings to defaults
function resetToDefaults(safeId) {
    const card = document.getElementById(`card-${safeId}`);
    
    // Update all inputs and sliders to default values
    document.getElementById(`scale-${safeId}`).value = 150;
    document.getElementById(`scale-input-${safeId}`).value = 150;
    
    document.getElementById(`h-pos-${safeId}`).value = 10;
    document.getElementById(`h-pos-input-${safeId}`).value = 10;
    
    document.getElementById(`v-pos-${safeId}`).value = -25;
    document.getElementById(`v-pos-input-${safeId}`).value = -25;
    
    document.getElementById(`rotation-${safeId}`).value = 0;
    document.getElementById(`rotation-input-${safeId}`).value = 0;
    
    document.getElementById(`opacity-${safeId}`).value = 60;
    document.getElementById(`opacity-input-${safeId}`).value = 60;
    
    document.getElementById(`hide-mobile-${safeId}`).checked = false;
    
    // Reset second wireblock controls
    const showTwoCheckbox = document.getElementById(`show-two-${safeId}`);
    if (showTwoCheckbox) {
        showTwoCheckbox.checked = false;
        const controls = document.getElementById(`second-wireblock-controls-${safeId}`);
        if (controls) controls.style.display = 'none';
    }
    
    const scale2 = document.getElementById(`scale2-${safeId}`);
    if (scale2) {
        scale2.value = 150;
        document.getElementById(`scale2-input-${safeId}`).value = 150;
        document.getElementById(`h-pos2-${safeId}`).value = 50;
        document.getElementById(`h-pos2-input-${safeId}`).value = 50;
        document.getElementById(`v-pos2-${safeId}`).value = -25;
        document.getElementById(`v-pos2-input-${safeId}`).value = -25;
        document.getElementById(`rotation2-${safeId}`).value = 0;
        document.getElementById(`rotation2-input-${safeId}`).value = 0;
        document.getElementById(`opacity2-${safeId}`).value = 60;
        document.getElementById(`opacity2-input-${safeId}`).value = 60;
    }
    
    // Reset colors
    card.dataset.currentColor = 'hs-blue';
    card.dataset.currentHex = '#0072BC';
    
    // Update the mask
    updateMask(card.dataset.id, 'hs-blue', '#0072BC', card.dataset.path);
}

// Increment/Decrement functions
function incrementValue(safeId, controlName, step = 1) {
    const input = document.getElementById(`${controlName}-input-${safeId}`);
    const slider = document.getElementById(`${controlName}-${safeId}`);
    
    let currentValue = parseInt(input.value) || 0;
    let min = parseInt(slider.min);
    let max = parseInt(slider.max);
    
    let newValue = currentValue + step;
    newValue = Math.max(min, Math.min(max, newValue));
    
    input.value = newValue;
    slider.value = newValue;
    
    // Trigger the appropriate update function
    const updateFunctions = {
        'scale': updateMaskScaleFromInput,
        'h-pos': updateMaskPositionFromInput,
        'v-pos': updateMaskPositionFromInput,
        'rotation': updateMaskRotationFromInput,
        'opacity': updateMaskOpacityFromInput
    };
    
    if (updateFunctions[controlName]) {
        updateFunctions[controlName](safeId);
    }
}

function decrementValue(safeId, controlName, step = 1) {
    incrementValue(safeId, controlName, -step);
}

function formatColorLabel(cls) {
    // Remove 'hs-' prefix
    let label = cls.replace('hs-', '');
    
    // Handle tint variations (t1, t2, t3, t4)
    const tintMatch = label.match(/-t(\d)$/);
    if (tintMatch) {
        label = label.replace(/-t\d$/, '');
        const tintNumber = tintMatch[1];
        
        // Capitalize each word
        label = label.split('-').map(word => 
            word.charAt(0).toUpperCase() + word.slice(1)
        ).join(' ');
        
        return `${label} Tint ${tintNumber}`;
    }
    
    // Handle shade variations (s1, s2, s3, s4)
    const shadeMatch = label.match(/-s(\d)$/);
    if (shadeMatch) {
        label = label.replace(/-s\d$/, '');
        const shadeNumber = shadeMatch[1];
        
        // Capitalize each word
        label = label.split('-').map(word => 
            word.charAt(0).toUpperCase() + word.slice(1)
        ).join(' ');
        
        return `${label} Shade ${shadeNumber}`;
    }
    
    // For non-tint/shade colors, just capitalize
    return label.split('-').map(word => 
        word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
}

// *** UPDATED: Load tags and categories from separate icon-tags.json file ***
async function loadIconTags() {
    try {
        const response = await fetch('./dist/icon-tags.json' + assetVersion);
        if (response.ok) {
            iconTagsData = await response.json();
            console.log('Loaded icon tags & categories from icon-tags.json');
        } else {
            console.log('No icon-tags.json file found (tags/categories feature optional)');
        }
    } catch (e) {
        console.log('Tags file not available:', e.message);
    }
}


// --- SYSTEM LOGIC ---
async function loadConfig() {
    const configFile = document.getElementById('config-file').value;
    try {
        const response = await fetch(configFile);
        currentConfig = await response.json();

        if (currentConfig.spriteUrl.startsWith('.')) {
            currentConfig.spriteUrl = currentConfig.spriteUrl.replace(/^\./, baseUrl).replace(/\/+/g, '/').replace(':/', '://');
        }
        if (currentConfig.spriteFile.startsWith('.')) {
            currentConfig.spriteFile = currentConfig.spriteFile.replace(/^\./, baseUrl).replace(/\/+/g, '/').replace(':/', '://');
        }
        assetVersion = currentConfig.buildId ? `?v=${encodeURIComponent(currentConfig.buildId)}` : '';
        currentConfig.icons.forEach(icon => iconIndex.set(icon.id, icon));

        const spriteInfo = document.getElementById('sprite-info');
        if (spriteInfo) {
            const shown = snippetSpriteUrl();
            spriteInfo.textContent = 'Sprite URL: ';
            const link = document.createElement('a');
            link.href = shown;
            link.textContent = shown;
            spriteInfo.appendChild(link);
        }

        // INITIALIZE GLOBAL LIST
        filteredIconsGlobal = currentConfig.icons;

        await loadSprite();
        
        // *** Load tags & categories from separate file ***
        await loadIconTags();
        await loadSearchData();

        const urlState = applyUrlState();
        setupFilters();
        
        // Show tab navigation immediately
        const tabNav = document.getElementById('tab-navigation');
        if (tabNav) {
            tabNav.style.display = 'flex';
        }
        
        // Make sure the correct tab is active on load
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
        });
        
        // Set pictograph as active
        const pictographBtn = document.querySelector('.tab-btn');
        if (pictographBtn) pictographBtn.classList.add('active');
        
        const pictographTab = document.getElementById('pictograph-tab');
        if (pictographTab) pictographTab.classList.add('active');
        
        // Initial render: the default tab, or the tab and filters from a shared link
        if (urlState.tab !== 'pictograph') {
            switchTab(urlState.tab, { keepFilters: true, collection: urlState.collection });
        } else {
            if (urlState.collection) document.getElementById('collection-filter').value = urlState.collection;
            runFilters();
        }

        const masterCss = document.getElementById('master-css-code');
        if (masterCss && typeof hljs !== 'undefined') {
            masterCss.className = 'language-css';
            hljs.highlightElement(masterCss);
        }

        // Let the page shell (hero, counts, extra tabs) know the data is ready.
        if (typeof window.onLibraryConfigLoaded === 'function') window.onLibraryConfigLoaded(currentConfig);
        
    } catch (e) { 
        console.error("Config load failed", e);
        const errorContainer = document.getElementById('error-container');
        if (errorContainer) {
            const box = document.createElement('div');
            box.style.cssText = 'color: red; padding: 20px;';
            box.textContent = `Error loading config: ${e.message}`;
            errorContainer.replaceChildren(box);
        }
    }
}

async function loadSprite() {
    const response = await fetch(currentConfig.spriteFile + assetVersion);
    spriteText = await response.text();
    spriteTexts[currentConfig.spriteFile] = spriteText;
    // The sprite comes from this site's own validated build. It is kept for downloads only;
    // previews reference the sprite file through <use>.
    document.getElementById('sprite-container').innerHTML = spriteText;
}

// --- PAGINATION STATE ---
let PAGE_SIZE = 20;
let itemsToShow = 20;
let filteredIconsGlobal = [];

function updatePageSize() {
    const selector = document.getElementById('page-size-filter');
    const rawValue = selector.value;

    if (rawValue === "all") {
        PAGE_SIZE = filteredIconsGlobal.length;  // show everything
    } else {
        PAGE_SIZE = parseInt(rawValue);
    }

    itemsToShow = PAGE_SIZE;

    renderIcons(true);
}


// ==========================================================================
// SEARCH & FILTERS
// Ranking lives in script/search.js (GEPSearch). This section owns the filter controls,
// facet counts, URL state and keyboard shortcuts, then hands the result list to renderIcons().
// ==========================================================================
const TAB_TYPES = { pictograph: 'pictograph', ui: 'UI', wireblock: 'wireblock', tabler: 'tabler' };
const BACKGROUND_PREFIX = 'HS_US_EN_Wireblock_non-scaling-stroke-2_';
const selectedCategories = new Set();
let searchData = { ai: {}, synonyms: [] };
let searchIndex = null;
let searchIndexKey = '';

async function loadSearchData() {
    const files = (currentConfig && currentConfig.search) || {};
    const get = async (path) => {
        try {
            const r = await fetch(resolveUrl(path) + assetVersion);
            return r.ok ? await r.json() : null;
        } catch (e) { return null; }
    };
    const [ai, syn] = await Promise.all([files.ai ? get(files.ai) : null, files.synonyms ? get(files.synonyms) : null]);
    searchData = { ai: (ai && ai.assets) || {}, synonyms: (syn && syn.groups) || [] };
}

function getSearchIndex() {
    const items = currentConfig.icons.filter(i => i.type !== 'background');
    const key = `${items.length}:${Object.keys(iconTagsData || {}).length}`;
    if (!searchIndex || key !== searchIndexKey) {
        searchIndex = GEPSearch.createIndex(items, { tags: iconTagsData || {}, ai: searchData.ai, synonyms: searchData.synonyms });
        searchIndexKey = key;
    }
    return searchIndex;
}

const UPPER_WORDS = new Set(['hs', 'ui', 'ppe', 'asc', 'ems', 'uk', 'us', 'eu', 'cad', 'cam']);
function titleCase(s) {
    return String(s).split(/[-\s]+/).map(w => UPPER_WORDS.has(w.toLowerCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function readFilters() {
    const val = (id, dflt) => { const el = document.getElementById(id); return el ? el.value : dflt; };
    const checked = (id) => { const el = document.getElementById(id); return !!(el && el.checked && !el.closest('[hidden]')); };
    const visible = (id) => { const el = document.getElementById(id); return el && !el.hidden; };
    return {
        q: val('search-input', '').trim(),
        sort: val('sort-filter', 'relevance'),
        collection: visible('facet-collection') ? val('collection-filter', 'all') : 'all',
        palette: visible('facet-palette') ? val('palette-filter', 'all') : 'all',
        style: visible('facet-style') ? val('style-filter', 'all') : 'all',
        shape: visible('facet-shape') ? val('shape-filter', 'all') : 'all',
        background: checked('background-filter'),
        untagged: checked('untagged-filter'),
    };
}

function shapeOf(item) {
    const p = String(item.viewBox || '').split(/[\s,]+/).map(Number);
    if (p.length !== 4 || !p[2] || !p[3]) return 'square';
    const r = p[2] / p[3];
    return r > 1.15 ? 'wide' : r < 0.87 ? 'tall' : 'square';
}

function passesFacets(doc, f) {
    const item = doc.item;
    if (f.collection !== 'all' && doc.group !== f.collection) return false;
    if (f.palette !== 'all' && (item.palette || 'mono') !== f.palette) return false;
    if (f.style !== 'all' && (/-filled$/.test(item.id) ? 'filled' : 'outline') !== f.style) return false;
    if (f.shape !== 'all' && shapeOf(item) !== f.shape) return false;
    if (f.background && !iconIndex.has(BACKGROUND_PREFIX + item.id)) return false;
    if (f.untagged && doc.tagged) return false;
    return true;
}

// Show only the facets that mean something on this tab, and fill the collection list.
function setupFacetsForTab() {
    const type = TAB_TYPES[currentTab];
    const idx = getSearchIndex();
    const docs = idx.docs.filter(d => d.item.type === type);
    const groups = new Map();
    docs.forEach(d => { if (d.group) groups.set(d.group, (groups.get(d.group) || 0) + 1); });
    const col = document.getElementById('collection-filter');
    const prev = col.value;
    col.replaceChildren(new Option('All collections', 'all'));
    [...groups].sort((a, b) => a[0].localeCompare(b[0])).forEach(([g, n]) => col.add(new Option(`${titleCase(g)} (${n})`, g)));
    col.value = groups.has(prev) ? prev : 'all';
    document.getElementById('facet-collection').hidden = groups.size < 2;
    document.getElementById('facet-palette').hidden = !docs.some(d => d.item.palette === 'multi');
    document.getElementById('facet-style').hidden = type !== 'tabler';
    document.getElementById('facet-shape').hidden = type !== 'wireblock';
    document.getElementById('facet-background').hidden = type !== 'wireblock';
}

// Kept for compatibility: called once the config and tags are loaded.
function setupFilters() {
    setupFacetsForTab();
    document.getElementById('filter-container').hidden = false;
}

const CATEGORY_LIMIT = 8;
let categoriesExpanded = false;

// Categories match with OR (an asset in any selected category). Counts are for the current
// search and other filters, before the category selection itself is applied.
function renderCategoryChips(idx, hits) {
    const wrap = document.getElementById('category-chips');
    const counts = new Map();
    hits.forEach(h => idx.docs[h.i].categories.forEach(c => counts.set(c, (counts.get(c) || 0) + 1)));
    selectedCategories.forEach(c => { if (!counts.has(c)) counts.set(c, 0); });
    const list = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.category : null;
    const visible = categoriesExpanded ? list : list.filter(([c], i) => i < CATEGORY_LIMIT || selectedCategories.has(c));
    wrap.replaceChildren(...visible.map(([c, n]) => {
        const label = document.createElement('label');
        label.className = 'check';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = selectedCategories.has(c);
        input.dataset.category = c;
        input.addEventListener('change', () => {
            input.checked ? selectedCategories.add(c) : selectedCategories.delete(c);
            runFilters();
        });
        const name = document.createElement('span');
        name.textContent = titleCase(c);
        const count = document.createElement('span');
        count.className = 'check-count';
        count.textContent = n.toLocaleString();
        label.append(input, name, count);
        return label;
    }));
    if (focused) wrap.querySelector(`[data-category="${CSS.escape(focused)}"]`)?.focus();
    const more = document.getElementById('category-more');
    more.hidden = list.length <= CATEGORY_LIMIT;
    more.textContent = categoriesExpanded ? 'Show fewer' : `Show all ${list.length} categories`;
    more.setAttribute('aria-expanded', String(categoriesExpanded));
    document.getElementById('category-chips-wrap').hidden = list.length === 0;
}

function toggleCategoryList() {
    categoriesExpanded = !categoriesExpanded;
    runFilters();
    document.getElementById('category-more').focus();
}

// Filters other than search and sort, as removable chips. Each entry knows how to undo itself.
function activeFilterList(f) {
    const list = [];
    const optionText = (id) => { const el = document.getElementById(id); return el.options[el.selectedIndex].text.replace(/\s*\(\d[\d,]*\)$/, ''); };
    const resetSelect = (id) => () => { document.getElementById(id).value = 'all'; };
    if (f.collection !== 'all') list.push({ label: `Collection: ${optionText('collection-filter')}`, clear: resetSelect('collection-filter') });
    if (f.palette !== 'all') list.push({ label: `Color: ${optionText('palette-filter')}`, clear: resetSelect('palette-filter') });
    if (f.style !== 'all') list.push({ label: `Style: ${optionText('style-filter')}`, clear: resetSelect('style-filter') });
    if (f.shape !== 'all') list.push({ label: `Shape: ${optionText('shape-filter')}`, clear: resetSelect('shape-filter') });
    if (f.background) list.push({ label: 'Has a background version', clear: () => { document.getElementById('background-filter').checked = false; } });
    selectedCategories.forEach(c => list.push({ label: titleCase(c), clear: () => selectedCategories.delete(c) }));
    if (f.untagged) list.push({ label: 'Missing tags', clear: () => { document.getElementById('untagged-filter').checked = false; } });
    return list;
}

function renderActiveFilters(list) {
    const box = document.getElementById('active-filters');
    box.hidden = list.length === 0;
    if (!list.length) { box.replaceChildren(); return; }
    const chips = list.map(item => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'filter-chip';
        b.setAttribute('aria-label', `Remove filter: ${item.label}`);
        b.append(item.label);
        b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 7l10 10M17 7 7 17"/></svg>');
        b.addEventListener('click', () => {
            item.clear();
            runFilters();
            (document.querySelector('#active-filters .filter-chip') || document.getElementById('search-input')).focus();
        });
        return b;
    });
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'text-btn';
    clear.textContent = 'Clear filters';
    clear.addEventListener('click', () => { clearFilters(); document.getElementById('search-input').focus(); });
    box.replaceChildren(...chips, clear);
}

function renderFeedback(res, f, shown) {
    const fb = document.getElementById('search-feedback');
    fb.replaceChildren();
    const say = (...parts) => { const p = document.createElement('span'); p.append(...parts); fb.append(p); };
    if (res.suggestion) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'link-button';
        b.textContent = res.suggestion;
        b.addEventListener('click', () => { document.getElementById('search-input').value = res.suggestion; runFilters(); });
        say('Did you mean ', b, '?');
    }
    if (res.mode === 'any' && shown) say('Nothing matches every word, so these match some of them.');
    if (res.fuzzy && res.fuzzy.length && shown) say(`Including close spellings of “${res.fuzzy.join('”, “')}”.`);
}

function renderRelated(idx, hits, res) {
    const box = document.getElementById('related-tags');
    const tags = res.mode === 'browse' ? [] : GEPSearch.relatedTags(idx, hits, res.terms);
    box.hidden = tags.length === 0;
    if (!tags.length) { box.replaceChildren(); return; }
    const label = document.createElement('span');
    label.className = 'related-label';
    label.textContent = 'Refine:';
    box.replaceChildren(label, ...tags.map(t => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip chip-quiet';
        b.textContent = `+ ${t}`;
        b.addEventListener('click', () => {
            const input = document.getElementById('search-input');
            input.value = `${input.value.trim()} ${/\s/.test(t) ? `"${t}"` : t}`.trim();
            runFilters();
        });
        return b;
    }));
}

function updateTabCounts(idx, q, f) {
    // One search across every set, then count per type (cheaper than one search per tab).
    const perType = {};
    if (q) GEPSearch.search(idx, q, null).hits.forEach(h => { const t = idx.docs[h.i].item.type; perType[t] = (perType[t] || 0) + 1; });
    document.querySelectorAll('.tab-btn').forEach(btn => {
        const tab = (btn.getAttribute('onclick') || '').match(/'(\w+)'/)?.[1];
        let span = btn.querySelector('.tab-count');
        if (!span) { span = document.createElement('span'); span.className = 'tab-count'; btn.append(span); }
        span.textContent = '';
        if (!q || !tab) return;
        const type = TAB_TYPES[tab];
        if (!idx.docs.some(d => d.item.type === type)) return; // set not loaded yet
        const n = perType[type] || 0;
        span.textContent = n.toLocaleString();
        span.setAttribute('aria-label', `${n} matches`);
    });
}

function syncUrl(f) {
    const p = new URLSearchParams();
    if (currentTab !== 'pictograph') p.set('tab', currentTab);
    if (f.q) p.set('q', f.q);
    if (selectedCategories.size) p.set('cat', [...selectedCategories].join(','));
    if (f.collection !== 'all') p.set('collection', f.collection);
    if (f.palette !== 'all') p.set('color', f.palette);
    if (f.style !== 'all') p.set('style', f.style);
    if (f.shape !== 'all') p.set('shape', f.shape);
    if (f.background) p.set('background', '1');
    if (f.untagged) p.set('untagged', '1');
    if (f.sort !== 'relevance') p.set('sort', f.sort);
    const qs = p.toString();
    const url = `${location.pathname}${qs ? '?' + qs : ''}${location.hash}`;
    if (url !== `${location.pathname}${location.search}${location.hash}`) history.replaceState(null, '', url);
}

// Restores filters from the address bar (shareable links). Returns the tab to open.
function applyUrlState() {
    const p = new URLSearchParams(location.search);
    const set = (id, v) => { const el = document.getElementById(id); if (el && v != null) el.value = v; };
    set('search-input', p.get('q'));
    set('sort-filter', p.get('sort'));
    set('palette-filter', p.get('color'));
    set('style-filter', p.get('style'));
    set('shape-filter', p.get('shape'));
    if (p.get('background')) document.getElementById('background-filter').checked = true;
    if (p.get('untagged')) document.getElementById('untagged-filter').checked = true;
    (p.get('cat') || '').split(',').filter(Boolean).forEach(c => selectedCategories.add(c));
    const tab = p.get('tab');
    // An old link to a tab whose library isn't in this build (e.g. Tabler, currently disabled) opens Pictographs.
    const usable = TAB_TYPES[tab] && (currentConfig.icons.some(i => i.type === TAB_TYPES[tab]) ||
        (currentConfig.libraries || []).some(l => l.type === TAB_TYPES[tab]));
    return { tab: usable ? tab : 'pictograph', collection: p.get('collection') };
}

function filtersActive(f) {
    return !!(f.q || selectedCategories.size || f.collection !== 'all' || f.palette !== 'all' || f.style !== 'all' ||
        f.shape !== 'all' || f.background || f.untagged || f.sort !== 'relevance');
}

function filterIcons() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(runFilters, 180);
}

function runFilters() {
    clearTimeout(debounceTimer);
    if (!currentConfig || typeof GEPSearch === 'undefined') return;
    const idx = getSearchIndex();
    const type = TAB_TYPES[currentTab];
    const f = readFilters();

    const allowed = new Uint8Array(idx.docs.length);
    idx.docs.forEach((d, i) => { allowed[i] = d.item.type === type && passesFacets(d, f) ? 1 : 0; });
    const res = GEPSearch.search(idx, f.q, allowed);
    renderCategoryChips(idx, res.hits);

    let hits = res.hits;
    if (selectedCategories.size) hits = hits.filter(h => idx.docs[h.i].categories.some(c => selectedCategories.has(c)));
    const byName = (a, b) => idx.docs[a.i].name.localeCompare(idx.docs[b.i].name, undefined, { numeric: true });
    if (f.sort === 'az') hits = [...hits].sort(byName);
    else if (f.sort === 'za') hits = [...hits].sort((a, b) => byName(b, a));
    else if (f.sort === 'collection') hits = [...hits].sort((a, b) => idx.docs[a.i].group.localeCompare(idx.docs[b.i].group) || byName(a, b));
    filteredIconsGlobal = hits.map(h => idx.docs[h.i].item);

    renderFeedback(res, f, hits.length);
    renderRelated(idx, hits, res);
    updateTabCounts(idx, f.q, f);
    const active = filtersActive(f);
    const applied = activeFilterList(f);
    renderActiveFilters(applied);
    document.getElementById('clear-filters').hidden = applied.length === 0;
    const badge = document.getElementById('filter-count');
    badge.hidden = applied.length === 0;
    badge.textContent = applied.length;
    badge.setAttribute('aria-label', `${applied.length} active`);
    syncUrl(f);

    const noResults = document.getElementById('no-results');
    const currentGrid = document.getElementById(`${currentTab}-grid`);
    if (typeof window.onLibraryFiltered === 'function') window.onLibraryFiltered(currentTab, filteredIconsGlobal.length, f.q, active ? 'filtered' : 'all');

    if (filteredIconsGlobal.length === 0) {
        noResults.style.display = 'block';
        if (currentGrid) currentGrid.style.display = 'none';
        const loadMoreBtn = currentGrid?.parentElement?.querySelector('.load-more-btn');
        if (loadMoreBtn) loadMoreBtn.style.display = 'none';
    } else {
        noResults.style.display = 'none';
        if (currentGrid) currentGrid.style.display = 'grid';
        itemsToShow = PAGE_SIZE;
        renderIcons(true);
    }
}

// Clears the sidebar filters but keeps the search text and sort order.
function clearFilters() {
    ['collection-filter', 'palette-filter', 'style-filter', 'shape-filter'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.selectedIndex = 0;
    });
    ['background-filter', 'untagged-filter'].forEach(id => { const el = document.getElementById(id); if (el) el.checked = false; });
    selectedCategories.clear();
    runFilters();
}

// Clears everything: search, sort and filters.
function resetFilters() {
    document.getElementById('search-input').value = '';
    document.getElementById('sort-filter').selectedIndex = 0;
    clearFilters();
}

// Keyboard: "/" jumps to search from anywhere; Escape clears the search box.
document.addEventListener('keydown', (e) => {
    const t = e.target;
    const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey &&
        ![...document.querySelectorAll('.modal')].some(m => m.style.display === 'flex')) {
        const input = document.getElementById('search-input');
        if (input && input.offsetParent !== null) {
            e.preventDefault();
            input.focus();
            input.select();
        }
    } else if (e.key === 'Escape' && t && t.id === 'search-input' && t.value) {
        e.preventDefault();
        t.value = '';
        runFilters();
    }
});

function handleLoadMore() {
    // Get current grid container
    const currentContainer = document.getElementById(`${currentTab}-grid`);

    if (!currentContainer) return;

    // Get the parent tab content
    const tabContent = currentContainer.parentElement;
    
    // Look for existing button in this tab
    const btn = tabContent.querySelector('.load-more-btn');
    
    if (!btn) return;
    
    const originalText = btn.innerHTML;
    
    // Quick visual feedback
    btn.textContent = "Loading…";
    btn.style.opacity = "0.7";
    btn.style.pointerEvents = "none";

    // Small timeout to allow the browser to breathe before rendering
    setTimeout(() => {
        itemsToShow += PAGE_SIZE;
        renderIcons(false);
        
        btn.style.opacity = "1";
        btn.style.pointerEvents = "auto";
    }, 100);
}

function renderIcons(resetGrid = true) {
    const tabNav = document.getElementById('tab-navigation');
    
    // Show tab navigation
    tabNav.style.display = 'flex';
    
    // Get the current grid container
    const currentGrid = document.getElementById(`${currentTab}-grid`);
    
    if (!currentGrid) return;
    
    // Check if grid already has content (returning to a tab)
    const hasExistingContent = currentGrid.children.length > 0;
    
    if (resetGrid) {
        currentGrid.innerHTML = '';
    }

    const start = resetGrid ? 0 : (itemsToShow - PAGE_SIZE);
    const batch = filteredIconsGlobal.slice(start, itemsToShow);

    batch.forEach((i, index) => {
        const card = document.createElement('div');
        const safeId = i.id.replace(/[^a-zA-Z0-9-_]/g, '_');
        card.dataset.id = i.id;
        card.id = `card-${safeId}`;
        card.className = 'card';
        
        // Only animate on first load, not when returning to tab
        if (hasExistingContent && resetGrid) {
            card.style.animation = 'none';
        }
        
        card.className += ' is-loading';
        
        currentGrid.appendChild(card);
        card.innerHTML = `<div class="preview-area"></div>`;
        loadActualContent(card, i);
    });

    updateLoadMoreButton();
}

function updateLoadMoreButton() {
    const remaining = filteredIconsGlobal.length - itemsToShow;
    
    // Get current grid container
    const currentContainer = document.getElementById(`${currentTab}-grid`);

    if (!currentContainer) return;

    // Get the parent tab content
    const tabContent = currentContainer.parentElement;
    
    // Look for existing button in this tab
    let btn = tabContent.querySelector('.load-more-btn');
    
    if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn load-more-btn';
        btn.onclick = handleLoadMore;
        // Append to tab content (after the grid)
        tabContent.appendChild(btn);
    }

    if (remaining > 0) {
        btn.style.display = 'block';
        btn.textContent = `Show more (${remaining.toLocaleString()} remaining)`;
    } else {
        btn.style.display = 'none';
    }
}
function formatBackgroundLabel(id) {
    // Pattern: HS_US_EN_Wireblock_non-scaling-stroke-2_[ACTUAL_NAME]
    // We want to extract just the [ACTUAL_NAME] part
    
    // Use regex to match the prefix pattern and capture everything after it
    const match = id.match(/^HS_US_EN_Wireblock_non-scaling-stroke-\d+_(.+)$/);
    
    if (match && match[1]) {
        return match[1]; // Return the captured group (everything after the prefix)
    }
    
    // Fallback: return the original id if pattern doesn't match
    return id;
}

function loadActualContent(card, item) {
    const safeId = item.id.replace(/[^a-zA-Z0-9-_]/g, '_');
    const isMask = item.type === 'background';
    const typeClass = item.type ? item.type.toLowerCase() : 'general';
    const typeDisplay = item.type ? item.type.charAt(0).toUpperCase() + item.type.slice(1) : 'General';
    
    // Store item data on card for callbacks
    card.dataset.id = item.id;
    card.dataset.currentColor = 'hs-blue';
    card.dataset.currentHex = '#0072BC';
    if (item.path) card.dataset.path = item.path;
    
    if (isMask) {
        card.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; margin-bottom: 0px;">
                <div style="display: flex; gap: 1rem; flex-wrap: wrap;">
                    <div style="width: 200px;">
                        <label style="font-size: 11px; font-weight: bold; color: #002F6E; display: block; margin-bottom: 4px;">WIREBLOCK COLOR</label>
                        ${createColorPicker(safeId, 'wireblock', 'hs-blue', 'updateMask')}
                    </div>
                    <div style="width: 200px;">
                        <label style="font-size: 11px; font-weight: bold; color: #002F6E; display: block; margin-bottom: 4px;">PREVIEW BG COLOR</label>
                        ${createColorPicker(safeId, 'background', 'hs-blue-t1', 'updateMaskBackground')}
                    </div>
                </div>
                 <div>
                    <button onclick="resetToDefaults(\'${safeId}\')" class="download-btn" style="background: #ED1C24; padding: 8px 16px; font-size: 12px; white-space: nowrap;">Reset to Defaults</button>
                    </div>
            </div>

                          

            <div id="preview-wrapper-${safeId}" class="preview-wrapper" style="background-color: #F5F9FC; border-radius: 8px; padding: 0; overflow: hidden; position: relative; height: 360px; margin-bottom: 20px;">
                <div id="preview-bg-${safeId}" class="preview-full-background" style="position: relative; overflow: hidden; z-index: 1; height: 100%; width: 100%;">
                    <div class="preview-maincontent" style="position: relative; z-index: 2; padding: 40px; color: #002F6E;">
                        <h3 style="margin: 0 0 10px 0;">Preview</h3>
                        <p style="margin: 0; opacity: 0.7;">This shows how the wireblock will appear as a background element in the ContentHero component.</p>
                    </div>
                </div>
            </div>
            
            <div class="grid" style="margin-bottom: 20px;">
                <div style="margin-bottom: 15px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                        <label style="font-size: 11px; font-weight: bold; color: #002F6E;">SCALE</label>
                        <div style="display: flex; align-items: center; gap: 4px;">
                            <button onclick="decrementValue(\'${safeId}\', \'scale\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">&ndash;</button>
                            <input type="number" id="scale-input-${safeId}" min="100" max="300" value="150"
                               oninput="updateMaskScaleFromInput('${safeId}')"
                               style="width: 70px; padding: 4px 8px; border: 1px solid #E6EBF1; border-radius: 4px; text-align: center; font-size: 12px;">
                            <button onclick="incrementValue(\'${safeId}\', \'scale\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">+</button>
                        </div>
                    </div>
                    <input type="range" id="scale-${safeId}" min="100" max="300" value="150" step="1"
                           oninput="updateMaskScale('${safeId}')" 
                           style="width: 100%;">
                </div>
                
               
                    <div style="margin-bottom: 15px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <label style="font-size: 11px; font-weight: bold; color: #002F6E;">HORIZONTAL</label>
                            <div style="display: flex; align-items: center; gap: 4px;">
                                <button onclick="decrementValue(\'${safeId}\', \'h-pos\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">&ndash;</button>
                                <input type="number" id="h-pos-input-${safeId}" min="-300" max="300" value="10"
                                   oninput="updateMaskPositionFromInput('${safeId}')"
                                   style="width: 60px; padding: 4px 8px; border: 1px solid #E6EBF1; border-radius: 4px; text-align: center; font-size: 12px;">
                                <button onclick="incrementValue(\'${safeId}\', \'h-pos\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">+</button>
                            </div>
                        </div>
                        <input type="range" id="h-pos-${safeId}" min="-300" max="300" value="10" step="1"
                               oninput="updateMaskPosition('${safeId}')" 
                               style="width: 100%;">
                    </div>
                    
                   <div style="margin-bottom: 15px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <label style="font-size: 11px; font-weight: bold; color: #002F6E;">VERTICAL</label>
                            <div style="display: flex; align-items: center; gap: 4px;">
                                <button onclick="decrementValue(\'${safeId}\', \'v-pos\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">&ndash;</button>
                                <input type="number" id="v-pos-input-${safeId}" min="-300" max="300" value="-25"
                                   oninput="updateMaskPositionFromInput('${safeId}')"
                                   style="width: 60px; padding: 4px 8px; border: 1px solid #E6EBF1; border-radius: 4px; text-align: center; font-size: 12px;">
                                <button onclick="incrementValue(\'${safeId}\', \'v-pos\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">+</button>
                            </div>
                        </div>
                        <input type="range" id="v-pos-${safeId}" min="-300" max="300" value="-25" step="1"
                               oninput="updateMaskPosition('${safeId}')" 
                               style="width: 100%;">
                    </div>
              
                <div style="margin-bottom: 15px;">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
        <label style="font-size: 11px; font-weight: bold; color: #002F6E;">ROTATION</label>
        <div style="display: flex; align-items: center; gap: 4px;">
            <button onclick="decrementValue(\'${safeId}\', \'rotation\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">&ndash;</button>
            <input type="number" id="rotation-input-${safeId}" min="-180" max="180" value="0"
               oninput="updateMaskRotationFromInput('${safeId}')"
               style="width: 60px; padding: 4px 8px; border: 1px solid #E6EBF1; border-radius: 4px; text-align: center; font-size: 12px;">
            <button onclick="incrementValue(\'${safeId}\', \'rotation\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">+</button>
        </div>
    </div>
    <input type="range" id="rotation-${safeId}" min="-180" max="180" value="0" step="1"
           oninput="updateMaskRotation('${safeId}')" 
           style="width: 100%;">
</div>
                <div style="margin-bottom: 15px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                        <label style="font-size: 11px; font-weight: bold; color: #002F6E;">OPACITY</label>
                        <div style="display: flex; align-items: center; gap: 4px;">
                            <button onclick="decrementValue(\'${safeId}\', \'opacity\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">&ndash;</button>
                            <input type="number" id="opacity-input-${safeId}" min="0" max="100" value="60"
                               oninput="updateMaskOpacityFromInput('${safeId}')"
                               style="width: 60px; padding: 4px 8px; border: 1px solid #E6EBF1; border-radius: 4px; text-align: center; font-size: 12px;">
                            <button onclick="incrementValue(\'${safeId}\', \'opacity\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">+</button>
                        </div>
                    </div>
                    <input type="range" id="opacity-${safeId}" min="0" max="100" value="60" step="1"
                           oninput="updateMaskOpacity('${safeId}')" 
                           style="width: 100%;">
                </div>
                
               
            </div>

             <div style="display: flex; gap: 10px; margin-top: 15px; padding-top: 15px; border-top: 1px solid #E6EBF1; align-items: center; flex-wrap: wrap; ">
                    <label style="display: flex; align-items: center; cursor: pointer; font-size: 13px; color: #002F6E;min-width: 200px;">
                        <input type="checkbox" id="hide-mobile-${safeId}" onchange="updateMaskMobile(\'${safeId}\')" 
                               style="margin-right: 8px; width: 18px; height: 18px; cursor: pointer;">
                        <span style="font-weight: 600;">Hide on mobile (&#x2264;991px)</span>
                    </label>
                    <label style="display: flex; align-items: center; cursor: pointer; font-size: 13px; color: #002F6E; min-width: 200px;">
                        <input type="checkbox" id="show-two-${safeId}" onchange="toggleSecondWireblock(\'${safeId}\')" 
                               style="margin-right: 8px; width: 18px; height: 18px; cursor: pointer;">
                        <span style="font-weight: 600;">Show two wireblocks</span>
                    </label>
                </div>

            <div id="second-wireblock-controls-${safeId}" style="display: none; margin-top: 20px; padding-top: 15px; border-top: 2px dashed #E6EBF1;">
                <h4 style="margin: 0 0 15px 0; font-size: 13px; font-weight: bold; color: #002F6E; text-transform: uppercase;">Second Wireblock (::after)</h4>
                <div class="grid" style="margin-bottom: 0;">
                    <div style="margin-bottom: 15px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <label style="font-size: 11px; font-weight: bold; color: #002F6E;">SCALE</label>
                            <div style="display: flex; align-items: center; gap: 4px;">
                                <button onclick="decrementValue2(\'${safeId}\', \'scale2\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">&ndash;</button>
                                <input type="number" id="scale2-input-${safeId}" min="100" max="300" value="150"
                                   oninput="updateMask2ScaleFromInput('${safeId}')"
                                   style="width: 70px; padding: 4px 8px; border: 1px solid #E6EBF1; border-radius: 4px; text-align: center; font-size: 12px;">
                                <button onclick="incrementValue2(\'${safeId}\', \'scale2\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">+</button>
                            </div>
                        </div>
                        <input type="range" id="scale2-${safeId}" min="100" max="300" value="150" step="1"
                               oninput="updateMask2Scale('${safeId}')" 
                               style="width: 100%;">
                    </div>
                    
                    <div style="margin-bottom: 15px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <label style="font-size: 11px; font-weight: bold; color: #002F6E;">HORIZONTAL</label>
                            <div style="display: flex; align-items: center; gap: 4px;">
                                <button onclick="decrementValue2(\'${safeId}\', \'h-pos2\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">&ndash;</button>
                                <input type="number" id="h-pos2-input-${safeId}" min="-300" max="300" value="50"
                                   oninput="updateMask2PositionFromInput('${safeId}')"
                                   style="width: 60px; padding: 4px 8px; border: 1px solid #E6EBF1; border-radius: 4px; text-align: center; font-size: 12px;">
                                <button onclick="incrementValue2(\'${safeId}\', \'h-pos2\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">+</button>
                            </div>
                        </div>
                        <input type="range" id="h-pos2-${safeId}" min="-300" max="300" value="50" step="1"
                               oninput="updateMask2Position('${safeId}')" 
                               style="width: 100%;">
                    </div>
                    
                    <div style="margin-bottom: 15px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <label style="font-size: 11px; font-weight: bold; color: #002F6E;">VERTICAL</label>
                            <div style="display: flex; align-items: center; gap: 4px;">
                                <button onclick="decrementValue2(\'${safeId}\', \'v-pos2\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">&ndash;</button>
                                <input type="number" id="v-pos2-input-${safeId}" min="-300" max="300" value="-25"
                                   oninput="updateMask2PositionFromInput('${safeId}')"
                                   style="width: 60px; padding: 4px 8px; border: 1px solid #E6EBF1; border-radius: 4px; text-align: center; font-size: 12px;">
                                <button onclick="incrementValue2(\'${safeId}\', \'v-pos2\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">+</button>
                            </div>
                        </div>
                        <input type="range" id="v-pos2-${safeId}" min="-300" max="300" value="-25" step="1"
                               oninput="updateMask2Position('${safeId}')" 
                               style="width: 100%;">
                    </div>
              
                    <div style="margin-bottom: 15px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <label style="font-size: 11px; font-weight: bold; color: #002F6E;">ROTATION</label>
                            <div style="display: flex; align-items: center; gap: 4px;">
                                <button onclick="decrementValue2(\'${safeId}\', \'rotation2\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">&ndash;</button>
                                <input type="number" id="rotation2-input-${safeId}" min="-180" max="180" value="0"
                                   oninput="updateMask2RotationFromInput('${safeId}')"
                                   style="width: 60px; padding: 4px 8px; border: 1px solid #E6EBF1; border-radius: 4px; text-align: center; font-size: 12px;">
                                <button onclick="incrementValue2(\'${safeId}\', \'rotation2\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">+</button>
                            </div>
                        </div>
                        <input type="range" id="rotation2-${safeId}" min="-180" max="180" value="0" step="1"
                               oninput="updateMask2Rotation('${safeId}')" 
                               style="width: 100%;">
                    </div>

                    <div style="margin-bottom: 15px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <label style="font-size: 11px; font-weight: bold; color: #002F6E;">OPACITY</label>
                            <div style="display: flex; align-items: center; gap: 4px;">
                                <button onclick="decrementValue2(\'${safeId}\', \'opacity2\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">&ndash;</button>
                                <input type="number" id="opacity2-input-${safeId}" min="0" max="100" value="60"
                                   oninput="updateMask2OpacityFromInput('${safeId}')"
                                   style="width: 60px; padding: 4px 8px; border: 1px solid #E6EBF1; border-radius: 4px; text-align: center; font-size: 12px;">
                                <button onclick="incrementValue2(\'${safeId}\', \'opacity2\', 1)" style="width: 24px; height: 24px; padding: 0; border: 1px solid #E6EBF1; background: white; border-radius: 4px; cursor: pointer; font-weight: bold; color: #002F6E;">+</button>
                            </div>
                        </div>
                        <input type="range" id="opacity2-${safeId}" min="0" max="100" value="60" step="1"
                               oninput="updateMask2Opacity('${safeId}')" 
                               style="width: 100%;">
                    </div>
                </div>
            </div>
            <p style="margin: 0; font-size: 80%;">Put the following CSS into a RichText component within a style tag at the top of your page in Sitecore to apply the background wireblock mask:</p>

            <div class="code-block code-dark">
                <button type="button" class="copy-btn" onclick="copyToClipboard('code-${safeId}', this)">
                    <svg class="checkmark-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><polyline points="20 6 9 17 4 12"></polyline></svg>
                    <span class="btn-text" aria-live="polite">Copy CSS</span>
                </button>
                <code id="code-${safeId}"></code>
            </div>
           <!-- <button class="download-btn" style="max-width: 200px;" onclick="downloadMaskSVG('${item.id}', '${item.path}')">Download Source SVG</button> -->
        `;
        card.classList.remove('is-loading');
        // Re-store the data after innerHTML wipe
        card.dataset.id = item.id;
        card.dataset.path = item.path;
        card.dataset.currentColor = 'hs-blue';
        card.dataset.currentHex = '#0072BC';
        updateMask(item.id, 'hs-blue', '#0072BC', item.path);
    }
    else {
        // Check if this is a wireblock to add the generate background button
        const isWireblock = item.type === 'wireblock';
        
        card.innerHTML = `
            <div class="card-head">
                <span class="label">${item.id.replace(/([_-])/g, '$1<wbr>')}</span>
                <span class="type-badge ${typeClass}" title="${cardTypeLabel(item)}">${CARD_TYPE_LABELS[item.type] || typeDisplay}</span>
            </div>
            <div class="preview-area" id="preview-${safeId}" style="color: #0072BC;">
                <svg><use href="${renderSpriteUrl(item)}#${item.id}"></use></svg>
            </div>

            <div class="card-controls">
                ${createColorPicker(safeId, 'icon', 'hs-blue', 'updateIcon')}
                ${item.type === 'pictograph' ? `
                <div class="card-check" title="Adds the hs-pictograph-border class">
                    <input type="checkbox" id="border-${safeId}" aria-labelledby="border-label-${safeId}" onchange="updateIconBorder('${safeId}')">
                    <span id="border-label-${safeId}">Add border</span>
                </div>` : ''}

                ${isWireblock ? `
                <button type="button" class="card-btn card-btn-teal card-btn-block" onclick="openBackgroundGenerator('${item.id}')">Generate background</button>` : ''}

                <div class="download-row" role="group" aria-label="Download ${item.id}">
                    <button type="button" class="card-btn card-btn-primary" aria-label="Download SVG" onclick="downloadSVG('${item.id}', '${safeId}', this)"><svg class="checkmark-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><polyline points="20 6 9 17 4 12"></polyline></svg><span class="btn-text">SVG</span></button>
                    <div class="png-group">
                        <select id="size-${safeId}" class="png-size" aria-label="PNG size in pixels">
                            <option value="1024">1024</option>
                            <option value="512" selected>512</option>
                            <option value="256">256</option>
                            <option value="128">128</option>
                            <option value="64">64</option>
                        </select>
                        <button type="button" class="card-btn card-btn-dark" aria-label="Download PNG" onclick="downloadPNG('${item.id}', '${safeId}', this)"><svg class="checkmark-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><polyline points="20 6 9 17 4 12"></polyline></svg><span class="btn-text">PNG</span></button>
                    </div>
                </div>
            </div>

            <div class="code-block code-dark">
                <button type="button" class="copy-btn" aria-label="Copy markup" onclick="copyToClipboard('code-${safeId}', this)">
                    <svg class="checkmark-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><polyline points="20 6 9 17 4 12"></polyline></svg>
                    <span class="btn-text" aria-live="polite">Copy</span>
                </button>
                <code id="code-${safeId}"></code>
                ${item.type === 'pictograph' ? `<code class="code-ghost" id="code-ghost-${safeId}" aria-hidden="true"></code>` : ''}
            </div>
        `;
        card.classList.remove('is-loading');
        // Re-store the data after innerHTML wipe
        card.dataset.id = item.id;
        card.dataset.currentColor = 'hs-blue';
        card.dataset.currentHex = '#0072BC';
        updateIcon(item.id, 'hs-blue', '#0072BC');
    }
}

const CARD_TYPE_LABELS = { pictograph: 'Pictograph', UI: 'UI icon', wireblock: 'Wireblock', tabler: 'Tabler icon' };
function cardTypeLabel(item) {
    const group = typeof GEPSearch !== 'undefined' ? GEPSearch.groupOf(item) : '';
    const type = CARD_TYPE_LABELS[item.type] || titleCase(item.type || 'asset');
    return group ? `${type} · ${titleCase(group)}` : type;
}

// ---------------------------------------------------------------- color picker
// The swatch grid is built the first time a picker opens. Building it for every card up front
// cost thousands of hidden elements once "Show all" was on.
function createColorPicker(safeId, type, defaultColor = 'hs-blue', onChangeCallback) {
    const pickerId = `color-picker-${type}-${safeId}`;
    const defaultColorData = findColorData(defaultColor);
    return `
        <div class="color-picker-container" data-safe-id="${safeId}" data-type="${type}" data-callback="${onChangeCallback}" data-selected="${defaultColor}">
            <button type="button" class="color-picker-button" aria-haspopup="true" aria-expanded="false" aria-controls="${pickerId}" onclick="toggleColorPicker('${pickerId}')">
                <span class="color-swatch" style="background-color: ${defaultColorData.hex};"></span>
                <span class="color-picker-label">${formatColorLabel(defaultColor)}</span>
                <svg class="color-picker-chevron" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <div id="${pickerId}" class="color-dropdown" role="group" aria-label="Choose a brand color"></div>
        </div>
    `;
}

function findColorData(colorClass) {
    for (const [group, colors] of Object.entries(currentConfig.colors)) {
        if (colors[colorClass]) {
            return { class: colorClass, hex: colors[colorClass], group };
        }
    }
    return { class: 'hs-blue', hex: '#0072BC', group: 'Primary Blues' };
}

function buildColorGrid(selectedColor) {
    let html = '';
    for (const [group, colors] of Object.entries(currentConfig.colors)) {
        html += `<div class="color-group"><div class="color-group-title">${group}</div><div class="color-grid">`;
        for (const [cls, hex] of Object.entries(colors)) {
            const selected = cls === selectedColor;
            html += `
                <button type="button" class="color-option${selected ? ' selected' : ''}" aria-pressed="${selected}" data-cls="${cls}" data-hex="${hex}">
                    <span class="color-option-swatch" style="background-color: ${hex};"></span>
                    <span class="color-option-label">${formatColorLabel(cls)}</span>
                </button>`;
        }
        html += `</div></div>`;
    }
    return html;
}

function closeColorPickers(exceptId) {
    document.querySelectorAll('.color-dropdown.open').forEach(dropdown => {
        if (dropdown.id === exceptId) return;
        dropdown.classList.remove('open', 'drop-up');
        dropdown.previousElementSibling?.setAttribute('aria-expanded', 'false');
    });
}

function toggleColorPicker(pickerId) {
    closeColorPickers(pickerId);
    const picker = document.getElementById(pickerId);
    const wrap = picker.parentElement;
    if (!picker.childElementCount) picker.innerHTML = buildColorGrid(wrap.dataset.selected);
    picker.classList.remove('drop-up');
    const open = picker.classList.toggle('open');
    picker.previousElementSibling.setAttribute('aria-expanded', String(open));
    if (!open) return;
    // Open upward when there isn't room below (cards near the bottom of the window).
    const below = window.innerHeight - wrap.getBoundingClientRect().bottom;
    if (below < picker.offsetHeight + 8 && wrap.getBoundingClientRect().top > picker.offsetHeight + 8) picker.classList.add('drop-up');
    (picker.querySelector('.color-option.selected') || picker.querySelector('.color-option'))?.focus({ preventScroll: true });
}

function selectColor(safeId, type, colorClass, hex, callbackName, option) {
    const picker = document.getElementById(`color-picker-${type}-${safeId}`);
    const wrap = picker.parentElement;
    const button = picker.previousElementSibling;
    const card = document.getElementById(`card-${safeId}`);

    button.querySelector('.color-swatch').style.backgroundColor = hex;
    button.querySelector('.color-picker-label').textContent = formatColorLabel(colorClass);
    wrap.dataset.selected = colorClass;
    picker.querySelectorAll('.color-option').forEach(opt => {
        const on = opt.dataset.cls === colorClass;
        opt.classList.toggle('selected', on);
        opt.setAttribute('aria-pressed', String(on));
    });
    closeColorPickers();
    button.focus({ preventScroll: true });

    // Store current color in card dataset for downloads
    if (type === 'icon' || type === 'wireblock') {
        card.dataset.currentColor = colorClass;
        card.dataset.currentHex = hex;
    }

    if (callbackName === 'updateMask') {
        updateMask(card.dataset.id, colorClass, hex, card.dataset.path);
    } else if (callbackName === 'updateMaskBackground') {
        updateMaskBackground(safeId, `${colorClass}|${hex}`);
    } else if (callbackName === 'updateIcon') {
        updateIcon(card.dataset.id, colorClass, hex);
    }
}

// One set of listeners for every picker: choose, close on outside click, keyboard.
document.addEventListener('click', (e) => {
    const option = e.target.closest('.color-option');
    if (option) {
        const wrap = option.closest('.color-picker-container');
        selectColor(wrap.dataset.safeId, wrap.dataset.type, option.dataset.cls, option.dataset.hex, wrap.dataset.callback, option);
        return;
    }
    if (!e.target.closest('.color-picker-container')) closeColorPickers();
});

document.addEventListener('keydown', (e) => {
    const open = document.querySelector('.color-dropdown.open');
    if (!open) return;
    if (e.key === 'Escape') {
        closeColorPickers();
        open.previousElementSibling.focus({ preventScroll: true });
        e.stopImmediatePropagation();
        return;
    }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key];
    if (step === undefined || !open.contains(document.activeElement)) return;
    const options = [...open.querySelectorAll('.color-option')];
    const i = options.indexOf(document.activeElement);
    const next = options[Math.min(options.length - 1, Math.max(0, i + step))];
    if (next) { next.focus(); e.preventDefault(); }
}, true);

document.addEventListener('focusout', (e) => {
    const wrap = e.target.closest && e.target.closest('.color-picker-container');
    if (wrap && !wrap.contains(e.relatedTarget) && e.relatedTarget) closeColorPickers();
});

function updateMaskBackground(safeId, colorValue) {
    const [colorClass, hex] = colorValue.split('|');
    const wrapper = document.getElementById(`preview-wrapper-${safeId}`);
    if (wrapper) {
        wrapper.style.backgroundColor = hex;
    }
}

function updateIcon(id, cls, hex) {
    const safeId = id.replace(/[^a-zA-Z0-9-_]/g, '_');
    const preview = document.getElementById(`preview-${safeId}`);
    if (preview) preview.style.color = hex;
    
    // Check if border is enabled
    const borderCheckbox = document.getElementById(`border-${safeId}`);
    const hasBorder = borderCheckbox && borderCheckbox.checked;
    
    const codeElement = document.getElementById(`code-${safeId}`);
    if (codeElement) {
        const borderClass = hasBorder ? ' hs-pictograph-border' : '';
        const item = iconIndex.get(id);
        // Tabler icons are redrawn on the 110 pictograph grid, so they take the pictograph class too.
        const raw = `<svg class="hs-pictograph ${cls}${borderClass}">\n  <use href="${snippetSpriteUrl(item)}#${id}"></use>\n</svg>`;
        
        // Remove existing highlighting classes before re-highlighting
        codeElement.className = '';
        codeElement.removeAttribute('data-highlighted');
        codeElement.textContent = raw; 
        codeElement.className = 'language-xml';
        
        // Re-apply syntax highlighting
        if (typeof hljs !== 'undefined') {
            hljs.highlightElement(codeElement);
        }
        // The bordered snippet, laid out invisibly under the real one, keeps the panel at its taller
        // height so turning Add border on or off never resizes the card.
        const ghost = document.getElementById(`code-ghost-${safeId}`);
        if (ghost) ghost.textContent = raw.replace(borderClass, '').replace(`${cls}"`, `${cls} hs-pictograph-border"`);
    }
}

// New function for border checkbox
function updateIconBorder(safeId) {
    const card = document.getElementById(`card-${safeId}`);
    const borderCheckbox = document.getElementById(`border-${safeId}`);
    const preview = document.getElementById(`preview-${safeId}`);
    
    // Update preview SVG
    if (preview && preview.querySelector('svg')) {
        const svg = preview.querySelector('svg');
        if (borderCheckbox.checked) {
            svg.classList.add('hs-pictograph-border');
        } else {
            svg.classList.remove('hs-pictograph-border');
        }
    }
    
    // Update the code block
    updateIcon(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex);
}

function updateMask(id, colorClass, hex, path) {
    const safeId = id.replace(/[^a-zA-Z0-9-_]/g, '_');
    const previewBg = document.getElementById(`preview-bg-${safeId}`);
    const codeElement = document.getElementById(`code-${safeId}`);

    // Get current slider values (or use defaults)
    const scale = document.getElementById(`scale-${safeId}`)?.value || '150';
    const hPos = document.getElementById(`h-pos-${safeId}`)?.value || '10';
    const vPos = document.getElementById(`v-pos-${safeId}`)?.value || '-25';
    const opacity = document.getElementById(`opacity-${safeId}`)?.value || '60';
    const rotation = document.getElementById(`rotation-${safeId}`)?.value || '0';
    const hideMobile = document.getElementById(`hide-mobile-${safeId}`)?.checked || false;
    const showTwo = document.getElementById(`show-two-${safeId}`)?.checked || false;

    // Get second wireblock values
    const scale2 = document.getElementById(`scale2-${safeId}`)?.value || '150';
    const hPos2 = document.getElementById(`h-pos2-${safeId}`)?.value || '50';
    const vPos2 = document.getElementById(`v-pos2-${safeId}`)?.value || '-25';
    const opacity2 = document.getElementById(`opacity2-${safeId}`)?.value || '60';
    const rotation2 = document.getElementById(`rotation2-${safeId}`)?.value || '0';

    // Create or update the dynamic style element
    let styleEl = document.getElementById(`style-${safeId}`);
    if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = `style-${safeId}`;
        document.head.appendChild(styleEl);
    }

    // Calculate transform origin (center of the element)
    const transformOrigin = '50% 50%';

    // Update the preview with dynamic CSS
    let previewCSS = `
        #preview-bg-${safeId}::before {
            content: "" !important;
            position: absolute !important;
            top: ${vPos}% !important;
            width: ${scale}% !important;
            right: ${hPos}% !important;
            height: ${scale}% !important;
            background-color: ${hex};
            opacity: ${parseFloat(opacity) / 100};
            mask-image: url('${path}') !important;
            -webkit-mask-image: url('${path}') !important;
            mask-repeat: no-repeat !important;
            -webkit-mask-repeat: no-repeat !important;
            mask-position: center right !important;
            -webkit-mask-position: center right !important;
            mask-size: contain !important;
            -webkit-mask-size: contain !important;
            transform: rotate(${rotation}deg) !important;
            transform-origin: ${transformOrigin} !important;
            z-index: -1 !important;
            pointer-events: none !important;
        }
    `;

    if (showTwo) {
        previewCSS += `
        #preview-bg-${safeId}::after {
            content: "" !important;
            position: absolute !important;
            top: ${vPos2}% !important;
            width: ${scale2}% !important;
            right: ${hPos2}% !important;
            height: ${scale2}% !important;
            background-color: ${hex};
            opacity: ${parseFloat(opacity2) / 100};
            mask-image: url('${path}') !important;
            -webkit-mask-image: url('${path}') !important;
            mask-repeat: no-repeat !important;
            -webkit-mask-repeat: no-repeat !important;
            mask-position: center right !important;
            -webkit-mask-position: center right !important;
            mask-size: contain !important;
            -webkit-mask-size: contain !important;
            transform: rotate(${rotation2}deg) !important;
            transform-origin: ${transformOrigin} !important;
            z-index: -1 !important;
            pointer-events: none !important;
        }
        `;
    }

    styleEl.textContent = previewCSS;

    // Update the code block
    if (codeElement) {
        let cssCode = `
/* If you have multiple ContentHero components on a page, make sure to adjust the selector accordingly */
/* You can do this with section[id="db81b8ce-daf1-49c9-9ad0-87c5ed96291c"] .full-background ---- where the id is the actual id of the component*/


.full-background {
  position: relative !important;
  overflow: hidden !important;
  z-index: 1 !important;
}

.full-background::before {
    content: "" !important;
    position: absolute !important;
    top: ${vPos}% !important;
    width: ${scale}% !important;
    right: ${hPos}% !important;
    height: ${scale}% !important;
    background-color: ${hex};
    opacity: ${parseFloat(opacity) / 100};
    transform: rotate(${rotation}deg);
    transform-origin: center center;
    mask-image: url('${path}') !important;
    -webkit-mask-image: url('${path}') !important;
    mask-repeat: no-repeat !important;
    -webkit-mask-repeat: no-repeat !important;
    mask-position: center right !important;
    -webkit-mask-position: center right !important;
    mask-size: contain !important;
    -webkit-mask-size: contain !important;
    z-index: -1 !important;
    pointer-events: none !important;
}

.full-background > .maincontent {
  position: relative;
  z-index: 2;
}`;

        if (showTwo) {
            cssCode += `

.full-background::after {
    content: "" !important;
    position: absolute !important;
    top: ${vPos2}% !important;
    width: ${scale2}% !important;
    right: ${hPos2}% !important;
    height: ${scale2}% !important;
    background-color: ${hex};
    opacity: ${parseFloat(opacity2) / 100};
    transform: rotate(${rotation2}deg);
    transform-origin: center center;
    mask-image: url('${path}') !important;
    -webkit-mask-image: url('${path}') !important;
    mask-repeat: no-repeat !important;
    -webkit-mask-repeat: no-repeat !important;
    mask-position: center right !important;
    -webkit-mask-position: center right !important;
    mask-size: contain !important;
    -webkit-mask-size: contain !important;
    z-index: -1 !important;
    pointer-events: none !important;
}`;
        }

        if (hideMobile) {
            cssCode += `

@media (max-width: 991px) {
  .full-background::before {
    display: none !important;
  }`;
            if (showTwo) {
                cssCode += `
  .full-background::after {
    display: none !important;
  }`;
            }
            cssCode += `
}`;
        }
        
        codeElement.className = '';
        codeElement.removeAttribute('data-highlighted');
        codeElement.textContent = cssCode;
        codeElement.className = 'language-css';
        
        if (typeof hljs !== 'undefined') {
            hljs.highlightElement(codeElement);
        }
}
}

// New function for mobile checkbox
function updateMaskMobile(safeId) {
    const card = document.getElementById(`card-${safeId}`);
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

// Toggle second wireblock controls visibility
function toggleSecondWireblock(safeId) {
    const showTwo = document.getElementById(`show-two-${safeId}`).checked;
    const controls = document.getElementById(`second-wireblock-controls-${safeId}`);
    controls.style.display = showTwo ? 'block' : 'none';
    
    const card = document.getElementById(`card-${safeId}`);
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

// Second wireblock increment/decrement
function incrementValue2(safeId, controlName, step = 1) {
    const input = document.getElementById(`${controlName}-input-${safeId}`);
    const slider = document.getElementById(`${controlName}-${safeId}`);
    
    let currentValue = parseInt(input.value) || 0;
    let min = parseInt(slider.min);
    let max = parseInt(slider.max);
    
    let newValue = currentValue + step;
    newValue = Math.max(min, Math.min(max, newValue));
    
    input.value = newValue;
    slider.value = newValue;
    
    const card = document.getElementById(`card-${safeId}`);
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function decrementValue2(safeId, controlName, step = 1) {
    incrementValue2(safeId, controlName, -step);
}

// Second wireblock scale functions
function updateMask2Scale(safeId) {
    const slider = document.getElementById(`scale2-${safeId}`);
    const input = document.getElementById(`scale2-input-${safeId}`);
    input.value = slider.value;
    const card = document.getElementById(`card-${safeId}`);
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function updateMask2ScaleFromInput(safeId) {
    const slider = document.getElementById(`scale2-${safeId}`);
    const input = document.getElementById(`scale2-input-${safeId}`);
    let value = parseInt(input.value) || 150;
    value = Math.max(100, Math.min(300, value));
    input.value = value;
    slider.value = value;
    const card = document.getElementById(`card-${safeId}`);
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

// Second wireblock position functions
function updateMask2Position(safeId) {
    const hSlider = document.getElementById(`h-pos2-${safeId}`);
    const vSlider = document.getElementById(`v-pos2-${safeId}`);
    const hInput = document.getElementById(`h-pos2-input-${safeId}`);
    const vInput = document.getElementById(`v-pos2-input-${safeId}`);
    hInput.value = hSlider.value;
    vInput.value = vSlider.value;
    const card = document.getElementById(`card-${safeId}`);
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function updateMask2PositionFromInput(safeId) {
    const hSlider = document.getElementById(`h-pos2-${safeId}`);
    const vSlider = document.getElementById(`v-pos2-${safeId}`);
    const hInput = document.getElementById(`h-pos2-input-${safeId}`);
    const vInput = document.getElementById(`v-pos2-input-${safeId}`);
    let hValue = parseInt(hInput.value) || 50;
    let vValue = parseInt(vInput.value) || -25;
    hValue = Math.max(-300, Math.min(300, hValue));
    vValue = Math.max(-300, Math.min(300, vValue));
    hInput.value = hValue;
    vInput.value = vValue;
    hSlider.value = hValue;
    vSlider.value = vValue;
    const card = document.getElementById(`card-${safeId}`);
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

// Second wireblock rotation functions
function updateMask2Rotation(safeId) {
    const slider = document.getElementById(`rotation2-${safeId}`);
    const input = document.getElementById(`rotation2-input-${safeId}`);
    input.value = slider.value;
    const card = document.getElementById(`card-${safeId}`);
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function updateMask2RotationFromInput(safeId) {
    const slider = document.getElementById(`rotation2-${safeId}`);
    const input = document.getElementById(`rotation2-input-${safeId}`);
    let value = parseInt(input.value) || 0;
    value = Math.max(-180, Math.min(180, value));
    input.value = value;
    slider.value = value;
    const card = document.getElementById(`card-${safeId}`);
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

// Second wireblock opacity functions
function updateMask2Opacity(safeId) {
    const slider = document.getElementById(`opacity2-${safeId}`);
    const input = document.getElementById(`opacity2-input-${safeId}`);
    input.value = slider.value;
    const card = document.getElementById(`card-${safeId}`);
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function updateMask2OpacityFromInput(safeId) {
    const slider = document.getElementById(`opacity2-${safeId}`);
    const input = document.getElementById(`opacity2-input-${safeId}`);
    let value = parseInt(input.value) || 60;
    value = Math.max(0, Math.min(100, value));
    input.value = value;
    slider.value = value;
    const card = document.getElementById(`card-${safeId}`);
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

// New functions for slider controls
function updateMaskScale(safeId) {
    const slider = document.getElementById(`scale-${safeId}`);
    const input = document.getElementById(`scale-input-${safeId}`);
    const card = document.getElementById(`card-${safeId}`);
    
    // Sync input with slider
    input.value = slider.value;
    
    // Trigger CSS update
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function updateMaskScaleFromInput(safeId) {
    const slider = document.getElementById(`scale-${safeId}`);
    const input = document.getElementById(`scale-input-${safeId}`);
    const card = document.getElementById(`card-${safeId}`);
    
    // Clamp value to valid range
    let value = parseInt(input.value) || 150;
    value = Math.max(100, Math.min(300, value));
    input.value = value;
    
    // Sync slider with input
    slider.value = value;
    
    // Trigger CSS update
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function updateMaskPosition(safeId) {
    const hSlider = document.getElementById(`h-pos-${safeId}`);
    const vSlider = document.getElementById(`v-pos-${safeId}`);
    const hInput = document.getElementById(`h-pos-input-${safeId}`);
    const vInput = document.getElementById(`v-pos-input-${safeId}`);
    const card = document.getElementById(`card-${safeId}`);
    
    // Sync inputs with sliders
    hInput.value = hSlider.value;
    vInput.value = vSlider.value;
    
    // Trigger CSS update
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function updateMaskPositionFromInput(safeId) {
    const hSlider = document.getElementById(`h-pos-${safeId}`);
    const vSlider = document.getElementById(`v-pos-${safeId}`);
    const hInput = document.getElementById(`h-pos-input-${safeId}`);
    const vInput = document.getElementById(`v-pos-input-${safeId}`);
    const card = document.getElementById(`card-${safeId}`);
    
    // Clamp values to valid range
    let hValue = parseInt(hInput.value) || 10;
    let vValue = parseInt(vInput.value) || -25;
    hValue = Math.max(-100, Math.min(100, hValue));
    vValue = Math.max(-100, Math.min(100, vValue));
    hInput.value = hValue;
    vInput.value = vValue;
    
    // Sync sliders with inputs
    hSlider.value = hValue;
    vSlider.value = vValue;
    
    // Trigger CSS update
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function updateMaskRotation(safeId) {
    const slider = document.getElementById(`rotation-${safeId}`);
    const input = document.getElementById(`rotation-input-${safeId}`);
    const card = document.getElementById(`card-${safeId}`);
    
    // Sync input with slider
    input.value = slider.value;
    
    // Trigger CSS update
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function updateMaskRotationFromInput(safeId) {
    const slider = document.getElementById(`rotation-${safeId}`);
    const input = document.getElementById(`rotation-input-${safeId}`);
    const card = document.getElementById(`card-${safeId}`);
    
    // Clamp value to valid range
    let value = parseInt(input.value) || 0;
    value = Math.max(-180, Math.min(180, value));
    input.value = value;
    
    // Sync slider with input
    slider.value = value;
    
    // Trigger CSS update
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function updateMaskOpacity(safeId) {
    const slider = document.getElementById(`opacity-${safeId}`);
    const input = document.getElementById(`opacity-input-${safeId}`);
    const card = document.getElementById(`card-${safeId}`);
    
    // Sync input with slider
    input.value = slider.value;
    
    // Trigger CSS update
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

function updateMaskOpacityFromInput(safeId) {
    const slider = document.getElementById(`opacity-${safeId}`);
    const input = document.getElementById(`opacity-input-${safeId}`);
    const card = document.getElementById(`card-${safeId}`);
    
    // Clamp value to valid range
    let value = parseInt(input.value) || 60;
    value = Math.max(0, Math.min(100, value));
    input.value = value;
    
    // Sync slider with input
    slider.value = value;
    
    // Trigger CSS update
    updateMask(card.dataset.id, card.dataset.currentColor, card.dataset.currentHex, card.dataset.path);
}

// Tab switching function
function switchTab(tab, opts = {}) {
    // Don't do anything if already on this tab
    if (currentTab === tab) return false;
    
    currentTab = tab;
    
    // Update tab buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Find and activate the clicked button
    const clickedBtn = Array.from(document.querySelectorAll('.tab-btn')).find(btn => 
        btn.getAttribute('onclick').includes(`'${tab}'`)
    );
    document.querySelectorAll('.tab-btn').forEach(btn => btn.setAttribute('aria-pressed', String(btn === clickedBtn)));
    if (clickedBtn) clickedBtn.classList.add('active');
    
    // Update tab content visibility
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    document.getElementById(`${tab}-tab`).classList.add('active');
    
    // Reset pagination. The search text carries across tabs; facets are tab-specific, so they reset.
    itemsToShow = PAGE_SIZE;
    if (!opts.keepFilters) {
        selectedCategories.clear();
        ['collection-filter', 'palette-filter', 'style-filter', 'shape-filter'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.selectedIndex = 0;
        });
        document.getElementById('background-filter').checked = false;
    }
    const refresh = () => {
        setupFacetsForTab();
        if (opts.collection) document.getElementById('collection-filter').value = opts.collection;
        runFilters();
    };
    
    // Filter and render for the new tab (extra libraries load on first use)
    if ((currentConfig.libraries || []).some(l => l.type === tab)) {
        const grid = document.getElementById(`${tab}-grid`);
        if (grid && !loadedLibraries[tab]) grid.setAttribute('aria-busy', 'true');
        loadLibrary(tab).then(() => {
            if (grid) grid.removeAttribute('aria-busy');
            if (currentTab === tab) refresh();
        }).catch(e => {
            if (grid) grid.textContent = `Couldn't load this icon set (${e.message}).`;
        });
    } else {
        refresh();
    }
    
    return false;
}

function copyToClipboard(id, btn) {
    const el = document.getElementById(id);
    const textToCopy = el.textContent; // textContent, not innerText: the master CSS sits in a collapsed <details>

    // 1. Try the modern Navigator API
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(textToCopy).then(() => {
            handleCopySuccess(btn);
        }).catch(err => {
            console.error('Modern copy failed, trying fallback', err);
            fallbackCopy(textToCopy, btn);
        });
    } else {
        // 2. Fallback for non-HTTPS or older browsers
        fallbackCopy(textToCopy, btn);
    }
}

// Fallback using a hidden textarea
function fallbackCopy(text, btn) {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    
    // Ensure textarea is not visible but part of the DOM
    textArea.style.position = "fixed";
    textArea.style.left = "-9999px";
    textArea.style.top = "0";
    document.body.appendChild(textArea);
    
    textArea.focus();
    textArea.select();

    try {
        const successful = document.execCommand('copy');
        if (successful) {
            handleCopySuccess(btn);
        } else {
            console.error('Fallback copy failed');
            flashButton(btn, 'Copy failed', 'failed');
        }
    } catch (err) {
        console.error('Fallback copy error', err);
        flashButton(btn, 'Copy failed', 'failed');
    }

    document.body.removeChild(textArea);
}

// Helper to handle the button UI change
function handleCopySuccess(btn) {
    flashButton(btn, 'Copied', 'copied');
}

// Brief confirmation on a button ("Copied", "Saved"), keeping its icons and size.
function flashButton(btn, text, cls = 'done') {
    if (!btn) return;
    const label = btn.querySelector('.btn-text');
    if (!btn.dataset.label) btn.dataset.label = (label || btn).textContent.trim();
    (label || btn).textContent = text;
    btn.classList.add(cls);
    clearTimeout(btn._flashTimer);
    btn._flashTimer = setTimeout(() => {
        (label || btn).textContent = btn.dataset.label;
        btn.classList.remove(cls);
    }, 1500);
}

// UPDATED downloadSVG function - includes border if checkbox is checked
async function downloadSVG(iconId, safeId, btn) {
    const spriteText = await getSpriteText(iconIndex.get(iconId));
    if (!spriteText) return;
    
    // Get color from card dataset
    const card = document.getElementById(`card-${safeId}`);
    const colorClass = card.dataset.currentColor || 'hs-blue';
    const colorHex = card.dataset.currentHex || '#0072BC';
    
    // Check if border is enabled
    const borderCheckbox = document.getElementById(`border-${safeId}`);
    const hasBorder = borderCheckbox && borderCheckbox.checked;
    
    const match = spriteText.match(new RegExp(`<symbol[^>]*id="${iconId}"[^>]*>(.*?)</symbol>`, 's'));
    if (!match) return;

    const viewBox = match[0].match(/viewBox="([^"]*)"/)?.[1] || '0 0 110 110';
    const sizeAttrs = 'width="110" height="110"';
    let content = match[1]
        .replace(/fill:\s*currentColor/g, `fill:${colorHex}`)
        .replace(/stroke:\s*currentColor/g, `stroke:${colorHex}`)
        .replace(/fill="currentColor"/g, `fill="${colorHex}"`)
        .replace(/stroke="currentColor"/g, `stroke="${colorHex}"`);

    // Add border rectangle if enabled (square on the outside of artboard)
    let borderElement = '';
    if (hasBorder) {
        borderElement = `<rect x="0.75" y="0.75" width="108.5" height="108.5" fill="none" stroke="${colorHex}" stroke-width="1.5"/>`;
    }

    const svgString = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:ns0="http://www.w3.org/2000/svg" xmlns:ns1="http://www.w3.org/2000/svg" viewBox="${viewBox}" ${sizeAttrs}>
${borderElement}${content}
</svg>`;

    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const borderSuffix = hasBorder ? '_with-border' : '';
    a.download = `${iconId}_${colorClass}${borderSuffix}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    flashButton(btn, 'Saved');
}


function downloadMaskSVG(id, path) {
    fetch(path)
        .then(response => response.blob())
        .then(blob => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${id}.svg`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
        });
}

// UPDATED downloadPNG function - includes border if checkbox is checked
async function downloadPNG(iconId, safeId, btn) {
    const spriteText = await getSpriteText(iconIndex.get(iconId));
    // Get color from card dataset
    const card = document.getElementById(`card-${safeId}`);
    const colorClass = card.dataset.currentColor || 'hs-blue';
    const colorHex = card.dataset.currentHex || '#0072BC';

    // Check if border is enabled
    const borderCheckbox = document.getElementById(`border-${safeId}`);
    const hasBorder = borderCheckbox && borderCheckbox.checked;

    // Get the size from the size select
    const sizeSelect = document.getElementById(`size-${safeId}`);
    const size = parseInt(sizeSelect.value) || 512;

    const match = spriteText.match(new RegExp(`<symbol[^>]*id="${iconId}"[^>]*>(.*?)</symbol>`, 's'));
    if (!match) return;

    const viewBox = match[0].match(/viewBox="([^"]*)"/)?.[1] || '0 0 110 110';
    let cleanContent = match[1]
        .replace(/<(\/?)ns[0-9]+:/g, '<$1')
        .replace(/\s+ns[0-9]+:[a-z-]+="[^"]*"/gi, '')
        .replace(/sketch:type="[^"]*"/gi, '')
        .replace(/currentColor/g, colorHex);

    // Add border rectangle if enabled (square on the outside of artboard)
    // Calculate stroke width to maintain 1.5px visual appearance at any output size
    let borderElement = '';
    if (hasBorder) {
        // Scale stroke inversely: we want 1.5px at the output size, so divide by scale factor
        const scaleFactor = size / 110;
        const adjustedStroke = 1.5 / scaleFactor;
        const offset = adjustedStroke / 2;
        const rectSize = 110 - adjustedStroke;
        
        borderElement = `<rect x="${offset}" y="${offset}" width="${rectSize}" height="${rectSize}" fill="none" stroke="${colorHex}" stroke-width="${adjustedStroke}"/>`;
    }

    const svgHeader = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${size}" height="${size}">${borderElement}${cleanContent}</svg>`;
    
    const canvas = document.createElement('canvas');
    canvas.width = size; 
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = new Image();

    if (btn) btn.setAttribute('aria-busy', 'true');
    img.onload = function() {
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0, size, size);
        // toBlob is async and avoids a large base64 string for 1024 px images.
        canvas.toBlob((blob) => {
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            const borderSuffix = hasBorder ? '_with-border' : '';
            a.download = `${iconId}_${size}px_${colorClass}${borderSuffix}.png`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            if (btn) btn.removeAttribute('aria-busy');
            flashButton(btn, 'Saved');
        }, 'image/png');
    };
    img.onerror = () => { if (btn) btn.removeAttribute('aria-busy'); };
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgHeader)));
}

window.addEventListener('DOMContentLoaded', loadConfig);

const backToTopButton = document.querySelector("#backToTop");

window.addEventListener("scroll", () => {
    if (window.pageYOffset > 300) {
        backToTopButton.classList.add("show");
    } else {
        backToTopButton.classList.remove("show");
    }
}, { passive: true });

backToTopButton.addEventListener("click", () => {
    window.scrollTo(0, 0);
});

// Open background generator modal
function openBackgroundGenerator(wireblockId) {
    // Find the corresponding background wireblock
    // Pattern: wireblock "Business-Concepts_Accomplish" -> background "HS_US_EN_Wireblock_non-scaling-stroke-2_Business-Concepts_Accomplish"
    const backgroundId = `HS_US_EN_Wireblock_non-scaling-stroke-2_${wireblockId}`;
    
    // Check if this background exists
    const backgroundWireblock = currentConfig.icons.find(i => i.id === backgroundId);
    if (!backgroundWireblock) {
        alert('Background version not found for this wireblock');
        return;
    }
    
    // Show the modal
    const modal = document.getElementById('background-modal');
    modal.style.display = 'flex';
    
    // Update modal title
    document.getElementById('modal-title').textContent = `Background Generator: ${formatBackgroundLabel(backgroundId)}`;
    
    // Render the background wireblock in the modal
    const container = document.getElementById('modal-background-container');
    container.innerHTML = '';
    
    const card = document.createElement('div');
    const safeId = backgroundWireblock.id.replace(/[^a-zA-Z0-9-_]/g, '_');
    card.dataset.id = backgroundWireblock.id;
    card.id = `card-${safeId}`;
    card.className = 'card-wide is-loading';
    
    container.appendChild(card);
    card.innerHTML = `<div class="preview-area"></div>`;
    loadActualContent(card, backgroundWireblock);
    
    // Prevent body scroll when modal is open
    document.body.style.overflow = 'hidden';
}

// Close background generator modal
function closeBackgroundModal() {
    const modal = document.getElementById('background-modal');
    modal.style.display = 'none';
    
    // Re-enable body scroll
    document.body.style.overflow = '';
}

// Close modal when clicking outside of it
document.addEventListener('click', (e) => {
    const modal = document.getElementById('background-modal');
    if (e.target === modal) {
        closeBackgroundModal();
    }
});

// Close modal with Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeBackgroundModal();
    }
});
// Implementation guide dialog
function openGuideModal() {
    document.getElementById('guide-modal').style.display = 'flex';
    document.body.style.overflow = 'hidden';
}

function closeGuideModal() {
    document.getElementById('guide-modal').style.display = 'none';
    document.body.style.overflow = '';
}

document.addEventListener('click', (e) => {
    if (e.target === document.getElementById('guide-modal')) closeGuideModal();
});

document.addEventListener('keydown', (e) => {
    const guide = document.getElementById('guide-modal');
    if (e.key === 'Escape' && guide && guide.style.display === 'flex') closeGuideModal();
});

// Open help/about modal
function openHelpModal() {
    const modal = document.getElementById('help-modal');
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
}

// Close help/about modal
function closeHelpModal() {
    const modal = document.getElementById('help-modal');
    modal.style.display = 'none';
    document.body.style.overflow = '';
}

// Close help modal when clicking outside or pressing Escape
document.addEventListener('click', (e) => {
    const helpModal = document.getElementById('help-modal');
    if (e.target === helpModal) {
        closeHelpModal();
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const helpModal = document.getElementById('help-modal');
        if (helpModal && helpModal.style.display === 'flex') {
            closeHelpModal();
        }
    }
});