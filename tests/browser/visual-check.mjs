// Compares the sanitized original rendering of each previewed asset with its normalized
// (published) rendering in headless Chrome/Edge, and flags meaningful differences for review.
//
//   node tests/browser/visual-check.mjs <report-dir> [--threshold 0.02]
//
// Reads <report-dir>/qa-report.json, adds a "visual" result to each previewed asset, and writes
// the report back. Assets with a meaningful difference become "needs_review". Re-render the
// summary afterwards with: python python/render_report.py <report-dir>
// If no browser is available the check is skipped (exit 0) and the report says so.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, findBrowser } from './cdp.mjs';

const dir = process.argv[2];
if (!dir) { console.error('usage: visual-check.mjs <report-dir> [--threshold 0.02]'); process.exit(2); }
const tIdx = process.argv.indexOf('--threshold');
const THRESHOLD = tIdx > 0 ? Number(process.argv[tIdx + 1]) : 0.02;
const reportPath = join(dir, 'qa-report.json');
const report = JSON.parse(readFileSync(reportPath, 'utf8'));
const items = report.assets.filter((a) => a.preview);

if (!items.length) { console.log('visual-check: nothing to compare'); process.exit(0); }
if (!findBrowser()) {
  report.visualCheck = { ran: false, reason: 'No Chrome/Edge available' };
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log('visual-check: skipped (no browser found)');
  process.exit(0);
}

const toDataUrl = (rel) => 'data:image/svg+xml;base64,' + readFileSync(join(dir, 'review', rel)).toString('base64');

const page = await launch();
await page.goto('about:blank');
await page.eval(`
  window.__render = (src, w, h) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
      resolve(ctx.getImageData(0, 0, w, h).data);
    };
    img.onerror = () => reject(new Error('image failed to load'));
    img.src = src;
  });
  window.__compare = async (a, b, w, h, alphaOnly) => {
    const [pa, pb] = await Promise.all([__render(a, w, h), __render(b, w, h)]);
    let diff = 0, ink = 0;
    for (let i = 0; i < pa.length; i += 4) {
      const aA = pa[i + 3], aB = pb[i + 3];
      if (aA > 16 || aB > 16) ink++;
      let d = Math.abs(aA - aB) > 64;
      if (!d && !alphaOnly && aA > 128 && aB > 128) {
        d = Math.max(Math.abs(pa[i] - pb[i]), Math.abs(pa[i + 1] - pb[i + 1]), Math.abs(pa[i + 2] - pb[i + 2])) > 64;
      }
      if (d) diff++;
    }
    return { diff, ink };
  };
  'ok'`);

let flagged = 0, failed = 0;
for (const a of items) {
  const [, , vw, vh] = a.viewBox.split(/[\s,]+/).map(Number);
  // Render at the artwork's own size (scale 1). Published symbols use non-scaling strokes, which
  // only match the upload at scale 1. Very large artboards are skipped rather than downscaled.
  if (Math.max(vw, vh) > 4000) {
    a.visual = { ratio: null, message: 'Too large to compare automatically; check the previews by eye.' };
    continue;
  }
  const w = Math.max(1, Math.round(vw)), h = Math.max(1, Math.round(vh));
  try {
    const { diff, ink } = await page.eval(`__compare(${JSON.stringify(toDataUrl(a.preview.original))}, ${JSON.stringify(toDataUrl(a.preview.normalized))}, ${w}, ${h}, ${a.monoColor ? 'true' : 'false'})`);
    const ratio = ink ? diff / ink : 0;
    const meaningful = ratio > THRESHOLD;
    a.visual = {
      ratio: Number(ratio.toFixed(4)),
      message: meaningful
        ? `Rendering differs from the upload on ${(ratio * 100).toFixed(1)}% of the drawn area. Compare the previews.`
        : `Rendering matches the upload${a.monoColor ? ' (shape check; color now follows the color picker)' : ''}.`,
    };
    if (meaningful) {
      flagged++;
      a.findings.push({ level: 'review', message: a.visual.message });
      if (a.status !== 'rejected') a.status = 'needs_review';
    }
  } catch (e) {
    failed++;
    a.visual = { ratio: null, message: `Couldn't render for comparison (${e.message}).` };
    a.findings.push({ level: 'review', message: a.visual.message });
    if (a.status !== 'rejected') a.status = 'needs_review';
  }
}
await page.close();

const recount = (list) => list.reduce((m, x) => ((m[x.status] = (m[x.status] || 0) + 1), m), {});
report.counts = { all: recount(report.assets), changed: recount(report.assets.filter((x) => x.changed)) };
report.visualCheck = { ran: true, compared: items.length, flagged, failed, threshold: THRESHOLD };
writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
console.log(`visual-check: compared ${items.length}, flagged ${flagged}, failed ${failed}`);
