/* Page shell for the GEP Icon Library: hero showcase, live counts, extra icon
   sets and modal focus handling. Card rendering, filtering and exports live in main.js.
   main.js calls window.onLibraryConfigLoaded / window.onLibraryFiltered when data changes. */
(function () {
    'use strict';

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const TYPE_LABELS = {
        pictograph: ['pictograph', 'pictographs'],
        UI: ['UI icon', 'UI icons'],
        wireblock: ['wireblock', 'wireblocks'],
        tabler: ['Tabler icon', 'Tabler icons'],
    };
    const TAB_TYPES = { pictograph: 'pictograph', ui: 'UI', wireblock: 'wireblock', tabler: 'tabler' };

    // Preferred showcase assets. If one is ever removed, the next candidate (or the first asset of
    // that type) is used, so the hero never shows an empty frame.
    const SHOWCASE = {
        'pictograph': ['Business_24-7', 'Business_Customer-Service', 'Business_Technology-v2'],
        'pictograph-2': ['Medical_Gloves', 'Business_Ecommerce', 'Business_Global-Supplier'],
        'pictograph-3': ['Dental_Burs-Diamond', 'Product-Categories_Microscopes', 'Business_Handshake-Partner'],
        'pictograph-4': ['Business_Handshake-Partner', 'Business_Financial', 'Corporate_Training'],
        'wireblock': ['Business-Concepts_3D', 'Business-Concepts_Connect', 'Business-Concepts_Growth'],
        'ui': ['thumbs-up', 'arrow-circle-right', 'Go-Forward-Fill'],
        'hero-wire': ['Business-Concepts_Future-Plans', 'Business-Concepts_Connection', 'Business-Concepts_Focus'],
    };
    const SHOWCASE_TYPES = { 'pictograph': 'pictograph', 'pictograph-2': 'pictograph', 'pictograph-3': 'pictograph',
        'pictograph-4': 'pictograph', 'wireblock': 'wireblock', 'ui': 'UI', 'hero-wire': 'wireblock' };

    let config = null;

    function countsByType(cfg) {
        const counts = {};
        cfg.icons.forEach(i => { counts[i.type] = (counts[i.type] || 0) + 1; });
        (cfg.libraries || []).forEach(l => { if (!counts[l.type]) counts[l.type] = l.count; });
        return counts;
    }

    function plural(type, n) {
        const [one, many] = TYPE_LABELS[type] || [type, type];
        return `${n.toLocaleString()} ${n === 1 ? one : many}`;
    }

    // ---------------------------------------------------------------- hero
    function pickShowcase(cfg) {
        const used = new Set();
        const byType = {};
        cfg.icons.forEach(i => { (byType[i.type] = byType[i.type] || []).push(i.id); });
        const ids = new Set(cfg.icons.map(i => i.id));
        const picks = {};
        for (const [slot, candidates] of Object.entries(SHOWCASE)) {
            let id = candidates.find(c => ids.has(c) && !used.has(c));
            if (!id) id = (byType[SHOWCASE_TYPES[slot]] || []).find(c => !used.has(c));
            if (id) { picks[slot] = id; used.add(id); }
        }
        return picks;
    }

    function renderShowcase(cfg) {
        const showcase = document.getElementById('hero-showcase');
        if (!showcase) return;
        const picks = pickShowcase(cfg);
        if (!picks.pictograph || !picks.wireblock) return; // keep the hero text-only rather than half-empty
        const sprite = renderSpriteUrl();
        showcase.querySelectorAll('[data-showcase]').forEach(svg => {
            const id = picks[svg.dataset.showcase];
            const item = id && cfg.icons.find(i => i.id === id);
            if (!item) { svg.closest('figure, .sc-mini-card')?.remove(); svg.remove(); return; }
            svg.setAttribute('viewBox', item.viewBox);
            svg.setAttribute('aria-hidden', 'true');
            svg.setAttribute('focusable', 'false');
            svg.querySelector('use').setAttribute('href', `${sprite}#${id}`);
        });
        const code = document.getElementById('showcase-code');
        if (code) {
            const url = snippetSpriteUrl().replace(/^.*\/(dist\/[^/]+)$/, '…/$1');
            code.textContent = `<svg class="hs-pictograph hs-blue">\n  <use href="${url}#${picks.pictograph}"></use>\n</svg>`;
            if (typeof hljs !== 'undefined') { code.className = 'language-xml'; hljs.highlightElement(code); }
        }
        showcase.hidden = false;
        document.querySelector('.hero')?.classList.add('has-showcase');
    }

    function renderStats(cfg) {
        const el = document.getElementById('hero-stats');
        if (!el) return;
        const counts = countsByType(cfg);
        const parts = ['pictograph', 'UI', 'wireblock', 'tabler']
            .filter(t => counts[t])
            .map(t => {
                const [one, many] = TYPE_LABELS[t];
                return `<span><strong>${counts[t].toLocaleString()}</strong> ${counts[t] === 1 ? one : many}</span>`;
            });
        if (!parts.length) return;
        el.innerHTML = parts.join('<span class="dot" aria-hidden="true">·</span>');
        el.hidden = false;
    }

    // ---------------------------------------------------------------- library chrome
    function updateCount(tab, shown, query, category) {
        const el = document.getElementById('result-count');
        const cfg = config || (typeof currentConfig !== "undefined" ? currentConfig : null);
        if (!el || !cfg) return;
        const type = TAB_TYPES[tab];
        const total = cfg.icons.filter(i => i.type === type).length ||
            ((cfg.libraries || []).find(l => l.type === type) || {}).count || 0;
        const filtered = (query && query.trim()) || (category && category !== 'all');
        el.textContent = filtered
            ? `${shown.toLocaleString()} of ${plural(type, total)} match`
            : `Showing all ${plural(type, total)}`;
    }

    function setupLibraries(cfg) {
        const tabler = (cfg.libraries || []).find(l => l.type === 'tabler');
        const btn = document.getElementById('tabler-tab-btn');
        if (!tabler || !btn) return;
        btn.hidden = false;
        const note = document.getElementById('tabler-note');
        if (note) {
            note.textContent = '';
            const strong = document.createElement('strong');
            strong.textContent = `${tabler.label}${tabler.version ? ' ' + tabler.version : ''}`;
            note.append(strong, ': open-source icons from ');
            const home = document.createElement('a');
            home.href = tabler.homepage || 'https://tabler.io/icons';
            home.textContent = 'tabler.io';
            home.rel = 'noopener';
            note.append(home, `, kept in their own sprite so the GEP sprite stays small. Size them with the hs-icon classes. ${tabler.licenseName || ''} license: `);
            const lic = document.createElement('a');
            lic.href = tabler.license || '#';
            lic.textContent = 'view';
            note.append(lic, '.');
        }
    }

    function explore(event) {
        event.preventDefault();
        const target = document.getElementById('library');
        target.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
        const search = document.getElementById('search-input');
        const visible = search && search.offsetParent !== null;
        (visible ? search : target).focus({ preventScroll: true });
        history.replaceState(null, '', '#library');
    }

    // ---------------------------------------------------------------- modals: focus in, trap, restore
    const openers = {};
    const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

    function activate(id, opener) {
        const modal = document.getElementById(id);
        if (!modal) return;
        openers[id] = opener instanceof HTMLElement ? opener : document.activeElement;
        requestAnimationFrame(() => modal.querySelector('.modal-close')?.focus());
    }

    function restore(id) {
        const el = openers[id];
        delete openers[id];
        if (el && document.contains(el)) el.focus();
    }

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab') return;
        const modal = Array.from(document.querySelectorAll('.modal')).find(m => m.style.display === 'flex');
        if (!modal) return;
        const items = Array.from(modal.querySelectorAll(FOCUSABLE)).filter(el => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        else if (!modal.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    });

    function wrap(name, after) {
        const original = window[name];
        if (typeof original !== 'function') return;
        window[name] = function (...args) {
            const result = original.apply(this, args);
            after(...args);
            return result;
        };
    }

    // ---------------------------------------------------------------- hooks from main.js
    window.onLibraryConfigLoaded = function (cfg) {
        config = cfg;
        renderStats(cfg);
        renderShowcase(cfg);
        setupLibraries(cfg);
    };
    window.onLibraryFiltered = updateCount;

    document.addEventListener('DOMContentLoaded', () => {
        document.getElementById('explore-library')?.addEventListener('click', explore);
        // Small screens: facets fold away behind a "Filters" button.
        const toggle = document.getElementById('filters-toggle');
        toggle?.addEventListener('click', () => {
            const bar = document.getElementById('filter-container');
            const open = bar.classList.toggle('show-facets');
            toggle.setAttribute('aria-expanded', String(open));
        });
        // Focus handling for the existing modals, without changing how they open or close.
        wrap('openHelpModal', (opener) => activate('help-modal', opener));
        wrap('closeHelpModal', () => restore('help-modal'));
        wrap('openBackgroundGenerator', () => activate('background-modal', document.activeElement));
        wrap('closeBackgroundModal', () => restore('background-modal'));
    });
})();
