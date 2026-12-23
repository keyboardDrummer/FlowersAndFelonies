/**
 * Compares a zone with and without the quests bots make for each other (see balanceGuide.md), over many games.
 * Usage: node scripts/quest-effects.mjs [zone] [seeds, comma separated]   (JOBS=5: games at a time; ONLY=1 or 0: one of the two)
 */
import { spawn } from 'node:child_process';

const zone = process.argv[2] ?? 'warzone';
const seeds = (process.argv[3] ?? '1,2,3,4,5,6,7,8').split(',').map(Number);
const ways = process.env.ONLY ? [process.env.ONLY] : ['0', '1'];
const queue = ways.flatMap((quests) => seeds.map((seed) => ({ quests, seed })));
const results = [];

function play({ quests, seed }) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, QUEST_ZONE: zone, SEED: String(seed), BOT_QUESTS: quests };
    const p = spawn('npx', ['vitest', 'run', 'test/questEffects.test.ts', '--reporter', 'verbose'], { env });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('error', reject);
    p.on('close', () => {
      const m = /RESULT (\{.*\})/.exec(out);
      if (m) resolve({ quests, seed, ...JSON.parse(m[1]) });
      else reject(new Error(`no result for seed ${seed}:\n${out}`));
    });
  });
}

await Promise.all(
  Array.from({ length: Number(process.env.JOBS ?? 5) }, async () => {
    for (let job; (job = queue.shift()); ) results.push(await play(job));
  }),
);
for (const quests of ways) {
  const rs = results.filter((r) => r.quests === quests);
  const sum = (k) => rs.reduce((a, r) => a + (r[k] ?? 0), 0);
  const minutes = sum('minutes');
  const life = sum('shackMinutes') / sum('lost');
  const earns = sum('builderShare') / sum('shackMinutes');
  console.log(`${zone}, ${quests === '1' ? 'with' : 'without'} quests (${rs.length} games):`);
  console.log(`  shops: ${(sum('shackMinutes') / minutes).toFixed(1)} standing, each lasts ${life.toFixed(2)} min and earns ${earns.toFixed(0)} coins/min: profit ${((earns - sum('protectionCost') / sum('shackMinutes')) * life - rs[0].cost).toFixed(0)}, after ${((sum('protectionCost') / sum('shackMinutes')) * life).toFixed(0)} for protection`);
  console.log(`  each player: ${(sum('earned') / minutes / 40).toFixed(0)} coins/min, ${(sum('deaths') / minutes / 40).toFixed(3)} deaths/min; ${(sum('ghostTime') / minutes).toFixed(1)} ghosts at a time`);
  if (quests !== '1') continue;
  const free = (sum('shackMinutes') - sum('guardedMinutes')) / Math.max(1, sum('lost') - sum('lostGuarded'));
  console.log(`  a protected shop lasts ${(sum('guardedMinutes') / Math.max(1, sum('lostGuarded'))).toFixed(2)} min, an unprotected one ${free.toFixed(2)}; protected ${((100 * sum('guardedMinutes')) / sum('shackMinutes')).toFixed(0)}% of the time`);
  console.log(`  a protector earns ${(sum('protectionCost') / sum('guardedMinutes')).toFixed(0)} coins/min with it, stakes lost included`);
  for (const k of ['Protect', 'Kill']) console.log(`  ${k.toLowerCase()} quests a game: ${['offer', 'offerTaken', 'offerDone', 'offerLost'].map((t) => `${t} ${(sum(t + k) / rs.length).toFixed(1)}`).join(', ')}`);
}
