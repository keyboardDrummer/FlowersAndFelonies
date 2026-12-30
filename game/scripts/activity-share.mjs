/**
 * What players do with their time in a zone, by danger, and what it earns them (see balanceGuide.md), over many games with 40 bots.
 * Usage: node scripts/activity-share.mjs [zone] [seeds, comma separated]   (JOBS=8: games at a time; MEASURE=600: seconds a game; HOVELS=off: bots build none;
 * GAMES, ZONE and AS_RISKY: see test/activityShare.test.ts)
 */
import { spawn } from 'node:child_process';

const zone = process.argv[2] ?? 'warzone';
const queue = (process.argv[3] ?? '1,2,3,4,5,6,7,8').split(',').map(Number);
const results = [];

function play(seed) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, SHARE_ZONE: zone, SEED: String(seed) };
    const p = spawn('npx', ['vitest', 'run', 'test/activityShare.test.ts', '--reporter', 'verbose'], { env });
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
    while (queue.length) results.push(await play(queue.shift()));
  }),
);
const sum = (k) => results.reduce((a, r) => a + (r[k] ?? 0), 0);
const keys = (prefix) => [...new Set(results.flatMap((r) => Object.keys(r)))].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
const CLASSES = ['dangerous', 'risky', 'safe'];
const playing = CLASSES.reduce((a, c) => a + sum(`t.${c}`), 0);
const all = playing + sum('t.errand') + sum('t.ghost');
const pct = (x) => `${(100 * x).toFixed(0)}%`;
console.log(`${zone}, ${results.length} games of ${results[0].minutes} min:`);
console.log(`  playing time, dangerous : risky : safe = ${CLASSES.map((c) => pct(sum(`t.${c}`) / playing)).join(' : ')} (errands ${pct(sum('t.errand') / all)} and ghosts ${pct(sum('t.ghost') / all)} of all time)`);
for (const c of CLASSES) {
  const t = sum(`t.${c}`);
  if (!t) continue;
  console.log(`  ${c}: earns ${(sum(`in.${c}`) / t).toFixed(0)}, loses ${(sum(`out.${c}`) / t).toFixed(0)} coins a minute; dies ${(sum(`died.${c}`) / t).toFixed(2)} times a minute`);
}
// Everything a devil or survival totem draws: the quest, the way there, and who comes to fight it.
const devils = sum('time.devil') + sum('time.to devil') + sum('time.defend');
const survivals = sum('time.survival') + sum('time.to survival') + sum('time.gang');
if (devils + survivals) console.log(`  devils : survivals = ${pct(devils / (devils + survivals))} : ${pct(survivals / (devils + survivals))} (${pct(devils / playing)} and ${pct(survivals / playing)} of playing time)`);
const per = results.reduce((a, r) => a + r.minutes, 0);
const list = (prefix, f) => keys(prefix).sort((a, b) => sum(prefix + b) - sum(prefix + a)).map(f).join(', ');
console.log(`  time: ${list('time.', (k) => `${k} ${(100 * sum(`time.${k}`) / all).toFixed(1)}%`)}`);
console.log(`  coins a minute of it: ${list('earn.', (k) => `${k} ${(sum(`earn.${k}`) / sum(`time.${k}`)).toFixed(0)}`)}`);
console.log(`  coins a minute of it lost to others: ${list('lose.', (k) => `${k} ${(sum(`lose.${k}`) / sum(`time.${k}`)).toFixed(0)}`) || 'none'}`);
console.log(`  new coins, all players a minute: ${list('new.', (k) => `${k} ${(sum(`new.${k}`) / per).toFixed(0)}`)}`);
console.log(`  coins moved between players a minute: ${list('moved.', (k) => `${k} ${(sum(`moved.${k}`) / per).toFixed(0)}`) || 'none'}`);
console.log(`  a minute: ${list('n.', (k) => `${k} ${(sum(`n.${k}`) / per).toFixed(2)}`)}; a devil has an avenger after it ${pct(sum('devilHunted') / Math.max(1e-9, sum('time.devil')))} of the time`);
console.log(`  coins held: ${['p10', 'p25', 'p50', 'p75', 'p90'].map((k) => `${k} ${(sum(`coins.${k}`) / results.length).toFixed(0)}`).join(', ')}`);
