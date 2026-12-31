/**
 * How players spread over the games of a zone, and how often each game stands unplayed (see balanceGuide.md), over many games with bots.
 * Usage: node scripts/density.mjs [zone] [seeds, comma separated]   (JOBS=8: games at a time; MEASURE=900: seconds a game; BOTS=60: instead of as many as the zone has;
 * GAMES, ZONE and AT, a square of the mixed world: see test/density.test.ts)
 */
import { spawn } from 'node:child_process';

const zone = process.argv[2] ?? 'start';
const queue = (process.argv[3] ?? '1,2,3,4,5,6,7,8').split(',').map(Number);
const results = [];

function play(seed) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, DENSITY_ZONE: zone, SEED: String(seed) };
    const p = spawn('npx', ['vitest', 'run', 'test/density.test.ts', '--reporter', 'verbose'], { env });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('error', reject);
    p.on('close', () => {
      const m = /RESULT (\{.*\})/.exec(out);
      if (m) resolve({ seed, ...JSON.parse(m[1]) });
      else reject(new Error(`no result for seed ${seed}:\n${out}`));
    });
  });
}

await Promise.all(
  Array.from({ length: Number(process.env.JOBS ?? 8) }, async () => {
    while (queue.length) results.push(await play(queue.shift()));
  }),
);
results.sort((a, b) => a.seed - b.seed);
const sum = (k) => results.reduce((a, r) => a + (r[k] ?? 0), 0);
const pct = (x) => `${(100 * x).toFixed(0)}%`;
const range = (f) => `${pct(Math.min(...results.map(f)))} to ${pct(Math.max(...results.map(f)))}`;
const looks = sum('looks');
console.log(`${zone}, ${results.length} games of ${results[0].minutes} min; ${(sum('alive') / looks).toFixed(1)} alive there at a time`);
console.log(`  blooms: ${(sum('players.bloom') / sum('places.bloom')).toFixed(1)} pickers each (${(sum('bloomAll') / sum('places.bloom')).toFixed(1)} players), ${(sum('flowers') / sum('places.bloom')).toFixed(0)} flowers`);
console.log(`    a picker in a bloom is one of ${(sum('withPicker') / sum('pickersIn')).toFixed(1)} on average; ${pct(sum('pickersCrowded') / sum('pickersIn'))} of picking time is in one with more than 4 (${range((r) => (r.pickersCrowded ?? 0) / r.pickersIn)} a game), ${pct(sum('pickersPacked') / sum('pickersIn'))} with more than 8`);
console.log(`    out for flowers: ${(sum('pickers') / looks).toFixed(1)} players, of whom ${(sum('pickersIn') / looks).toFixed(1)} in a bloom`);
console.log('  game        there  players  when played  unplayed (per game)   longest unplayed');
for (const k of ['bloom', 'shoot', 'ball', 'golf', 'crown', 'deer', 'cattle']) {
  const places = sum(`places.${k}`);
  if (!places) continue;
  const empty = sum(`empty.${k}`);
  const some = results.filter((r) => r[`places.${k}`]);
  const each = some.map((r) => (r[`empty.${k}`] ?? 0) / r[`places.${k}`]);
  const hist = Array.from({ length: 13 }, (_, i) => pct(sum(`hist.${k}.${i}`) / places)).join(' ');
  console.log(`  ${k.padEnd(10)} ${(places / looks).toFixed(2).padStart(6)} ${(sum(`players.${k}`) / places).toFixed(1).padStart(8)} ${(sum(`players.${k}`) / Math.max(1, places - empty)).toFixed(1).padStart(12)} ${pct(empty / places).padStart(9)} (${pct(Math.min(...each))} to ${pct(Math.max(...each))}) ${Math.max(...some.map((r) => r[`longest.${k}`] ?? 0)).toFixed(0).padStart(8)} s`);
  console.log(`      with 0, 1, 2 ... 12 or more: ${hist}`);
}
const m = sum('n.mushroom');
const burst = sum('n.mushroomBurst');
console.log(`  mushrooms: ${pct(burst / Math.max(1, m + burst))} burst unpicked (${m} picked, ${burst} burst); herding teams at a time: ${(sum('teams') / looks).toFixed(2)}`);
const modes = [...new Set(results.flatMap((r) => Object.keys(r)))].filter((k) => k.startsWith('mode.'));
const all = modes.reduce((a, k) => a + sum(k), 0);
console.log(`  players: ${modes.sort((a, b) => sum(b) - sum(a)).map((k) => `${k.slice(5)} ${((100 * sum(k)) / all).toFixed(1)}%`).join(', ')}`);
console.log(`  land: players in ${(sum('cells') / looks).toFixed(1)} squares of 50 m at a time; ${(sum('near25') / sum('alive')).toFixed(1)} others within 25 m of a player`);
const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1];
for (const [what, most] of [['shop', 8], ['village', 4], ['town', 6], ['plan', 1]]) {
  const when = Array.from({ length: most }, (_, i) => results.map((r) => r[`first.${what}.${i + 1}`] ?? Infinity));
  console.log(`  first time with k ${what}s, median min (and games that got there): ${when.map((xs, i) => `${i + 1}: ${median([...xs]).toFixed(1)} (${xs.filter(Number.isFinite).length})`).join(', ')}`);
}
const least = (k) => Math.min(...results.map((r) => r[k] ?? Infinity));
console.log(`  towns with a square and two shops or more: ${(sum('towns') / looks).toFixed(1)} at a time (0 to 6 or more: ${[0, 1, 2, 3, 4, 5, 6].map((k) => pct(sum(`has.${k}`) / looks)).join(' ')}); one in the middle ${pct(sum('central') / looks)}, and with 3 to 5 around it ${pct(sum('planned') / looks)} of the time (${range((r) => (r.planned ?? 0) / r.looks)} a game)`);
console.log(`  closest two ${least('closest').toFixed(0)} m apart; from town to town by road ${(sum('walk') / Math.max(1, sum('walks'))).toFixed(0)} s on foot, at least ${least('leastWalk').toFixed(0)}`);
console.log(`  per game (seed: in the middle, as planned): ${results.map((r) => `${r.seed}: ${pct((r.central ?? 0) / r.looks)} ${pct((r.planned ?? 0) / r.looks)}`).join(', ')}`);
console.log(`  within 60 m of the sea: ${['bloom', 'shoot', 'ball'].map((k) => `${k} ${pct(sum(`shore.${k}`) / sum(`sites.${k}`))}`).join(', ')}, against ${pct(sum('shore.land') / sum('sites.land'))} of the land; ${pct(sum('armed') / sum('alive'))} of the living carry a weapon or shield`);
