/**
 * Who makes the cows of a herd break out and bolt: those who drive it, or AI players who come by on their way to something else. And how
 * much of the herd comes home. Each game has as many bots as its public game; a town with a stable and a guild of half the bots is there
 * from the start, and so the herd comes soon.
 * Usage: node scripts/herd-passers.mjs [zone] [seeds, comma separated]   (JOBS=4: games at a time; BUNDLE=file: keep the built game there, or use the one that is there)
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const me = fileURLToPath(import.meta.url);
const zoneId = process.argv[2] ?? 'start';
const seeds = (process.argv[3] ?? '1,2,3,4,5,6,7,8').split(',').map(Number);
const DT = 1 / 20;

if (process.env.PLAY) {
  const { AIDirector, COW_BOLT_RANGE, COW_CROWDS, dist, drivable, DROVE_SIZE, playersIn, populate, Rng, Sim, within, World, zoneOf } = await import(pathToFileURL(process.env.PLAY).href);
  const seed = seeds[0];
  const zone = zoneOf(zoneId);
  const sim = new Sim(new World(seed, undefined, zone), seed + 1);
  const ai = new AIDirector(sim, seed + 2);
  const human = populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: playersIn(zone) });
  sim.removePlayer(human.id);
  const rng = new Rng(seed);
  const at = sim.world.findLand(rng, { x: 0, z: 0 }, 0, 60);
  const owner = sim.players[0];
  sim.placeShack('town', at, 0, owner);
  sim.placeShack('stable', sim.world.findLand(rng, at, 28, 38), 0, owner);
  sim.foundGuild(owner, 'The Drovers');
  for (const p of sim.players) if (p.id % 2 === 0) p.guild = owner.guild;
  const n = { seed };
  const add = (k, x = 1) => (n[k] = (n[k] ?? 0) + x);
  const was = new Map();
  let drove;
  for (let t = 0; t < 900 && !(drove && !sim.droves.length); t += DT) {
    ai.update(DT);
    sim.step(DT);
    drove ??= sim.droves[0];
    if (!drove) continue;
    add('seconds', DT);
    add('driverSeconds', ai.brains.filter((b) => b.driving).length * DT);
    const alive = sim.players.filter((p) => !p.ghost);
    for (const c of sim.cattle) {
      const before = was.get(c.id);
      was.set(c.id, c.state);
      const wild = c.state === 'wild' && before !== 'wild';
      const bolt = c.state === 'bolt' && before !== 'bolt';
      if (!wild && !bolt && !drivable(c)) continue;
      const near = alive.filter((p) => within(p.pos, c.pos, (bolt ? COW_BOLT_RANGE : COW_CROWDS) + 0.5)).map((p) => ai.brainFor(p.id));
      const passers = near.filter((b) => !b.driving);
      const by = !near.length ? 'nobody' : !passers.length ? 'drivers' : passers.length === near.length ? 'passers' : 'both';
      if (wild) add(`breaks out.${by}`);
      if (bolt) add(`bolts.${by}`);
      if (near.length && !wild) add(`crowded.${by}`, DT);
      for (const b of passers) add(`mode.${b.mode}`, DT);
    }
  }
  n.home = (drove?.home ?? 0) / DROVE_SIZE;
  n.coins = sim.players.reduce((a, p) => a + p.coins, 0) / sim.players.length / (sim.time / 60);
  console.log(JSON.stringify(n));
} else {
  const dir = mkdtempSync(join(tmpdir(), 'herd-passers-'));
  const out = process.env.BUNDLE ? resolve(process.env.BUNDLE) : join(dir, 'sim.mjs');
  if (!existsSync(out)) {
    const { rolldown } = await import('rolldown');
    const entry = join(dir, 'entry.ts');
    writeFileSync(entry, ['ai', 'cattle', 'math', 'roster', 'sim', 'world', 'zones'].map((f) => `export * from ${JSON.stringify(resolve(dirname(me), '../src/sim', `${f}.ts`))};`).join('\n'));
    await (await rolldown({ input: entry, logLevel: 'silent' })).write({ file: out, format: 'esm' });
  }
  const queue = [...seeds];
  const results = [];
  const play = (seed) =>
    new Promise((done, fail) => {
      const p = spawn(process.execPath, [me, zoneId, String(seed)], { env: { ...process.env, PLAY: out }, stdio: ['ignore', 'pipe', 'inherit'] });
      let text = '';
      p.stdout.on('data', (d) => (text += d));
      p.on('error', fail);
      p.on('close', (code) => (code ? fail(new Error(`game ${seed} failed`)) : done(JSON.parse(text))));
    });
  await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 4) }, async () => {
    while (queue.length) results.push(await play(queue.shift()));
  }));
  rmSync(dir, { recursive: true });
  results.sort((a, b) => a.seed - b.seed);
  const sum = (k) => results.reduce((a, r) => a + (r[k] ?? 0), 0);
  const split = (prefix) => {
    const keys = [...new Set(results.flatMap((r) => Object.keys(r)))].filter((k) => k.startsWith(`${prefix}.`)).sort((a, b) => sum(b) - sum(a));
    const all = keys.reduce((a, k) => a + sum(k), 0);
    return `${(all / results.length).toFixed(1)} a game (${keys.map((k) => `${k.slice(prefix.length + 1)} ${((100 * sum(k)) / all).toFixed(0)}%`).join(', ')})`;
  };
  console.log(`${zoneId}, ${results.length} games`);
  console.log(`  home: ${((100 * sum('home')) / results.length).toFixed(0)}% on average (${results.map((r) => `${r.seed}: ${(100 * r.home).toFixed(0)}%`).join(', ')})`);
  console.log(`  breaks out: ${split('breaks out')}`);
  console.log(`  bolts: ${split('bolts')}`);
  console.log(`  cow-seconds crowded: ${split('crowded')}`);
  console.log(`  what passers-by were doing: ${split('mode')}`);
  console.log(`  drivers at a time: ${(sum('driverSeconds') / sum('seconds')).toFixed(1)}; the herd is there ${(sum('seconds') / results.length / 60).toFixed(1)} min; everyone earns ${(sum('coins') / results.length).toFixed(0)} coins a minute`);
}
