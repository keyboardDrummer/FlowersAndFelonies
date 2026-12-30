/**
 * How much CPU the simulation and the bots take (nothing is drawn), and where it goes. Plays the same seeded games every time.
 * Usage: npm run profile:sim [-- zones, comma separated]   (default: start,average,warzone; also: mixed, which takes about ten times
 *   as long; each with as many bots as its public game)
 *   SQUARES=16: a mixed world of that many squares instead of 4, with 40 players in each. The time per player should stay about the
 *     same: if it grows with the map, something goes through everything there is (see sim/nearby.ts)
 *   SEED=5: another game; SECONDS=180: how long (game time) each lasts; TOP=25: how many functions to list, 0 for no profile
 *   PROFILE=dir: also saves the raw profiles there, for the Performance tab of Chrome or speedscope.app
 *
 * CPU is what all threads use, the main thread is what a step takes. What is between them goes mostly to compiling: if that is much,
 * see sim/layout.ts, and run it with node --trace-deopt to see why compiled code is thrown away.
 * The hash is over everything in the game, once a minute: an optimization must leave it as it is (a last digit that differs
 * makes every seeded test play out differently). Compare CPU times only between runs on a quiet machine.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';

const here = dirname(fileURLToPath(import.meta.url));
const zones = (process.argv[2] ?? 'start,average,warzone').split(',');
const seed = Number(process.env.SEED ?? 5);
const seconds = Number(process.env.SECONDS ?? 180);
const top = Number(process.env.TOP ?? 25);
const DT = 1 / 30;

const dir = mkdtempSync(join(tmpdir(), 'profile-sim-'));
const src = (file) => JSON.stringify(resolve(here, '../src/sim', file));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  ['ai', 'roster', 'rules', 'sim', 'world', 'zones'].map((f) => `export * from ${src(f === 'rules' ? 'rules/index' : f)};`).join('\n'),
);
const out = join(dir, 'sim.mjs');
const bundle = await rolldown({ input: entry, logLevel: 'silent' });
await bundle.write({ file: out, format: 'esm' });
const { AIDirector, KEPT, LISTS, MIXED, populate, PUBLIC_PLAYERS, Sim, World, worldOptionsFor, zoneOf } = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true });

/** FNV-1a. */
function hash(h, s) {
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
const plain = (_, x) => (x instanceof Map || x instanceof Set ? [...x] : x === Infinity ? 'inf' : x);

for (const id of zones) {
  const squares = Number(process.env.SQUARES ?? 0);
  const whole = zoneOf(id);
  const zone = squares && whole.strips ? { ...whole, strips: Array.from({ length: squares }, (_, i) => whole.strips[i % whole.strips.length]) } : whole;
  const bots = PUBLIC_PLAYERS * (zone.strips?.length ?? 1) - 1;
  const sim = new Sim(new World(seed, undefined, zone), seed + 1, worldOptionsFor(bots + 1));
  const ai = new AIDirector(sim, seed + 2);
  populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots });
  const session = new Session();
  session.connect();
  await session.post('Profiler.enable');
  await session.post('Profiler.setSamplingInterval', { interval: 500 });
  if (top) await session.post('Profiler.start');
  let h = 0x811c9dc5;
  let cpu = 0;
  let inAi = 0;
  let inStep = 0;
  let slowest = 0;
  const steps = Math.round(seconds / DT);
  const every = Math.round(60 / DT);
  let from = process.cpuUsage();
  for (let i = 1; i <= steps; i++) {
    const t0 = performance.now();
    ai.update(DT);
    const t1 = performance.now();
    sim.step(DT);
    const t2 = performance.now();
    inAi += t1 - t0;
    inStep += t2 - t1;
    slowest = Math.max(slowest, t2 - t0);
    if (i % every && i !== steps) continue;
    const used = process.cpuUsage(from);
    cpu += (used.user + used.system) / 1000;
    for (const k of ['players', 'time', 'events', 'rng', ...Object.keys(LISTS), ...KEPT]) h = hash(h, k + JSON.stringify(sim[k], plain));
    from = process.cpuUsage();
  }
  console.log(`${id}, ${bots} bots, ${seconds} s: ${(cpu / steps).toFixed(2)} ms CPU a step; main thread ${((inAi + inStep) / steps).toFixed(2)} ms (bots ${(inAi / steps).toFixed(2)}, rules ${(inStep / steps).toFixed(2)}), ${((1000 * (inAi + inStep)) / steps / (bots + 1)).toFixed(1)} us a player, slowest step ${slowest.toFixed(1)} ms; hash ${h.toString(16)}`);
  if (!top) continue;
  const { profile } = await session.post('Profiler.stop');
  session.disconnect();
  if (process.env.PROFILE) {
    mkdirSync(process.env.PROFILE, { recursive: true });
    writeFileSync(join(process.env.PROFILE, `${id}.cpuprofile`), JSON.stringify(profile));
  }
  report(profile);
}

/** Per function: the share of the time in it, and in it with everything it calls. */
function report({ nodes, samples, timeDeltas }) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) for (const c of n.children ?? []) byId.get(c).parent = n;
  for (const n of nodes) n.us = 0;
  samples.forEach((s, i) => (byId.get(s).us += timeDeltas[i]));
  const own = new Map();
  const whole = new Map();
  let all = 0;
  const name = (n) => `${n.callFrame.functionName || '(anonymous)'}:${n.callFrame.lineNumber + 1}`;
  for (const n of nodes) {
    all += n.us;
    own.set(name(n), (own.get(name(n)) ?? 0) + n.us);
    // (Once, however often it calls itself.)
    const seen = new Set();
    for (let p = n; p; p = p.parent) seen.add(name(p));
    for (const f of seen) whole.set(f, (whole.get(f) ?? 0) + n.us);
  }
  const pct = (x) => `${((100 * (x ?? 0)) / all).toFixed(1)}%`.padStart(7);
  const most = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, top);
  const left = most(own);
  const right = most(whole);
  console.log(`  ${'in the function itself'.padEnd(48)}with all it calls`);
  left.forEach(([f, us], i) => console.log(`  ${`${pct(us)}  ${f}`.padEnd(48)}${right[i] ? `${pct(right[i][1])}  ${right[i][0]}` : ''}`));
}
