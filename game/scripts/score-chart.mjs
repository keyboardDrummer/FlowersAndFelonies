/**
 * Draws the charts of balanceGuide.md, "Competition and danger": where every game is, where every zone should be, and how the time
 * in each zone should divide. These are intentions, not measurements. Run it from game/ after changing the numbers below:
 *
 *   node scripts/score-chart.mjs            (--json prints the numbers instead)
 */
import { writeFileSync } from 'node:fs';

const DIR = new URL('../../docs/images/', import.meta.url);

/** Each dot: name, competition, danger, side of its label, and why. */
const GAMES = [
  ['Fighting wolves', 0, 8, 'r', 'Only others can free you, and you can die'],
  ['Keep-up, herding, bulls, cattle', 1, 0, 'u', 'Everyone who helps is paid'],
  ['Flowers', 4, 0, 'u', 'You pick for yourself, and there are often enough for everyone'],
  ['Pigeons', 6, 0, 'u', 'You shoot for yourself, but at the same pigeons as the others'],
  ['Golf', 8, 0, 'u', 'Fixed prizes, and the first takes the best'],
  ['Mushrooms', 9, 0, 'r', 'Only one player gets each'],
  ['Trade', 6, 4, 'r', 'Bringing crates is honest work, but you can be robbed'],
  ['Bone curse', 8, 4, 'r', 'Costs coins, not your life'],
  ['Pickpocketing', 10, 4, 'r', 'Pure theft'],
  ['Telekleptomania', 10, 5, 'r', 'Pure theft, and you can lose all you stole'],
  ['Guarding, defending a village', 6, 8, 'l', 'Protecting people by fighting others'],
  ['Robbing crates', 9, 8, 'r', 'You take goods by force'],
  ['Angel quest', 6, 9, 'l', 'Protecting people by fighting devils'],
  ['Nobility, gangs, law', 8, 9, 'u', 'Often in groups, against others'],
  ['Revenge, kill contracts', 9, 9, 'r', 'One against one'],
  ['Devil quest', 9, 10, 'l', 'Killing for coins, often in a pack'],
  ['Duel', 10, 10, 'r', 'The winner takes from the loser'],
];
/** How a zone should be: name, competition and danger (from, to), and the % of time by danger and by cooperation (see SPLITS). */
const ZONES = [
  ['Meadows', [2, 3], [0, 0], [100, 0, 0], [50, 50, 0]],
  ['Blooming Desert', [2, 3], [3.7, 4.7], [60, 0, 40], [60, 40, 0]],
  ['Fire Jungle', [2, 3], [5, 6], [50, 0, 50], [60, 40, 0]],
  ['Goldwood', [4.5, 5.5], [0, 0], [100, 0, 0], [25, 40, 35]],
  ['Midland', [4.5, 5.5], [3.7, 4.7], [40, 20, 40], [40, 5, 55]],
  ['Ashlands', [4.5, 5.5], [5, 6], [30, 20, 50], [40, 5, 55]],
  ['Snowfields', [7, 8], [0, 0], [100, 0, 0], [0, 30, 70]],
  ['Frost Canyons', [7, 8], [3.7, 4.7], [35, 25, 40], [0, 15, 85]],
  ['Frozen Hell', [7, 8], [5, 6], [25, 25, 50], [0, 15, 85]],
];
/** The two ways to divide the time: each part with its color, and that of the text on it. */
const SPLITS = [
  ['By danger', [['Safe', '#f6d3e0', '#1b2a14'], ['Risky', '#d9699b', '#1b2a14'], ['Dangerous', '#8a0d43', '#fff']]],
  ['By cooperation', [['Cooperative', '#1f5fa8', '#fff'], ['Solo', '#d5d8d2', '#1b2a14'], ['Competitive', '#d97a1c', '#1b2a14']]],
];
const zones = ZONES.map(([name, competition, danger, ...splits]) => ({ name, competition, danger, splits }));

const INK = '#1b2a14', MUTED = '#5a6a50', DOT = '#b8125a', ZONE = '#1f5fa8';
const text = (x, y, s, anchor = 'start', fill = INK, weight = 600) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" fill="${fill}" font-weight="${weight}">${s}</text>`;
const svg = (w, h, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" font-family="Helvetica,Arial,sans-serif" font-size="14">\n<title>${title}</title>\n<rect width="${w}" height="${h}" fill="#fff"/>\n${body.join('\n')}\n</svg>\n`;

function scatter() {
  const W = 1000, H = 680, L = 48, R = 180, T = 66, B = 62;
  const x = (v) => L + 16 + v / 10 * (W - L - R - 16), y = (v) => H - B - 30 - v / 10 * (H - T - B - 30);
  const box = (X, Y, w, h) => `<rect x="${X.toFixed(1)}" y="${Y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${ZONE}" fill-opacity=".16" stroke="${ZONE}" stroke-width="2"/>`;
  const out = [`<circle cx="${L + 8}" cy="14" r="7" fill="${DOT}"/>`, text(L + 22, 19, 'Game'), box(L + 82, 5, 24, 18), text(L + 114, 19, 'Where a zone should be')];
  for (let v = 0; v <= 10; v += 2) {
    out.push(`<path d="M${x(v).toFixed(1)} ${T - 10}V${H - B}M${L} ${y(v).toFixed(1)}H${(x(10) + 8).toFixed(1)}" stroke="#dde5d6" fill="none"/>`);
    out.push(text(x(v), H - B + 18, v, 'middle', MUTED, 400), text(L - 8, y(v) + 5, v, 'end', MUTED, 400));
  }
  out.push(text(L, T - 20, 'Danger: 10 is losing your life, 0 is losing nothing'), text(L, H - 12, 'Everyone gains together'), text(x(5), H - 12, 'Competition', 'middle'), text(x(10) + 8, H - 12, 'Your win is their loss', 'end'));
  for (const [name, c, d, side] of GAMES) {
    const X = x(c), Y = y(d);
    out.push(`<circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="7" fill="${DOT}" stroke="#fff" stroke-width="2"/>`);
    out.push(side === 'u' ? text(c === 1 ? X - 75 : X, Y - (d ? 14 : 19), name, c === 1 ? 'start' : 'middle') : text(X + (side === 'r' ? 13 : -13), Y + 5, name, side === 'r' ? 'start' : 'end'));
  }
  const behind = [];
  for (const z of zones) {
    const [from, to] = z.competition.map(x);
    const safe = z.danger[1] === 0;
    const top = safe ? y(0) - 11 : y(z.danger[1]), bottom = safe ? y(0) + 11 : y(z.danger[0]);
    behind.push(box(from, top, to - from, bottom - top));
    out.push(text((from + to) / 2, z.danger[0] >= 5 ? top - 8 : bottom + 17, z.name, 'middle', ZONE));
  }
  out.unshift(...behind);
  return svg(W, H, 'Every game, and where every zone should be, by competition (across) and danger (up), 0 to 10', out);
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
        if (share) out.push(text(at + width / 2 - 1, y + 16, `${share}%`, 'middle', parts[k][2]).replace('<text', width < 30 ? '<text font-size="10"' : '<text'));
        at += width;
      });
    });
  });
  return svg(W, TOP + 9 * ROW + 28 + 4, 'How the time in each zone should divide, by danger and by cooperation', out);
}

if (process.argv.includes('--json')) console.log(JSON.stringify({ GAMES, zones, SPLITS }));
else {
  writeFileSync(new URL('game-scores.svg', DIR), scatter());
  writeFileSync(new URL('zone-time.svg', DIR), bars());
}
