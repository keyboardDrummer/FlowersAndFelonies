import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { dist, Rng, v } from '../src/sim/math';
import { populate } from '../src/sim/roster';
import {
  REVIVE_DISTANCE,
  reviveCharges,
  reviveTotemCount,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';

const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

interface Outcome {
  revives: number;
  /** Revival totems walked to per revival. */
  trips: number;
  ghosts: number;
  charges: number;
  /** From random spots, the average distance to the nearest revival totem that is there. */
  nearest: number;
}

/** A headless game of bots, with the human out of the way; what came of the revivals. */
function play(seed: number, bots: number, seconds: number, k?: number): Outcome {
  const sim = new Sim(new World(seed), seed);
  if (k !== undefined) sim.reviveChargeFactor = k;
  const ai = new AIDirector(sim, seed);
  const human = populate(sim, ai, { humanName: 'Remy', humanSkills: build, bots });
  const rng = new Rng(seed + 1);
  let ghosts = 0;
  let charges = 0;
  let nearest = 0;
  let samples = 0;
  const half = sim.world.halfSize;
  for (let t = 0, i = 0; t < seconds; t += DT, i++) {
    ai.update(DT);
    human.pos = v(150, 150);
    sim.step(DT);
    if (i % 30 !== 0) continue;
    samples++;
    ghosts += sim.ghostAverage;
    const live = sim.totems.filter((x) => x.kind === 'revive' && x.readyAt <= sim.time);
    charges += live.reduce((n, x) => n + x.charges, 0) / Math.max(1, live.length);
    const at = v(rng.range(-half, half), rng.range(-half, half));
    nearest += Math.min(...live.map((x) => dist(at, x.pos)));
  }
  const { revives, trips } = ai.reviveStats;
  return { revives, trips: trips / Math.max(1, revives), ghosts: ghosts / samples, charges: charges / samples, nearest: nearest / samples };
}

describe('revival totems', () => {
  it('the map area sets how many: about one per (REVIVE_DISTANCE / 0.44)² of map', () => {
    const w = new World(7);
    const n = reviveTotemCount(w.sizeX * w.sizeZ);
    expect(n).toBe(12);
    const sim = new Sim(w, 3);
    expect(sim.totems.filter((t) => t.kind === 'revive')).toHaveLength(n);
  });

  it('a new one gets K charges per ghost per totem, at least one', () => {
    expect(reviveCharges(0, 9)).toBe(1);
    expect(reviveCharges(12, 8, 1.5)).toBe(3);
    expect(reviveCharges(30, 9, 2)).toBe(7);
  });

  it('a totem with charges left stays put, and moves when they run out', () => {
    const sim = new Sim(new World(7), 3);
    const t = sim.totems.find((x) => x.kind === 'revive')!;
    t.charges = 2;
    const pos = { ...t.pos };
    const ghost = () => {
      const p = sim.addPlayer({ name: 'G', color: 0, skills: build, pos: { ...t.pos, x: t.pos.x + 1 } });
      p.ghost = true;
      return p;
    };
    const a = ghost();
    a.input = { ...a.input, interact: true };
    sim.step(DT);
    expect(a.ghost).toBe(false);
    expect(t.charges).toBe(1);
    expect(t.pos).toEqual(pos);
    sim.ghostAverage = 18;
    const b = ghost();
    b.input = { ...b.input, interact: true };
    sim.step(DT);
    expect(b.ghost).toBe(false);
    expect(dist(t.pos, pos)).toBeGreaterThan(1);
    expect(t.readyAt).toBeGreaterThan(sim.time);
    expect(t.charges).toBe(reviveCharges(18, 12, sim.reviveChargeFactor));
  });

  it('ghost bots walk to 1 or 2 revival totems on average, in a big crowd', { timeout: 240000 }, () => {
    // Four games together: how many die in one game swings a lot from seed to seed (9 to 38 revivals over ten seeds).
    const runs = [5, 6, 7, 8].map((seed) => play(seed, 40, 400));
    const revives = runs.reduce((n, r) => n + r.revives, 0);
    const o = {
      revives,
      trips: runs.reduce((n, r) => n + r.trips * r.revives, 0) / Math.max(1, revives),
      nearest: runs.reduce((n, r) => n + r.nearest, 0) / runs.length,
    };
    expect(o.revives).toBeGreaterThan(60); // enough of them to average
    expect(o.trips).toBeGreaterThanOrEqual(1);
    expect(o.trips).toBeLessThan(2);
    // The target distance, give or take: totems are spread out but not on a grid, and some are respawning.
    expect(o.nearest).toBeGreaterThan(REVIVE_DISTANCE * 0.75);
    expect(o.nearest).toBeLessThan(REVIVE_DISTANCE * 1.4);
  });
});

/**
 * The tuning script for K (REVIVE_CHARGE_FACTOR): too slow for every test run, so only with TUNE=1
 * (npm run tune:revive). Prints, for each K and crowd size, the revival totems walked to per revival.
 */
const node = (globalThis as { process?: { env: Record<string, string | undefined>; stdout: { write(s: string): void } } }).process;
const env = node?.env ?? {};

describe.runIf(env.TUNE)('tuning revival totem charges', () => {
  it('prints trips per revival for a range of K and crowd sizes', { timeout: 3_600_000 }, () => {
    const rows: string[] = [];
    for (const bots of (env.TUNE_BOTS ?? '10,30,60').split(',').map(Number)) {
      for (const k of (env.TUNE_K ?? '1.5,3,4.5,6,9').split(',').map(Number)) {
        const runs = [3, 5, 7].map((seed) => play(seed, bots, 600, k));
        const avg = (f: (o: Outcome) => number) => runs.reduce((n, o) => n + f(o), 0) / runs.length;
        rows.push(
          `bots ${String(bots).padStart(3)}  K ${k.toFixed(1)}  trips/revive ${avg((o) => o.trips).toFixed(2)}  ` +
            `revives ${avg((o) => o.revives).toFixed(0).padStart(4)}  ghosts ${avg((o) => o.ghosts).toFixed(1).padStart(5)}  ` +
            `charges ${avg((o) => o.charges).toFixed(2)}  nearest ${avg((o) => o.nearest).toFixed(1)} m`,
        );
        node?.stdout.write(rows[rows.length - 1] + '\n');
      }
    }
    expect(rows.length).toBeGreaterThan(0);
  });
});

describe('revival totems belong to the ghost world', () => {
  it('only ghosts see them, and the living walk through them', () => {
    const sim = new Sim(new World(7), 5);
    const a = sim.addPlayer({ name: 'Ann', color: 0, skills: { sight: 4, sixthSense: 4, running: 4 }, isHuman: true });
    const t = sim.totems.find((x) => x.kind === 'revive')!;
    t.pos = { ...a.pos };
    t.readyAt = 0;
    expect(sim.canSeeTotem(a, t)).toBe(false);
    sim.step(1 / 30);
    expect(dist(a.pos, t.pos)).toBeLessThan(0.1);
    a.ghost = true;
    expect(sim.canSeeTotem(a, t)).toBe(true);
  });
});
