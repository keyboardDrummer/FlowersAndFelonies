/**
 * Draws the graphs of Town development in balanceGuide.md: what a town of some size should have by the formulas there, and what the towns of bots have.
 * Usage: ROWS=start.json npm run tune:towns -- start; the same for average and warzone; then
 *   node scripts/town-graph.mjs start.json average.json warzone.json   (it writes ../docs/town-expected.svg and ../docs/town-measured.svg)
 */
import { readFileSync, writeFileSync } from 'node:fs';

const ZONES = [
  { name: 'Meadows', color: '#257de0' },
  { name: 'Midland', color: '#f47230' },
  { name: 'Frozen Hell', color: '#00b894' },
];
const INK = '#191919';
const SOFT = '#666666';
const GRID = '#e6e6e6';
/** The formulas of the guide, by the economy of the town (coins a minute), or by how many towns it trades with. */
const shopsFor = (e) => Math.min(4, Math.max(2, e / 130));
const hovelsFor = (towns) => Math.min(20, 4 * Math.max(1, towns));
/** Extras: a town can pay for one when its economy is about the price. */
const EXTRAS = [
  ['Crystal ball', 200],
  ['Watchtower or revival totem', 300],
  ['Stable (one a zone) or monument', 500],
  ['Teleporter', 1500],
  ['Ring of walls, two gates', 1600],
];

const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" fill="${o.fill ?? SOFT}" font-size="${o.size ?? 12}" text-anchor="${o.anchor ?? 'start'}"${o.bold ? ' font-weight="600"' : ''}>${s}</text>`;
const line = (x1, y1, x2, y2, color = GRID, more = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" ${more}/>`;
const svg = (w, h, label, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="system-ui, sans-serif" role="img" aria-label="${label}">\n<rect width="${w}" height="${h}" fill="#ffffff"/>\n${body.join('\n')}\n</svg>\n`;

function expected() {
  const [left, right, top, step, max] = [250, 780, 78, 34, 1800];
  const x = (e) => left + ((right - left) * e) / max;
  const rows = [['2 shops, town square, roads', 0], ['3 shops', 390], ['4 shops, one of each kind', 520], ['4 hovels, just paying their upkeep', 100], ['4 hovels, paid back in 10 min', 400], ...EXTRAS].sort((a, b) => a[1] - b[1]);
  const bottom = top + rows.length * step;
  const out = [text(16, 26, 'What a town should have, by its economy', { fill: INK, size: 16, bold: true }), text(16, 46, 'From this economy on (coins a minute spent in its shops and paid for its crates). Proposed.')];
  for (let e = 0; e <= max; e += 300) out.push(line(x(e), top - 8, x(e), bottom), text(x(e), bottom + 18, e.toLocaleString('en'), { anchor: 'middle' }));
  rows.forEach(([name, from], i) => {
    const y = top + i * step + step / 2;
    out.push(text(left - 12, y + 4, name, { fill: INK, anchor: 'end' }));
    out.push(line(x(from), y, x(max), y, ZONES[0].color, 'stroke-width="2" stroke-opacity="0.35"'), `<circle cx="${x(from)}" cy="${y}" r="5" fill="${ZONES[0].color}"/>`);
    out.push(`<rect x="${x(from) + 8}" y="${y - 9}" width="${String(from).length * 8 + 6}" height="18" fill="#ffffff"/>`, text(x(from) + 11, y + 4, String(from)));
  });
  out.push(text((left + right) / 2, bottom + 40, 'Economy of the town (coins a minute)', { anchor: 'middle' }));
  return svg(800, bottom + 54, 'What a town should have, by its economy', out);
}

function measured(files) {
  const data = files.map((f) => JSON.parse(readFileSync(f, 'utf8')));
  const economy = (r) => r.buys + r.trade;
  const EDGES = [0, 200, 400, 600, 800, 1100, 1500];
  const byEconomy = EDGES.slice(1).map((to, i) => ({ at: (r) => economy(r) >= EDGES[i] && economy(r) < to }));
  // (From 10 minutes on: before that a town has not had the time for its hovels.)
  const byTowns = [0, 1, 2, 3, 4, 5].map((n) => ({ at: (r) => r.age >= 10 && (r.partners ?? 0) === n }));
  const PANELS = [
    { title: 'Shops', key: 'shops', max: 5, ticks: [0, 1, 2, 3, 4, 5], bins: byEconomy, by: economy, xs: [0, 500, 1000, 1500], label: 'Economy (coins a minute)', line: shopsFor },
    { title: 'Towns with a crystal ball', key: 'crystal', max: 1, ticks: [0, 0.5, 1], tick: (v) => `${v * 100}%`, bins: byEconomy, by: economy, xs: [0, 500, 1000, 1500], label: 'Economy (coins a minute)', line: (e) => (e < 200 ? 0 : 1) },
    { title: 'Hovels, by economy', key: 'hovel', max: 20, ticks: [0, 5, 10, 15, 20], bins: byEconomy, by: economy, xs: [0, 500, 1000, 1500], label: 'Economy (coins a minute)' },
    { title: 'Hovels, by towns it trades with', key: 'hovel', max: 20, ticks: [0, 5, 10, 15, 20], bins: byTowns, by: (r) => r.partners ?? 0, xs: [0, 1, 2, 3, 4, 5], label: 'Towns it trades with (from 10 minutes old)', line: hovelsFor },
  ];
  const out = [text(16, 26, 'What the towns of bots have', { fill: INK, size: 16, bold: true })];
  let lx = 16;
  for (const z of ZONES) {
    out.push(line(lx, 46, lx + 18, 46, z.color, 'stroke-width="2"'), `<circle cx="${lx + 9}" cy="46" r="4" fill="${z.color}"/>`, text(lx + 24, 50, z.name, { fill: INK }));
    lx += 46 + z.name.length * 7;
  }
  out.push(line(lx, 46, lx + 22, 46, SOFT, 'stroke-width="2" stroke-dasharray="5 4"'), text(lx + 28, 50, 'By the formula', { fill: INK }));
  PANELS.forEach((p, i) => {
    const [x0, y0, w, h] = [50 + (i % 2) * 385, 100 + Math.floor(i / 2) * 285, 320, 185];
    const most = p.xs[p.xs.length - 1];
    const x = (v) => x0 + (w * v) / most;
    const y = (v) => y0 + h - (h * v) / p.max;
    out.push(text(x0, y0 - 14, p.title, { fill: INK, size: 13, bold: true }));
    for (const t of p.ticks) out.push(line(x0, y(t), x0 + w, y(t)), text(x0 - 8, y(t) + 4, p.tick ? p.tick(t) : t, { anchor: 'end', size: 11 }));
    for (const t of p.xs) out.push(text(x(t), y0 + h + 17, t.toLocaleString('en'), { anchor: 'middle', size: 11 }));
    out.push(text(x0 + w / 2, y0 + h + 37, p.label, { anchor: 'middle', size: 11 }));
    if (p.line) {
      const pts = Array.from({ length: 301 }, (_, k) => (k * most) / 300).map((v) => `${x(v).toFixed(1)},${y(p.line(v)).toFixed(1)}`);
      out.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${SOFT}" stroke-width="2" stroke-dasharray="5 4"/>`);
    }
    data.forEach((rows, z) => {
      const dots = p.bins.flatMap(({ at }) => {
        const those = rows.filter(at);
        // (A few towns say little.)
        if (new Set(those.map((r) => r.town)).size < 3) return [];
        const mean = (f) => those.reduce((s, r) => s + f(r), 0) / those.length;
        return [[x(mean(p.by)), y(mean((r) => r[p.key] ?? 0))]];
      });
      const { color, name } = ZONES[z];
      console.log(`${name}, ${p.title}: ${dots.map(([a, b]) => `${(((a - x0) / w) * most).toFixed(0)}: ${(((y0 + h - b) / h) * p.max).toFixed(2)}`).join(', ')}`);
      out.push(`<polyline points="${dots.map((d) => d.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="2"/>`);
      for (const [a, b] of dots) out.push(`<circle cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="5" fill="${color}" stroke="#ffffff" stroke-width="2"/>`);
    });
  });
  return svg(790, 650, 'What the towns of bots have, by economy and by the towns they trade with', out);
}

const files = process.argv.slice(2);
if (files.length !== ZONES.length) throw new Error('give the rows of the Meadows, Midland and Frozen Hell');
writeFileSync(new URL('../../docs/town-expected.svg', import.meta.url), expected());
writeFileSync(new URL('../../docs/town-measured.svg', import.meta.url), measured(files));
