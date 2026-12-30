/**
 * How outbreaks of the bone curse go in Frozen Hell with 40 bots, over many games (see balanceGuide.md).
 * Usage: node scripts/bone-curse.mjs [seeds, comma separated]   (JOBS=6: games at a time; OUTBREAKS=2: how many a game;
 * THAW=40,60: how long without a catch until it thaws; LONGEST=60,90: how long after the first catch at the latest)
 */
import { spawn } from 'node:child_process';

const queue = (process.argv[2] ?? '1,2,3,4,5,6').split(',').map(Number);
const games = [];
const play = (seed) =>
  new Promise((resolve, reject) => {
    const p = spawn('npx', ['vitest', 'run', 'test/boneOutbreaks.test.ts', '--reporter', 'verbose'], { env: { ...process.env, BONES: '1', SEED: String(seed) } });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('error', reject);
    p.on('close', () => {
      const m = /RESULT (\{.*\})/.exec(out);
      if (m) resolve(JSON.parse(m[1]));
      else reject(new Error(`no result for seed ${seed}:\n${out}`));
    });
  });
await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 6) }, async () => {
  while (queue.length) games.push(await play(queue.shift()));
}));
const all = games.flatMap((g) => g.out);
const quiet = games.reduce((a, g) => a + g.quiet, 0);
const avg = (xs) => xs.reduce((a, x) => a + x, 0) / Math.max(1, xs.length);
const f = (x) => x.toFixed(0);
const range = (xs) => `${f(avg(xs))} (${f(Math.min(...xs))} to ${f(Math.max(...xs))})`;
console.log(`${all.length} outbreaks in ${games.length} games; ${quiet} more in which nobody was caught`);
console.log(`  caught: ${range(all.map((o) => o.caught))}, first after ${range(all.map((o) => o.first))} s, over ${range(all.map((o) => o.lasted))} s later, with ${f(avg(all.map((o) => o.living)))} players alive`);
const longest = Math.max(...all.map((o) => o.curve.length));
console.log(`  caught so far, every 30 s: ${Array.from({ length: longest }, (_, i) => f(avg(all.map((o) => o.curve[Math.min(i, o.curve.length - 1)])))).join(', ')}`);
const nets = all.flatMap((o) => o.nets);
const pct = (n, d) => `${f((100 * n) / Math.max(1, d))}%`;
console.log(`  profit ${pct(nets.filter((n) => n > 0).length, nets.length)}, even ${pct(nets.filter((n) => n === 0).length, nets.length)}, lose ${pct(nets.filter((n) => n < 0).length, nets.length)}; average ${f(avg(nets))} coins; price paid ${f(avg(all.flatMap((o) => o.paid)))}`);
const at = (lo, hi) => all.flatMap((o) => o.nets.slice(lo - 1, hi));
for (const [lo, hi] of [[1, 3], [4, 7], [8, 12], [13, 99]]) {
  const xs = at(lo, hi);
  if (xs.length) console.log(`  caught ${lo} to ${hi === 99 ? 'last' : hi}: profit ${pct(xs.filter((n) => n > 0).length, xs.length)}, average ${f(avg(xs))}`);
}
const mean = (k) => avg(all.map((o) => o[k]));
console.log(`  ${f(mean('smashes'))} smashes, ${f(mean('shields'))} touches stopped by a shield; ${mean('joined').toFixed(1)} let themselves be caught`);
console.log(`  with a weapon: ${f(mean('armed'))} at the start, ${f(mean('armedCaught'))} of them or later ones caught; without: ${f(mean('unarmed'))} and ${f(mean('caught') - mean('armedCaught'))}`);
console.log(`  zero takes ${f(avg(all.map((o) => o.took[0])))} coins`);
// What it takes of everyone's time, by how long it is until the next one: 40 players, and an outbreak is about from when zero rises.
const outbreaks = all.length + quiet;
const each = (k) => games.reduce((a, g) => a + g.spent[k], 0) / outbreaks / 40;
const long = avg(all.map((o) => o.first + o.lasted));
console.log(`  a player spends ${each('bones').toFixed(1)} s an outbreak as a skeleton, and ${each('meeting').toFixed(1)} s fighting one or running from it`);
const share = (gap) => (100 * (each('bones') + each('meeting'))) / (gap * 60 + long);
console.log(`  share of all time, by minutes between two: ${[8, 15, 20, 30, 40, 50, 60, 90].map((g) => `${g}: ${share(g).toFixed(1)}%`).join(', ')}`);
