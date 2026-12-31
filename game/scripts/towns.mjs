/**
 * How towns grow: when each kind of building comes, and how many there are at some ages (see Town development in balanceGuide.md), over many games with bots.
 * Usage: npm run tune:towns [-- zone] [seeds, comma separated]   (JOBS=8: games at a time; MEASURE=1800: seconds a game; ROWS=file.json: writes every town by the minute, for scripts/town-graph.mjs)
 */
import { spawn } from 'node:child_process';

const zone = process.argv[2] ?? 'start';
const queue = (process.argv[3] ?? '1,2,3,4,5,6,7,8').split(',').map(Number);
const games = [];

function play(seed) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, TOWNS: zone, SEED: String(seed) };
    const p = spawn('npx', ['vitest', 'run', 'test/townGrowth.test.ts', '--reporter', 'verbose'], { env });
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
}

await Promise.all(
  Array.from({ length: Number(process.env.JOBS ?? 8) }, async () => {
    while (queue.length) games.push(await play(queue.shift()));
  }),
);
const towns = games.flatMap((g) => g.towns);
const quantile = (xs, q) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))];
const f = (x) => (x === undefined ? '-' : x.toFixed(1));
console.log(`${zone}, ${games.length} games of ${games[0].minutes} min with ${games[0].players} players: ${towns.length} towns, ${towns.filter((t) => t.died !== undefined).length} of them lost`);
for (const i of [0, 1, 2, 3, 4]) {
  const at = games.map((g) => g.towns[i]?.born).filter((x) => x !== undefined);
  if (at.length) console.log(`  town square ${i + 1}: after ${f(quantile(at, 0.5))} min of the game (${f(quantile(at, 0.25))} to ${f(quantile(at, 0.75))}), in ${at.length} of ${games.length} games`);
}
// Per thing: the share of the towns that had it by an age, out of those that got that old or were lost before it.
const BY = [2, 5, 10, 15, 20, 25];
const seen = (a) => towns.filter((t) => t.end >= a || t.died !== undefined);
console.log(`  had by this age (min), of all towns that could be that old: ${BY.map((a) => `${a} (${seen(a).length})`).join(', ')}`);
for (const k of [...new Set(towns.flatMap((t) => Object.keys(t.first)))].sort()) {
  const share = BY.map((a) => `${Math.round((100 * seen(a).filter((t) => t.first[k] <= a).length) / Math.max(1, seen(a).length))}%`);
  console.log(`    ${k.padEnd(11)} ${share.map((x) => x.padStart(4)).join(' ')}`);
}
console.log('  how many, on average, in the towns that are this old (min):');
const ages = [0, ...BY];
console.log(`    ${''.padEnd(11)} ${ages.map((a) => String(a).padStart(5)).join(' ')}`);
console.log(`    ${'towns'.padEnd(11)} ${ages.map((a) => String(towns.filter((t) => t.at[a]).length).padStart(5)).join(' ')}`);
for (const k of [...new Set(towns.flatMap((t) => Object.values(t.at).flatMap((n) => Object.keys(n))))].sort()) {
  const row = ages.map((a) => {
    const old = towns.filter((t) => t.at[a]);
    return f(old.length ? old.reduce((s, t) => s + (t.at[a][k] ?? 0), 0) / old.length : undefined);
  });
  console.log(`    ${k.padEnd(11)} ${row.map((x) => x.padStart(5)).join(' ')}`);
}
// A town is as big as its trade.
for (const p of [0, 1, 2, 3]) {
  const old = towns.map((t) => t.at[20]).filter((n) => n && Math.min(3, n.partners) === p);
  const mean = (k) => f(old.reduce((s, n) => s + (n[k] ?? 0), 0) / old.length);
  if (old.length) console.log(`  at 20 min, trading with ${p === 3 ? '3 or more' : p}: ${old.length} towns with ${mean('shops')} shops of ${mean('kinds')} kinds and ${mean('hovel')} hovels`);
}
// (For scripts/town-graph.mjs: every town, minute by minute.)
if (process.env.ROWS) (await import('node:fs')).writeFileSync(process.env.ROWS, JSON.stringify(towns.flatMap((t, i) => t.rows.map((r) => ({ town: i, ...r })))));
