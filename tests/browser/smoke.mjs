// Browser smoke test for the built site.
// usage: node tests/browser/smoke.mjs <site-dir> [screenshot-dir]
// Serves <site-dir> under /gep-icon-library/ (like a GitHub Pages project site) to prove URLs are
// subpath-safe, then checks the hero, cards, search, tabs, copy, keyboard focus, three viewport
// sizes and reduced motion. Exits 0 on success, 1 on failure, 0 with a notice if no browser exists.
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
        h1: document.querySelectorAll('h1').length,
      };
    })()`);
    check(`${label}: no horizontal overflow`, m.overflow <= 0, `${m.overflow}px`);
    check(`${label}: showcase assets resolved from sprite`, m.uses > 0 && m.empty === 0 && m.drawn === m.uses, `${m.drawn}/${m.uses}`);
    if (label === 'desktop') {
      check('hero stats come from data', /\d/.test(m.stats) && /pictograph/.test(m.stats), m.stats);
      check('showcase snippet shows real markup', /<use href=".*#[\w-]+"><\/use>/.test(m.code));
      check('exactly one h1', m.h1 === 1);
    }
    if (shots) {
      await writeFile(join(shots, `${label}-top.png`), await page.screenshot());
      await writeFile(join(shots, `${label}-full.png`), await page.screenshot(true));
    }
  }

  // Desktop interaction checks
  await page.viewport(1440, 900, { reducedMotion: true });
  await page.goto(base);
  await page.waitFor(`document.querySelectorAll('#pictograph-grid .card').length > 0`);
  const cards0 = await page.eval(`document.querySelectorAll('#pictograph-grid .card').length`);
  check('pictograph cards render', cards0 > 0, `${cards0}`);
  const brokenUse = await page.eval(`[...document.querySelectorAll('#pictograph-grid .card use')].filter(u => u.getBBox().width === 0).length`);
  check('card previews draw from the sprite', brokenUse === 0, `${brokenUse} empty`);

  check('reduced motion disables smooth scroll', (await page.eval(`getComputedStyle(document.documentElement).scrollBehavior`)) === 'auto');
  await page.eval(`document.getElementById('explore-library').click()`);
  await page.sleep(300);
  check('Explore moves focus to search', (await page.eval(`document.activeElement.id`)) === 'search-input');

  await page.type('gloves');
  await page.eval(`document.getElementById('search-input').dispatchEvent(new Event('input'))`);
  await page.sleep(400);
  const afterSearch = await page.eval(`({n: document.querySelectorAll('#pictograph-grid .card').length, count: document.getElementById('result-count').textContent})`);
  check('search filters cards', afterSearch.n > 0 && afterSearch.n < cards0 + 1 && /match/.test(afterSearch.count), `${afterSearch.n}; "${afterSearch.count}"`);
  await page.eval(`resetFilters ? resetFilters() : null`);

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
    await page.eval(`switchTab('pictograph')`);
  } else {
    check('Tabler tab (not in this build)', true, 'skipped');
  }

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

  // Keyboard: the help modal opens from the hero, traps focus, Escape closes and restores focus
  await page.eval(`document.querySelector('.hero-btn-secondary').focus()`);
  await page.key('Enter', 'Enter', 13);
  await page.sleep(200);
  check('help modal takes focus', await page.eval(`document.getElementById('help-modal').contains(document.activeElement)`));
  for (let i = 0; i < 5; i++) await page.key('Tab', 'Tab', 9);
  check('focus stays in the modal', await page.eval(`document.getElementById('help-modal').contains(document.activeElement)`));
  await page.key('Escape', 'Escape', 27);
  await page.sleep(100);
  check('Escape closes and restores focus', await page.eval(`document.getElementById('help-modal').style.display === 'none' && document.activeElement.classList.contains('hero-btn-secondary')`));
  check('no contributor entry points on the site', await page.eval(`!/contribute/i.test(document.body.innerText)`));

  // Help modal still opens from the header button
  await page.eval(`document.querySelector('.hero-btn-secondary').click()`);
  await page.sleep(100);
  check('help modal opens', await page.eval(`document.getElementById('help-modal').style.display === 'flex'`));
  await page.key('Escape', 'Escape', 27);

  const errors = page.consoleErrors.filter(e => !/favicon/.test(e));
  check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('smoke test ran to completion', false, e.message);
} finally {
  await page.close();
  server.close();
}
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
