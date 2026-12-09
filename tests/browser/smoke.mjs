// Browser smoke test for the built site.
// usage: node tests/browser/smoke.mjs <site-dir> [screenshot-dir]
// Serves <site-dir> under /gep-icon-library/ (like a GitHub Pages project site) to prove URLs are
// subpath-safe, then checks the hero, cards, search, filters (rail, chips and the mobile drawer),
// tabs, copy, the implementation guide, keyboard focus, three viewport sizes and reduced motion. Exits 0 on success, 1 on failure, 0 with a notice if no browser exists.
import { createServer } from 'node:http';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { findBrowser, launch } from './cdp.mjs';

const [siteArg, shotArg] = process.argv.slice(2);
if (!siteArg) { console.error('usage: node smoke.mjs <site-dir> [screenshot-dir]'); process.exit(2); }
const root = resolve(siteArg);
const PREFIX = '/gep-icon-library/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };

if (!findBrowser()) {
  console.log('SKIPPED: no Chrome or Edge found (set CHROME_PATH to run the browser smoke test).');
  process.exit(0);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith(PREFIX)) { res.writeHead(404); return res.end('outside base path'); }
  let rel = decodeURIComponent(url.pathname.slice(PREFIX.length)) || 'index.html';
  const file = normalize(join(root, rel));
  if (!file.startsWith(root + sep) && file !== root) { res.writeHead(403); return res.end(); }
  try {
    const s = await stat(file);
    const target = s.isDirectory() ? join(file, 'index.html') : file;
    const body = await readFile(target);
    res.writeHead(200, { 'content-type': TYPES[extname(target)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}${PREFIX}`;

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' (' + detail + ')' : ''}`); };
const shots = shotArg ? resolve(shotArg) : null;
if (shots) await mkdir(shots, { recursive: true });

const page = await launch();
try {
  await page.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], origin: base.replace(/\/gep-icon-library\/$/, '') }).catch(() => {});

  for (const [w, h, label] of [[1440, 900, 'desktop'], [768, 1024, 'tablet'], [375, 812, 'mobile']]) {
    await page.viewport(w, h);
    await page.goto(base);
    await page.waitFor(`document.querySelectorAll('#pictograph-grid .card').length > 0`);
    await page.waitFor(`!document.getElementById('hero-showcase').hidden`);
    // External sprite references draw asynchronously; give them a moment before measuring.
    await page.waitFor(`[...document.querySelectorAll('#hero-showcase svg[data-showcase] use')].every(u => u.getBBox().width > 0)`, 20000).catch(() => {});
    const m = await page.eval(`(() => {
      const sc = document.getElementById('hero-showcase');
      const uses = [...sc.querySelectorAll('use')].map(u => u.getAttribute('href'));
      const box = sc.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        uses: uses.length, empty: uses.filter(u => !u || !u.includes('#')).length,
        drawn: [...sc.querySelectorAll('svg[data-showcase]')].filter(s => s.getBBox && s.querySelector('use').getBBox().width > 0).length,
        stats: document.getElementById('hero-stats').textContent,
        showcaseW: Math.round(box.width),
        code: document.getElementById('showcase-code').textContent,
        guide: document.getElementById('guide-example').textContent,
        h1: document.querySelectorAll('h1').length,
      };
    })()`);
    check(`${label}: no horizontal overflow`, m.overflow <= 0, `${m.overflow}px`);
    check(`${label}: showcase assets resolved from sprite`, m.uses > 0 && m.empty === 0 && m.drawn === m.uses, `${m.drawn}/${m.uses}`);
    if (label === 'desktop') {
      check('hero stats come from data', /\d/.test(m.stats) && /pictograph/.test(m.stats), m.stats);
      check('showcase snippet shows real markup', /<use href=".*#[\w-]+"><\/use>/.test(m.code));
      check('guide example shows real markup', /<use href=".*#[\w-]+"><\/use>/.test(m.guide));
      check('exactly one h1', m.h1 === 1);
    }
    if (shots) {
      await writeFile(join(shots, `${label}-top.png`), await page.screenshot());
      await writeFile(join(shots, `${label}-full.png`), await page.screenshot(true));
    }
  }

  // Shared links restore the tab and filters
  await page.goto(base + '?tab=wireblock&q=circle&shape=square');
  await page.waitFor(`document.querySelectorAll('#wireblock-grid .card').length > 0`);
  const linked = await page.eval(`({ tab: currentTab, q: document.getElementById('search-input').value, shape: document.getElementById('shape-filter').value })`);
  check('shared link restores tab and filters', linked.tab === 'wireblock' && linked.q === 'circle' && linked.shape === 'square', JSON.stringify(linked));

  // Desktop interaction checks
  await page.viewport(1440, 900, { reducedMotion: true });
  await page.goto(base);
  await page.waitFor(`document.querySelectorAll('#pictograph-grid .card').length > 0`);
  const cards0 = await page.eval(`document.querySelectorAll('#pictograph-grid .card').length`);
  await page.waitFor(`[...document.querySelectorAll('#pictograph-grid .card use')].every(u => u.getBBox().width > 0)`, 20000).catch(() => {});
  check('pictograph cards render', cards0 > 0, `${cards0}`);
  const brokenUse = await page.eval(`[...document.querySelectorAll('#pictograph-grid .card use')].filter(u => u.getBBox().width === 0).length`);
  check('card previews draw from the sprite', brokenUse === 0, `${brokenUse} empty`);

  check('reduced motion disables smooth scroll', (await page.eval(`getComputedStyle(document.documentElement).scrollBehavior`)) === 'auto');
  await page.eval(`document.getElementById('explore-library').click()`);
  await page.sleep(300);
  check('Explore moves focus to search', (await page.eval(`document.activeElement.id`)) === 'search-input');

  await page.type('gloves');
  await page.eval(`document.getElementById('search-input').dispatchEvent(new Event('input'))`);
  await page.waitFor(`/match/.test(document.getElementById('result-count').textContent)`, 10000).catch(() => {});
  const afterSearch = await page.eval(`({n: document.querySelectorAll('#pictograph-grid .card').length, count: document.getElementById('result-count').textContent})`);
  check('search filters cards', afterSearch.n > 0 && afterSearch.n < cards0 + 1 && /match/.test(afterSearch.count), `${afterSearch.n}; "${afterSearch.count}"`);
  await page.eval(`resetFilters ? resetFilters() : null`);

  // Search quality: meaning, typos, facets, shareable URL, keyboard shortcut
  const runQuery = async (q) => {
    await page.eval(`(() => { const i = document.getElementById('search-input'); i.value = ${JSON.stringify(q)}; runFilters(); })()`);
    await page.sleep(150);
    return page.eval(`({ ids: [...document.querySelectorAll('#pictograph-grid .card')].map(c => c.dataset.id),
      feedback: document.getElementById('search-feedback').textContent,
      related: document.querySelectorAll('#related-tags .chip').length,
      tabCount: document.querySelector('.tab-btn.active .tab-count')?.textContent || '' })`);
  };
  let r = await runQuery('tooth cleaning');
  check('search by meaning ("tooth cleaning")', r.ids.length > 0 && r.ids.slice(0, 5).some(id => /Tooth-Paste|Oral|Cleaning|Hygiene/.test(id)), r.ids.slice(0, 3).join(', '));
  check('refine suggestions and tab counts shown', r.related > 0 && /\d/.test(r.tabCount), `${r.related} chips, tab ${r.tabCount}`);
  r = await runQuery('dentsit');
  check('typos still find results', r.ids.includes('Dental_Dentist') && /close spellings/.test(r.feedback), r.feedback);
  r = await runQuery('drill');
  check('synonyms ("drill" finds handpieces)', r.ids.includes('Dental_Handpieces'), r.ids.slice(0, 4).join(', '));
  check('search state is in the URL', /[?&]q=drill/.test(await page.eval('location.search')));
  await page.eval(`resetFilters()`);
  await page.sleep(100);
  const chip = await page.eval(`(() => { const b = document.querySelector('#category-chips input[type=checkbox]'); b.click(); return b.dataset.category; })()`);
  await page.sleep(150);
  const chipState = await page.eval(`({ checked: document.querySelector('#category-chips [data-category="${chip}"]').checked,
    n: filteredIconsGlobal.length, all: currentConfig.icons.filter(i => i.type === 'pictograph').length })`);
  check('category checkboxes filter', chipState.checked && chipState.n > 0 && chipState.n < chipState.all, `${chip}: ${chipState.n}/${chipState.all}`);

  // Active filter chips stay in sync with the rail; Clear filters keeps the search, Reset all clears it
  await page.eval(`(() => { const i = document.getElementById('search-input'); i.value = 'glove'; runFilters(); })()`);
  await page.sleep(150);
  const chips = await page.eval(`[...document.querySelectorAll('#active-filters .filter-chip')].map(b => b.getAttribute('aria-label'))`);
  check('active filter chip has an accessible label', chips.length === 1 && /^Remove filter: /.test(chips[0]), chips.join(', '));
  await page.eval(`document.querySelector('#active-filters .filter-chip').click()`);
  await page.sleep(150);
  const unchecked = await page.eval(`({ boxes: document.querySelectorAll('#category-chips input:checked').length, chips: document.querySelectorAll('#active-filters .filter-chip').length, q: document.getElementById('search-input').value })`);
  check('removing a chip unchecks the rail and keeps the search', unchecked.boxes === 0 && unchecked.chips === 0 && unchecked.q === 'glove', JSON.stringify(unchecked));
  await page.eval(`(() => { document.querySelector('#category-chips input[type=checkbox]').click(); })()`);
  await page.sleep(100);
  await page.eval(`document.getElementById('clear-filters').click()`);
  await page.sleep(150);
  const cleared = await page.eval(`({ boxes: document.querySelectorAll('#category-chips input:checked').length, q: document.getElementById('search-input').value, hidden: document.getElementById('clear-filters').hidden })`);
  check('Clear filters keeps the search text', cleared.boxes === 0 && cleared.q === 'glove' && cleared.hidden, JSON.stringify(cleared));
  await page.eval(`resetFilters()`);
  await page.sleep(100);
  check('Reset all clears the search', (await page.eval(`document.getElementById('search-input').value`)) === '');
  await page.eval(`document.body.focus()`);
  await page.key('/', 'Slash', 191);
  await page.sleep(50);
  check('"/" focuses search', (await page.eval(`document.activeElement.id`)) === 'search-input');
  await page.eval(`document.activeElement.blur()`);

  for (const tab of ['ui', 'wireblock']) {
    await page.eval(`switchTab('${tab}')`);
    await page.waitFor(`document.querySelectorAll('#${tab}-grid .card').length > 0`);
    check(`${tab} tab renders`, true);
  }
  const hasTabler = await page.eval(`!document.getElementById('tabler-tab-btn').hidden`);
  if (hasTabler) {
    await page.eval(`switchTab('tabler')`);
    await page.waitFor(`document.querySelectorAll('#tabler-grid .card').length > 0`, 30000);
    await page.sleep(300);
    const t = await page.eval(`(() => { const c = document.querySelector('#tabler-grid .card'); const u = c.querySelector('use');
      return { drawn: u.getBBox().width > 0, note: document.getElementById('tabler-note').textContent, pressed: document.getElementById('tabler-tab-btn').getAttribute('aria-pressed') }; })()`);
    check('Tabler tab lazy-loads and draws', t.drawn && /license/i.test(t.note) && t.pressed === 'true', t.note.slice(0, 60));
  } else {
    check('Tabler tab (hidden or not in this build)', true, 'skipped');
  }
  await page.eval(`switchTab('pictograph')`);

  // Copy snippet: the copy buttons put the sprite URL and symbol id on the clipboard
  const copied = await page.eval(`(async () => {
    let text = null;
    const orig = navigator.clipboard && navigator.clipboard.writeText;
    if (navigator.clipboard) navigator.clipboard.writeText = async (t) => { text = t; };
    document.execCommand = ((o) => function (cmd) { if (cmd === 'copy') text = text || window.getSelection().toString(); return true; })(document.execCommand);
    const btn = [...document.querySelectorAll('#pictograph-grid .card button')].find(b => /copy/i.test(b.textContent));
    btn.click();
    await new Promise(r => setTimeout(r, 300));
    return text;
  })()`);
  check('copy button copies <use> markup', !!copied && /<use[^>]+#/.test(copied), (copied || '').slice(0, 80).replace(/\s+/g, ' '));
  const copyBtn = await page.eval(`(() => { const b = document.querySelector('#pictograph-grid .card .copy-btn'); return { text: b.textContent.trim(), copied: b.classList.contains('copied') }; })()`);
  check('copy button confirms', copyBtn.copied && /copied/i.test(copyBtn.text), JSON.stringify(copyBtn));

  // Card controls: color picker by keyboard, border switch without layout shift
  const card = `document.querySelector('#pictograph-grid .card')`;
  const pickerClosedAtLoad = await page.eval(`document.querySelectorAll('#pictograph-grid .color-option').length`);
  check('color swatches are built only when a picker opens', pickerClosedAtLoad === 0, `${pickerClosedAtLoad} built at load`);
  await page.eval(`${card}.querySelector('.color-picker-button').click()`);
  const pickerOpen = await page.eval(`(() => { const c = ${card}; return { expanded: c.querySelector('.color-picker-button').getAttribute('aria-expanded'), focus: document.activeElement.classList.contains('color-option') }; })()`);
  check('color picker opens and focuses the current color', pickerOpen.expanded === 'true' && pickerOpen.focus, JSON.stringify(pickerOpen));
  await page.key('ArrowRight', 'ArrowRight', 39);
  await page.key('Enter', 'Enter', 13);
  const picked = await page.eval(`(() => { const c = ${card}; return { cls: c.dataset.currentColor, code: c.querySelector('code').textContent, expanded: c.querySelector('.color-picker-button').getAttribute('aria-expanded'), focusBack: document.activeElement === c.querySelector('.color-picker-button') }; })()`);
  check('arrow keys and Enter choose a color and update the snippet', picked.cls !== 'hs-blue' && picked.code.includes(picked.cls) && picked.expanded === 'false' && picked.focusBack, JSON.stringify({ ...picked, code: undefined }));
  await page.eval(`${card}.querySelector('.color-picker-button').click()`);
  await page.key('Escape', 'Escape', 27);
  check('Escape closes the color picker', (await page.eval(`${card}.querySelector('.color-picker-button').getAttribute('aria-expanded')`)) === 'false');
  const border = await page.eval(`(() => { const c = ${card}; const h0 = c.querySelector('.code-block').offsetHeight; c.querySelector('input[id^="border-"]').click(); return { h0, h1: c.querySelector('.code-block').offsetHeight, code: c.querySelector('code').textContent.includes('hs-pictograph-border'), preview: c.querySelector('.preview-area svg').classList.contains('hs-pictograph-border') }; })()`);
  check('Add border updates preview and snippet without resizing the card', border.code && border.preview && border.h0 === border.h1, JSON.stringify(border));

  // Implementation guide: a dialog with the master CSS and sprite details
  await page.eval(`document.getElementById('guide-btn').focus(); document.getElementById('guide-btn').click()`);
  await page.sleep(150);
  const guide = await page.eval(`({ open: document.getElementById('guide-modal').style.display === 'flex', focus: document.getElementById('guide-modal').contains(document.activeElement),
    sprite: /\.svg/.test(document.getElementById('sprite-info').textContent), css: document.getElementById('master-css-code').textContent.length > 100 })`);
  check('implementation guide opens with CSS and sprite info', guide.open && guide.focus && guide.sprite && guide.css, JSON.stringify(guide));
  const cssCopy = await page.eval(`(async () => { let n = 0; navigator.clipboard.writeText = async (t) => { n = t.length; };
    document.getElementById('copy-master-css').click(); await new Promise(r => setTimeout(r, 200));
    return { n, label: document.getElementById('copy-master-css').textContent.trim() }; })()`);
  check('Copy master CSS copies the collapsed stylesheet', cssCopy.n > 100 && /copied/i.test(cssCopy.label), JSON.stringify(cssCopy));
  await page.key('Escape', 'Escape', 27);
  await page.sleep(100);
  check('guide closes and restores focus', await page.eval(`document.getElementById('guide-modal').style.display === 'none' && document.activeElement.id === 'guide-btn'`));

  // Keyboard: the help modal opens from the hero, traps focus, Escape closes and restores focus
  await page.eval(`document.getElementById('about-btn').focus()`);
  await page.key('Enter', 'Enter', 13);
  const helpFocused = await page.waitFor(`document.getElementById('help-modal').contains(document.activeElement)`, 10000).catch(() => false);
  check('help modal takes focus', helpFocused, helpFocused ? '' : await page.eval(`JSON.stringify({ display: document.getElementById('help-modal').style.display, active: document.activeElement.outerHTML.slice(0, 80) })`));
  for (let i = 0; i < 5; i++) await page.key('Tab', 'Tab', 9);
  check('focus stays in the modal', await page.eval(`document.getElementById('help-modal').contains(document.activeElement)`));
  await page.key('Escape', 'Escape', 27);
  await page.sleep(100);
  check('Escape closes and restores focus', await page.eval(`document.getElementById('help-modal').style.display === 'none' && document.activeElement.id === 'about-btn'`));
  check('no contributor entry points on the site', await page.eval(`!/contribute/i.test(document.body.innerText)`));

  // Help modal still opens from the header button
  await page.eval(`document.getElementById('about-btn').click()`);
  await page.sleep(100);
  check('help modal opens', await page.eval(`document.getElementById('help-modal').style.display === 'flex'`));
  await page.key('Escape', 'Escape', 27);

  // Below 1024px the same filter panel becomes a drawer
  await page.viewport(390, 844, { reducedMotion: true });
  await page.goto(base);
  await page.waitFor(`document.querySelectorAll('#pictograph-grid .card').length > 0`);
  check('mobile: filter rail is hidden until opened', await page.eval(`getComputedStyle(document.getElementById('filter-panel')).visibility === 'hidden'`));
  await page.eval(`document.getElementById('filters-toggle').focus(); document.getElementById('filters-toggle').click()`);
  await page.sleep(100);
  const drawer = await page.eval(`({ open: document.getElementById('filter-panel').classList.contains('is-open'), focus: document.activeElement.id,
    modal: document.getElementById('filter-panel').getAttribute('aria-modal'), lock: document.body.style.overflow })`);
  check('mobile: Filters opens the drawer and moves focus', drawer.open && drawer.focus === 'filters-close' && drawer.modal === 'true' && drawer.lock === 'hidden', JSON.stringify(drawer));
  await page.key('Tab', 'Tab', 9, 8);
  check('mobile: focus stays in the drawer', await page.eval(`document.getElementById('filter-panel').contains(document.activeElement)`));
  await page.eval(`document.querySelector('#category-chips input[type=checkbox]').click()`);
  await page.sleep(100);
  check('mobile: Filters button shows the active count', (await page.eval(`document.getElementById('filter-count').textContent`)) === '1');
  await page.key('Escape', 'Escape', 27);
  await page.sleep(100);
  const closed = await page.eval(`({ open: document.getElementById('filter-panel').classList.contains('is-open'), focus: document.activeElement.id, lock: document.body.style.overflow })`);
  check('mobile: Escape closes the drawer and restores focus', !closed.open && closed.focus === 'filters-toggle' && closed.lock === '', JSON.stringify(closed));
  check('mobile: no horizontal overflow with filters', (await page.eval(`document.documentElement.scrollWidth - innerWidth`)) <= 0);

  const errors = page.consoleErrors.filter(e => !/favicon|runtime.lastError/.test(e));
  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  const state = await page.eval(`JSON.stringify({ url: location.href, config: typeof currentConfig !== 'undefined' && !!currentConfig,
    cards: document.querySelectorAll('.card').length, error: document.getElementById('error-container')?.textContent || '' })`).catch(() => '');
  check('smoke test ran to completion', false, `${e.message} ${state} ${page.consoleErrors.slice(0, 3).join(' | ')}`);
} finally {
  await page.close();
  server.close();
}
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
