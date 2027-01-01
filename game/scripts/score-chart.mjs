/**
 * Draws the charts of balanceGuide.md, "Competition and danger": where every game is, where every zone should be, and how the time
 * in each zone should divide (two charts, and the table in the guide). These are intentions, not measurements. Run it from game/ after changing the numbers below:
 *
 *   node scripts/score-chart.mjs            (--json prints the numbers instead)
 *   node scripts/score-chart.mjs --aims > aims.json       the shares, for AIM of train-bots.mjs
 *   node scripts/score-chart.mjs --compare shares.json    what bots do next to what we want, from SHARES of train-bots.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const DIR = new URL('../../docs/images/', import.meta.url);

/** Each dot: name, competition, danger, side of its label, and why. */
const GAMES = [
  ['Fighting wolves', 0, 8, 'r', 'Only others can free you, and you can die'],
  ['Keep-up, herding, bulls, cattle', 1, 0, 'u', 'Everyone who helps is paid'],
  ['Flowers', 2, 0, 'u', 'You pick for yourself, but there are often enough for everyone'],
  ['Pigeons', 3, 0, 'r', 'You shoot for yourself, at the same pigeons as the others'],
  ['Golf', 8, 0, 'u', 'Fixed prizes, and the first takes the best'],
  ['Mushrooms', 9, 0, 'r', 'Only one player gets each'],
  ['Trade', 6, 4, 'r', 'Bringing crates is honest work, but you can be robbed'],
  ['Bone curse', 8, 4, 'r', 'Costs coins, not your life'],
  ['Pickpocketing', 10, 4, 'r', 'Pure theft'],
  ['Telekleptomania', 10, 5, 'r', 'Pure theft, and you can lose all you stole'],
  ['Guarding, defending a village', 6, 8, 'l', 'Protecting people by fighting others'],
  ['Robbing crates', 9, 8, 'r', 'You take goods by force'],
  ['Angel quest', 6, 9, 'l', 'Protecting people by fighting devils'],
  ['Nobles, their hunters, law', 8, 9, 'u', 'Often in groups, against others'],
  ['Revenge, kill contracts', 9, 9, 'r', 'One against one'],
  ['Devil quest', 9, 10, 'l', 'Killing for coins, often in a pack'],
  ['Duel', 10, 10, 'r', 'The winner takes from the loser'],
];
/** Where a zone should be: name, competition and danger (from, to). */
const ZONES = [
  ['Meadows', [1, 2], [0, 0]], ['Blooming Desert', [1, 2], [3.7, 4.7]], ['Fire Jungle', [1, 2], [5, 6]],
  ['Goldwood', [4.5, 5.5], [0, 0]], ['Midland', [4.5, 5.5], [3.7, 4.7]], ['Ashlands', [4.5, 5.5], [5, 6]],
  ['Snowfields', [7, 8], [0, 0]], ['Frost Canyons', [7, 8], [3.7, 4.7]], ['Frozen Hell', [7, 8], [5, 6]],
];
/** The % of playing time each game should take in each zone (in the order above): name, its dot in GAMES, its parts in SPLITS, and the shares. */
const TIME = [
  ['Flowers', 'Flowers', 'Safe', 'Solo', [35, 30, 30, 20, 3, 3, 5, 6, 6]],
  ['Pigeons', 'Pigeons', 'Safe', 'Solo', [15, 10, 10, 15, 2, 2, 17, 9, 9]],
  ['Keep-up', 'Keep-up', 'Safe', 'Cooperative', [17, 8, 4, 12, 12, 9, 0, 0, 0]],
  ['Herding', 'Keep-up', 'Safe', 'Cooperative', [18, 7, 3, 10, 12, 8, 0, 0, 0]],
  ['Bull chase', 'Keep-up', 'Safe', 'Cooperative', [10, 0, 0, 0, 0, 0, 0, 0, 0]],
  ['Driving cattle', 'Keep-up', 'Safe', 'Cooperative', [5, 5, 3, 0, 6, 5, 0, 0, 0]],
  ['Golf', 'Golf', 'Safe', 'Competitive', [0, 0, 0, 35, 4, 2, 63, 15, 7]],
  ['Mushrooms', 'Mushrooms', 'Safe', 'Competitive', [0, 0, 0, 8, 1, 1, 15, 5, 3]],
  ['Pickpocketing', 'Pickpocketing', 'Risky', 'Competitive', [0, 0, 0, 0, 10, 9, 0, 13, 14]],
  ['Telekleptomania', 'Telekleptomania', 'Risky', 'Competitive', [0, 0, 0, 0, 5, 5, 0, 7, 5]],
  ['Trade', 'Trade', 'Risky', 'Competitive', [0, 0, 0, 0, 5, 6, 0, 5, 5]],
  ['Bone curse', 'Bone curse', 'Risky', 'Competitive', [0, 0, 0, 0, 0, 0, 0, 0, 1]],
  ['Fighting wolves', 'Fighting wolves', 'Dangerous', 'Cooperative', [0, 40, 50, 0, 10, 18, 0, 0, 0]],
  ['Devil quests', 'Devil quest', 'Dangerous', 'Competitive', [0, 0, 0, 0, 8, 9, 0, 14, 20]],
  ['Angel quests', 'Angel quest', 'Dangerous', 'Competitive', [0, 0, 0, 0, 7, 9, 0, 7, 0]],
  ['Nobles and their hunters', 'Nobles', 'Dangerous', 'Competitive', [0, 0, 0, 0, 6, 4, 0, 8, 13]],
  ['Guarding, defending a village', 'Guarding', 'Dangerous', 'Competitive', [0, 0, 0, 0, 2, 3, 0, 1, 6]],
  ['Revenge, kill contracts', 'Revenge', 'Dangerous', 'Competitive', [0, 0, 0, 0, 3, 2, 0, 4, 5]],
  ['Duels', 'Duel', 'Dangerous', 'Competitive', [0, 0, 0, 0, 2, 2, 0, 3, 3]],
  ['Robbing crates', 'Robbing', 'Dangerous', 'Competitive', [0, 0, 0, 0, 1, 2, 0, 2, 2]],
  ['Law', 'Nobles', 'Dangerous', 'Competitive', [0, 0, 0, 0, 1, 1, 0, 1, 1]],
];
/** The two ways to divide the time: each part with its color, and that of the text on it. */
const SPLITS = [
  ['By danger', [['Safe', '#f6d3e0', '#1b2a14'], ['Risky', '#d9699b', '#1b2a14'], ['Dangerous', '#8a0d43', '#fff']]],
  ['By cooperation', [['Cooperative', '#1f5fa8', '#fff'], ['Solo', '#d5d8d2', '#1b2a14'], ['Competitive', '#d97a1c', '#1b2a14']]],
];
const zones = ZONES.map(([name, competition, danger], z) => {
  const sum = (f) => TIME.reduce((a, t) => a + f(t) * t[4][z], 0);
  const score = (i) => sum((t) => GAMES.find((g) => g[0].startsWith(t[1]))[i]) / 100;
  if (sum(() => 1) !== 100) throw new Error(`The games in ${name} take ${sum(() => 1)}% of the time`);
  const splits = SPLITS.map(([, parts], i) => parts.map(([part]) => sum((t) => (t[2 + i] === part ? 1 : 0))));
  return { name, competition, danger, splits, scores: [score(1), score(2)].map((x) => Number(x.toFixed(1))) };
});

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
    if (c === 1) out.push(`<path d="M${X.toFixed(1)} ${(Y - 9).toFixed(1)}v-28" stroke="${DOT}"/>`); // Its name is above that of the flowers.
    out.push(side === 'u' ? text(c === 1 ? X - 7 : X, Y - (d ? 14 : c === 1 ? 42 : 19), name, c === 1 ? 'start' : 'middle') : text(X + (side === 'r' ? 13 : -13), Y + 5, name, side === 'r' ? 'start' : 'end'));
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

/** What the bots call the games in TIME, and the zones. */
const MODES = {
  Flowers: ['hunt'], Pigeons: ['shoot'], 'Keep-up': ['ball'], Herding: ['herd'], 'Bull chase': ['bull'], 'Driving cattle': ['drive'], Golf: ['golf'], Mushrooms: ['mushroom'],
  Pickpocketing: ['steal', 'thief'], Telekleptomania: ['crown'], Trade: ['carry', 'cart'], 'Bone curse': ['bones'], 'Fighting wolves': ['wolves', 'wall'], 'Devil quests': ['devil'], 'Angel quests': ['angel'],
  'Nobles and their hunters': ['survival', 'gang'], 'Guarding, defending a village': ['guard', 'defend'], 'Revenge, kill contracts': ['revenge', 'mark'], Duels: ['duel'], 'Robbing crates': ['bandit'], Law: ['law'],
};
const IDS = ['start', 'oasis', 'jungle', 'goldwood', 'average', 'ashlands', 'snowfields', 'frostcanyons', 'warzone'];
function compare(file) {
  const shares = JSON.parse(readFileSync(file, 'utf8'));
  const known = Object.values(MODES).flat();
  for (const [id, time] of Object.entries(shares)) {
    const z = IDS.indexOf(id);
    const rows = TIME.map((t) => [t[0], MODES[t[0]].reduce((a, m) => a + (time[m] ?? 0), 0), t[4][z]]).filter(([, is, aim]) => is >= 0.5 || aim);
    const other = Object.keys(time).filter((m) => !known.includes(m));
    console.log(`${ZONES[z][0]} (is > should be): ${rows.map(([name, is, aim]) => `${name} ${is.toFixed(0)} > ${aim}`).join(', ')}${other.length ? `; not in the chart: ${other.join(', ')}` : ''}`);
  }
}

/** For AIM of train-bots.mjs: per zone, per game that bots like more or less: what they call it, and its share. */
const aims = () => Object.fromEntries(IDS.map((id, z) => [id, Object.fromEntries(
  [['hunt', 'Flowers'], ['shoot', 'Pigeons'], ['ball', 'Keep-up'], ['golf', 'Golf'], ['crown', 'Telekleptomania'], ['devil', 'Devil quests'], ['angel', 'Angel quests'], ['survival', 'Nobles and their hunters'], ['law', 'Law'], ['thief', 'Pickpocketing']]
    .map(([like, name]) => [like, { modes: MODES[name], aim: TIME.find((t) => t[0] === name)[4][z] }]).filter(([, a]) => a.aim),
)]));

const file = process.argv[process.argv.indexOf('--compare') + 1];
if (process.argv.includes('--compare')) compare(file);
else if (process.argv.includes('--aims')) console.log(JSON.stringify(aims()));
else if (process.argv.includes('--json')) console.log(JSON.stringify({ GAMES, zones, SPLITS, TIME }));
else {
  writeFileSync(new URL('game-scores.svg', DIR), scatter());
  writeFileSync(new URL('zone-time.svg', DIR), bars());
  const guide = new URL('../../balanceGuide.md', import.meta.url);
  const row = (cells) => `| ${cells.join(' | ')} |\n`;
  const table = row(['%', ...zones.map((z) => z.name)]) + row(Array(10).fill('---')) + TIME.map((t) => row([t[0], ...t[4].map((n) => n || '')])).join('');
  const marks = /(<!-- zone-time -->\n)[^]*?(<!-- \/zone-time -->)/;
  const was = readFileSync(guide, 'utf8');
  if (!marks.test(was)) throw new Error('balanceGuide.md has no place for the table');
  writeFileSync(guide, was.replace(marks, (_, from, to) => from + table + to));
}
