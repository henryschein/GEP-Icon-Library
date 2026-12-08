// Renders sprite symbols to PNG with headless Chrome or Edge.
//
//   node tools/render-icons.mjs <sprite.svg> <ids.json> <out-dir> [--size 256] [--sheet 30]
//
// ids.json is a JSON array of symbol ids. Without --sheet, writes <out-dir>/<id>.png per symbol
// (dark ink on white, for vision models). With --sheet N, writes labelled contact sheets of N
// symbols each (sheet-01.png, ...) for a person to review.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from '../tests/browser/cdp.mjs';

const [spritePath, idsPath, outDir] = process.argv.slice(2);
if (!outDir) { console.error('usage: render-icons.mjs <sprite.svg> <ids.json> <out-dir> [--size 256] [--sheet N]'); process.exit(2); }
const opt = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 ? Number(process.argv[i + 1]) : dflt; };
const SIZE = opt('--size', 256);
const SHEET = opt('--sheet', 0);
const sprite = readFileSync(spritePath, 'utf8');
const ids = JSON.parse(readFileSync(idsPath, 'utf8'));
mkdirSync(outDir, { recursive: true });

// Pull each symbol out as a standalone SVG (viewBox + children), dark-blue ink.
const symbols = new Map();
for (const m of sprite.matchAll(/<symbol id="([^"]+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g)) symbols.set(m[1], [m[2], m[3]]);
const svgFor = (id) => {
  const s = symbols.get(id);
  if (!s) return null;
  // The sprite serializes children with ns0:/ns1: prefixes, so declare those too.
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:ns0="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:ns1="http://www.w3.org/1999/xlink" viewBox="${s[0]}" ` +
    `fill="#002F6E" stroke="#002F6E" color="#002F6E" style="color:#002F6E">${s[1]}</svg>`;
};

const page = await launch();
await page.goto('about:blank');
await page.eval(`window.__png = (svg, size, label) => new Promise((res) => {
  const img = new Image();
  img.onload = () => {
    const pad = Math.round(size * 0.08), lab = label ? 22 : 0;
    const c = document.createElement('canvas'); c.width = size; c.height = size + lab;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    const w = img.naturalWidth || size, h = img.naturalHeight || size, k = Math.min((size - 2 * pad) / w, (size - 2 * pad) / h);
    ctx.drawImage(img, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
    if (label) { ctx.fillStyle = '#333'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(label.length > 34 ? label.slice(0, 33) + '…' : label, size / 2, size + 15); }
    res(c.toDataURL('image/png').split(',')[1]);
  };
  img.onerror = () => res(null);
  img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
});
window.__sheet = (tiles, cols, size) => new Promise(async (res) => {
  const rows = Math.ceil(tiles.length / cols), th = size + 22;
  const c = document.createElement('canvas'); c.width = cols * size; c.height = rows * th;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < tiles.length; i++) {
    const img = new Image(); await new Promise(r => { img.onload = r; img.onerror = r; img.src = 'data:image/png;base64,' + tiles[i]; });
    ctx.drawImage(img, (i % cols) * size, Math.floor(i / cols) * th);
    ctx.strokeStyle = '#ddd'; ctx.strokeRect((i % cols) * size + .5, Math.floor(i / cols) * th + .5, size - 1, th - 1);
  }
  res(c.toDataURL('image/png').split(',')[1]);
}); 'ok'`);

let missing = 0;
if (SHEET) {
  for (let s = 0; s * SHEET < ids.length; s++) {
    const chunk = ids.slice(s * SHEET, (s + 1) * SHEET);
    const tiles = [];
    for (const [k, id] of chunk.entries()) {
      const svg = svgFor(id);
      if (!svg) { missing++; continue; }
      tiles.push(await page.eval(`__png(${JSON.stringify(svg)}, ${SIZE}, ${JSON.stringify(`${s * SHEET + k + 1}. ${id}`)})`));
    }
    const data = await page.eval(`__sheet(${JSON.stringify(tiles.filter(Boolean))}, 6, ${SIZE})`);
    writeFileSync(join(outDir, `sheet-${String(s + 1).padStart(2, '0')}.png`), Buffer.from(data, 'base64'));
  }
} else {
  for (const id of ids) {
    const svg = svgFor(id);
    const data = svg && await page.eval(`__png(${JSON.stringify(svg)}, ${SIZE}, '')`);
    if (!data) { missing++; continue; }
    writeFileSync(join(outDir, `${id}.png`), Buffer.from(data, 'base64'));
  }
}
await page.close();
console.log(`rendered ${ids.length - missing}/${ids.length}${missing ? ` (${missing} not in sprite)` : ''}`);
