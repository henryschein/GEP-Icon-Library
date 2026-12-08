// Visual matcher used by python/import_figma.py --visual: renders SVGs to blurred ink maps and
// reports the most similar existing assets. usage: node tools/visual-match.mjs in.json out.json
// input: {existing:[{key,svg}], candidates:[{key,svg}]}
import { readFileSync, writeFileSync } from 'node:fs';
import { launch } from '../tests/browser/cdp.mjs';

const [inp, out] = process.argv.slice(2);
const data = JSON.parse(readFileSync(inp, 'utf8'));
const page = await launch();
await page.goto('about:blank');
await page.eval(`
window.__ink = (svg, N = 64, R = 2, PASSES = 2) => new Promise((res) => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = N; c.height = N;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, N, N);
    const d = ctx.getImageData(0, 0, N, N).data; const v = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) { const a = d[i*4+3] / 255; const lum = (d[i*4] + d[i*4+1] + d[i*4+2]) / 765; v[i] = a * (1 - lum); }
    // box blur radius 2, twice
    let cur = v;
    for (let pass = 0; pass < PASSES; pass++) {
      const o = new Float32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let s = 0, n = 0;
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; s += cur[yy * N + xx]; n++; }
        o[y * N + x] = s / n; }
      cur = o; }
    let m = 0; for (const x of cur) m += x; m /= cur.length;
    let nn = 0; for (let i = 0; i < cur.length; i++) { cur[i] -= m; nn += cur[i] * cur[i]; }
    nn = Math.sqrt(nn) || 1; for (let i = 0; i < cur.length; i++) cur[i] /= nn;
    res(cur);
  };
  img.onerror = () => res(null);
  img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
});
window.__sets = {};
window.__load = async (name, items) => { window.__sets[name] = []; for (const it of items) window.__sets[name].push({ key: it.key, v: await __ink(it.svg), f: await __ink(it.svg, 128, 1, 1) }); return window.__sets[name].filter(x => !x.v).map(x => x.key); };
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
window.__match = (a, b, top) => __sets[a].map(x => {
  const scores = [];
  for (const y of __sets[b]) { if (!x.v || !y.v || x.key === y.key) continue; scores.push([dot(x.v, y.v), y]); }
  scores.sort((p, q) => q[0] - p[0]);
  // coarse score finds candidates; the sharp (128px, light blur) score decides "same artwork"
  return { key: x.key, best: scores.slice(0, top).map(([s, y]) => ({ key: y.key, score: +s.toFixed(3), sharp: +dot(x.f, y.f).toFixed(3) })) };
});
'ok'`);
const fails1 = await page.eval(`__load('existing', ${JSON.stringify(data.existing)})`);
const fails2 = await page.eval(`__load('cand', ${JSON.stringify(data.candidates)})`);
const vsExisting = await page.eval(`__match('cand', 'existing', 3)`);
const vsCand = await page.eval(`__match('cand', 'cand', 2)`);
writeFileSync(out, JSON.stringify({ fails: [...fails1, ...fails2], vsExisting, vsCand }, null, 1));
await page.close();
console.log('done', fails1.length, fails2.length);
