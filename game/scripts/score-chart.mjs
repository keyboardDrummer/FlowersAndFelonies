/**
 * Draws the charts of balanceGuide.md, "Competition and danger of each game": where every game and every zone stands, and how
 * the time in each zone divides. Run it from game/ after the scores below or docs/images/zone-time.json changed:
 *
 *   node scripts/score-chart.mjs
 *
 * zone-time.json has the share of playing time (%) of every game in each zone, without ghosts and errands. --json prints the
 * scores and the zones' averages instead of drawing.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const DIR = new URL('../../docs/images/', import.meta.url);

/** Each dot: name, competition, danger, side of its label, why, and the games in it by their name in zone-time.json. */
export const GAMES = [
  ['Fighting wolves', 0, 8, 'r', 'Only others can free you, and you can die', ['wolves', 'wall']],
  ['Keep-up, herding, bulls, cattle', 1, 0, 'u', 'Everyone who helps is paid', ['ball', 'herd', 'bull', 'drive']],
  ['Flowers, pigeons', 5, 0, 'u', 'You play for yourself, from a shared supply', ['hunt', 'shoot']],
  ['Golf', 8, 0, 'u', 'Fixed prizes, and the first takes the best', ['golf']],
  ['Mushrooms', 9, 0, 'r', 'Only one player gets each', ['mushroom']],
  ['Bringing crates', 6, 4, 'u', 'Honest work, but you can be robbed', ['carry', 'cart']],
  ['Bone curse', 8, 4, 'r', 'Costs coins, not your life', ['bones']],
  ['Pickpocketing', 10, 4, 'r', 'Pure theft', ['steal']],
  ['Telekleptomania', 10, 5, 'r', 'Pure theft, and you can lose all you stole', ['crown']],
  ['Guarding, defending a village', 6, 8, 'l', 'Protecting people by fighting others', ['guard', 'defend']],
  ['Robbing crates', 9, 8, 'r', 'You take goods by force', ['bandit']],
  ['Angel quest', 6, 9, 'l', 'Protecting people by fighting devils', ['angel']],
  ['Nobility, gangs, law', 8, 9, 'u', 'Often in groups, against others', ['survival', 'gang', 'law']],
  ['Revenge, kill contracts', 9, 9, 'r', 'One against one', ['revenge', 'mark']],
  ['Devil quest', 9, 10, 'l', 'Killing for coins, often in a pack', ['devil']],
  ['Duel', 10, 10, 'r', 'The winner takes from the loser', ['duel']],
];
const ZONES = [
  ['start', 'Meadows'], ['oasis', 'Blooming Desert'], ['jungle', 'Fire Jungle'],
  ['goldwood', 'Goldwood'], ['average', 'Midland'], ['ashlands', 'Ashlands'],
  ['snowfields', 'Snowfields'], ['frostcanyons', 'Frost Canyons'], ['warzone', 'Frozen Hell'],
];

/** The two divisions of a zone's time. A game is solo when you play for yourself, and everything above that is competitive. */
const SPLITS = [
  ['By danger', [['Safe', '#f6d3e0', '#1b2a14', (c, d) => d < 1], ['Risky', '#d9699b', '#1b2a14', (c, d) => d >= 1 && d < 8], ['Dangerous', '#8a0d43', '#fff', (c, d) => d >= 8]]],
  ['By cooperation', [['Cooperative', '#1f5fa8', '#fff', (c) => c < 4], ['Solo', '#d5d8d2', '#1b2a14', (c) => c >= 4 && c <= 5], ['Competitive', '#d97a1c', '#1b2a14', (c) => c > 5]]],
];

const time = JSON.parse(readFileSync(new URL('zone-time.json', DIR), 'utf8'));
export const zones = ZONES.map(([id, name]) => {
  const played = Object.entries(time[id]).map(([game, share]) => {
    const g = GAMES.find((g) => g[5].includes(game));
    if (!g) throw new Error(`No score for ${game}`);
    return { c: g[1], d: g[2], share };
  });
  const all = played.reduce((s, p) => s + p.share, 0);
  const sum = (f) => played.reduce((s, p) => s + f(p) * p.share, 0) / all;
  return {
    name, competition: +sum((p) => p.c).toFixed(1), danger: +sum((p) => p.d).toFixed(1),
    splits: SPLITS.map(([, parts]) => parts.map((part) => 100 * sum((p) => (part[3](p.c, p.d) ? 1 : 0)))),
  };
});

const INK = '#1b2a14', MUTED = '#5a6a50', DOT = '#b8125a', ZONE = '#1f5fa8';
const text = (x, y, s, anchor = 'start', fill = INK, weight = 600) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" fill="${fill}" font-weight="${weight}">${s}</text>`;
const svg = (w, h, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" font-family="Helvetica,Arial,sans-serif" font-size="14">\n<title>${title}</title>\n<rect width="${w}" height="${h}" fill="#fff"/>\n${body.join('\n')}\n</svg>\n`;

function scatter() {
  const W = 1000, H = 680, L = 48, R = 180, T = 66, B = 62;
  const x = (v) => L + 16 + v / 10 * (W - L - R - 16), y = (v) => H - B - 30 - v / 10 * (H - T - B - 30);
  const diamond = (X, Y) => `<path d="M${X.toFixed(1)} ${(Y - 10).toFixed(1)}l10 10l-10 10l-10 -10z" fill="${ZONE}" stroke="#fff" stroke-width="2"/>`;
  const out = [`<circle cx="${L + 8}" cy="14" r="7" fill="${DOT}"/>`, text(L + 22, 19, 'Game'), diamond(L + 92, 14), text(L + 108, 19, 'Zone: the average of its games, by time played')];
  for (let v = 0; v <= 10; v += 2) {
    out.push(`<path d="M${x(v).toFixed(1)} ${T - 10}V${H - B}M${L} ${y(v).toFixed(1)}H${(x(10) + 8).toFixed(1)}" stroke="#dde5d6" fill="none"/>`);
    out.push(text(x(v), H - B + 18, v, 'middle', MUTED, 400), text(L - 8, y(v) + 5, v, 'end', MUTED, 400));
  }
  out.push(text(L, T - 20, 'Danger: 10 is losing your life, 0 is losing nothing'), text(L, H - 12, 'Everyone gains together'), text(x(5), H - 12, 'Competition', 'middle'), text(x(10) + 8, H - 12, 'Your win is their loss', 'end'));
  for (const [name, c, d, side] of GAMES) {
    const X = x(c), Y = y(d);
    out.push(`<circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="7" fill="${DOT}" stroke="#fff" stroke-width="2"/>`);
    out.push(side === 'u' ? text(c === 1 ? X - 20 : X, Y - 14, name, c === 1 ? 'start' : 'middle') : text(X + (side === 'r' ? 13 : -13), Y + 5, name, side === 'r' ? 'start' : 'end'));
  }
  // Zones in the same spot share one diamond.
  const spots = new Map();
  for (const z of zones) {
    const near = [...spots.values()].find((s) => Math.hypot(s.c - z.competition, s.d - z.danger) < 0.3);
    if (near) near.names.push(z.name);
    else spots.set(z.name, { c: z.competition, d: z.danger, names: [z.name] });
  }
  for (const s of spots.values()) {
    const X = x(s.c), Y = y(s.d);
    out.push(diamond(X, Y), s.d < 0.5 ? text(s.names.length > 1 ? X + 10 : X, Y + 25, s.names.join(', '), s.names.length > 1 ? 'end' : 'middle', ZONE)
      : s.c > 7 ? text(X + 15, Y + 5, s.names.join(', '), 'start', ZONE) : text(X - 15, Y + 5, s.names.join(', '), 'end', ZONE));
  }
  return svg(W, H, 'Every game and zone by competition (across) and danger (up), 0 to 10', out);
}

function bars() {
  const W = 1000, NAME = 150, GAP = 30, ROW = 30, TOP = 62, w = (W - NAME - GAP - 10) / 2;
  const out = [];
  SPLITS.forEach(([title, parts], i) => {
    const left = NAME + i * (w + GAP);
    out.push(text(left, 18, title));
    parts.forEach(([name, fill], k) => out.push(`<rect x="${left + k * 125}" y="30" width="13" height="13" rx="3" fill="${fill}"/>`, text(left + k * 125 + 19, 42, name, 'start', INK, 400)));
    zones.forEach((z, r) => {
      const y = TOP + r * ROW + Math.floor(r / 3) * 14;
      if (!i) out.push(text(NAME - 12, y + 16, z.name, 'end'));
      let at = left;
      z.splits[i].forEach((share, k) => {
        const width = share / 100 * w;
        if (width >= 2) out.push(`<rect x="${at.toFixed(1)}" y="${y}" width="${(width - 2).toFixed(1)}" height="22" rx="3" fill="${parts[k][1]}"/>`);
        if (width >= 30) out.push(text(at + width / 2 - 1, y + 16, `${Math.round(share)}%`, 'middle', parts[k][2]));
        at += width;
      });
    });
  });
  return svg(W, TOP + 9 * ROW + 28 + 4, 'How the time in each zone divides, by danger and by cooperation', out);
}

if (process.argv.includes('--json')) console.log(JSON.stringify({ GAMES, zones, SPLITS: SPLITS.map(([t, p]) => [t, p.map((q) => q.slice(0, 3))]) }));
else {
  writeFileSync(new URL('game-scores.svg', DIR), scatter());
  writeFileSync(new URL('zone-time.svg', DIR), bars());
}
