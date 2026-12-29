import { describe, expect, it } from 'vitest';
import { Guest, makeSnapshot } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import {
  add,
  dist,
  fromHeading,
  len,
  scale,
  v,
  Vec2,
} from '../src/sim/math';
import { botProfiles } from '../src/sim/roster';
import {
  emptyInput,
  Player,
  PlayerInput,
  RUN_CLOSE,
  RUN_CLOSE_PAY,
  RUN_COST,
  RUN_GAP,
  RUN_HEAD_START,
  RUN_LINGER,
  RUN_NEAR,
  RUN_SECONDS,
  RUN_SPEED,
  RUN_STAKE,
  Sim,
} from '../src/sim/sim';
import { staminaMax } from '../src/sim/skills';
import { World } from '../src/sim/world';
import { zoneOf, ZONES } from '../src/sim/zones';
import { diff, patch, toWire } from '../src/sync';

const DT = 1 / 30;
const world = new World(7);
const skills = { sight: 4, sixthSense: 4, running: 4 };
const only = { blooms: 0, mushrooms: 0, herds: 0, shootSpots: 0, ballFields: 0, crowns: 0, runs: 1, storms: [], totems: { devil: 0, angel: 0, survival: 0, judge: 0 } };

function setup(seed = 3) {
  const sim = new Sim(world, seed, only);
  const run = sim.runs[0];
  const at = { ...run.pos };
  const join = (name: string, d: Vec2) => sim.addPlayer({ name, color: 0, skills, isHuman: true, pos: add(at, d) });
  const a = join('A', v(1, 0));
  a.coins = 1000;
  const b = join('B', v(-12, 0));
  const c = join('C', v(0, -12));
  return { sim, run, at, a, b, c, join };
}

function hold(sim: Sim, seconds: number, inputs: Record<number, Partial<PlayerInput>> = {}) {
  for (let t = 0; t < seconds - 1e-6; t += DT) {
    for (const p of sim.players) p.input = { ...emptyInput(), ...inputs[p.id] };
    sim.step(DT);
  }
}

/** A runs in the shoes, with B and C a dozen meters off, and the head start is over. */
function running(seed?: number) {
  const s = setup(seed);
  hold(s.sim, DT, { [s.a.id]: { interact: true } });
  expect(s.a.run).toBe(true);
  hold(s.sim, RUN_HEAD_START + 2 * DT);
  return s;
}

const put = (p: Player, at: Vec2) => {
  p.pos = { ...at };
  p.vel = v(0, 0);
};

describe('the runner', () => {
  it('there are shoes in every zone, on dry land', () => {
    for (const z of ZONES) {
      const sim = new Sim(new World(4, undefined, zoneOf(z.id)), 5);
      expect(sim.runs.length).toBe(z.games.runs);
      expect(z.games.runs).toBeGreaterThan(0);
      for (const r of sim.runs) expect(sim.world.blocked(r.pos)).toBe(false);
    }
  });

  it('E puts up the stake, and off they go: faster than anyone, with a full bar whatever their boots', () => {
    for (const boots of ['plain', 'runner', 'sprint', 'skates', 'quiet'] as const) {
      const { sim, run, at, a, b } = setup();
      a.boots = boots;
      a.bootsUntil = 100;
      a.stamina = 0;
      hold(sim, DT, { [a.id]: { interact: true } });
      expect(run.runner).toBe(a.id);
      expect(a.coins).toBe(1000 - RUN_STAKE);
      expect(a.stamina).toBeCloseTo(staminaMax(skills), 1);
      b.stamina = staminaMax(skills);
      b.boots = 'runner';
      b.bootsUntil = 100;
      put(b, add(at, v(-30, 0)));
      const go = { move: v(0, 1), sprint: true };
      const from = [a.stamina, b.stamina];
      hold(sim, 1, { [a.id]: go, [b.id]: go });
      expect(len(a.vel) / len(b.vel)).toBeGreaterThan(RUN_SPEED * 0.8);
      // Sprinting costs the runner less.
      expect(from[0] - a.stamina).toBeCloseTo((from[1] - b.stamina) * RUN_COST);
      if (boots !== 'plain') expect(a.bootsUntil - sim.time).toBeCloseTo(100);
    }
  });

  it('nobody can catch or stop the runner in the head start; after that one touch of anyone is enough, and the whole stake is theirs', () => {
    const { sim, run, a, b, c, join } = setup();
    hold(sim, DT, { [a.id]: { interact: true } });
    put(b, add(a.pos, v(1, 0)));
    sim.stun(a, c);
    expect(sim.isStunned(a)).toBe(false);
    hold(sim, RUN_HEAD_START - 0.5);
    expect(run.runner).toBe(a.id);
    put(b, add(a.pos, v(-12, 0)));
    hold(sim, 1);
    expect(run.runner).toBe(a.id);
    // Someone who only just came along, with others closer by before.
    const late = join('Late', v(0, 0));
    put(late, add(a.pos, v(0, 1)));
    hold(sim, DT);
    expect(run.runner).toBe(null);
    expect(a.run).toBe(null);
    expect([b.coins, c.coins, late.coins]).toEqual([0, 0, RUN_STAKE]);
    expect(sim.events.some((e) => e.type === 'runCaught' && e.involves[0] === late.id && e.involves[1] === a.id)).toBe(true);
  });

  it('it pays only with someone near, more up close, and not while they stand still', () => {
    const { sim, run, a, b, c } = running();
    put(c, add(a.pos, v(0, RUN_NEAR + 20)));
    const from = { ...a.pos };
    const pays = (d: number) => {
      put(b, add(a.pos, v(-d, 0)));
      return sim.runPay(run);
    };
    run.stay = { pos: { ...from }, since: sim.time };
    expect(pays(RUN_NEAR + 5)).toBe(0);
    expect(pays(RUN_NEAR - 5)).toBe(sim.pay.run);
    expect(pays(RUN_CLOSE - 2)).toBe(sim.pay.run * RUN_CLOSE_PAY);
    const before = run.earned;
    run.payAt = sim.time + DT;
    hold(sim, 2 * DT);
    expect(run.earned).toBe(before + sim.pay.run * RUN_CLOSE_PAY);
    expect(a.coins).toBe(1000 - RUN_STAKE + run.earned);
    hold(sim, RUN_LINGER);
    expect(sim.runPay(run)).toBe(0);
  });

  it('caught, they keep what they earned: a catch always pays as much, and no coins are made', () => {
    for (const earned of [0, 700]) {
      const { sim, run, a, b } = running();
      a.coins = 1000 - RUN_STAKE + earned;
      run.earned = earned;
      put(b, add(a.pos, v(1, 0)));
      hold(sim, DT);
      expect(a.coins).toBe(1000 - RUN_STAKE + earned);
      expect(b.coins).toBe(RUN_STAKE);
    }
  });

  it('without the coins for the stake nobody can run, and it is saved unless someone near can still win it', () => {
    const { sim, run, a, b, c } = setup();
    for (const p of [b, c]) put(p, sim.world.findLand(sim.rng, a.pos, RUN_NEAR + 5, RUN_NEAR + 30));
    a.coins = RUN_STAKE - 1;
    hold(sim, DT, { [a.id]: { interact: true } });
    expect(run.runner).toBe(null);
    a.coins = RUN_STAKE;
    hold(sim, DT, { [a.id]: { interact: true } });
    expect(run.runner).toBe(a.id);
    expect(a.coins + sim.setAside(a)).toBe(RUN_STAKE);
    put(b, add(a.pos, v(10, 0)));
    put(c, add(a.pos, v(0, 15)));
    // Quitting is no way out.
    expect(sim.setAside(a)).toBe(0);
    sim.removePlayer(a.id);
    hold(sim, DT);
    expect([b.coins, c.coins]).toEqual([RUN_STAKE, 0]);
    expect(run.nextAt).toBeGreaterThan(sim.time);
  });

  it('whoever stays free until the end gets the stake back, and new shoes come up elsewhere', () => {
    const { sim, run, a, b, c, at } = running();
    // (Too far off to add to it.)
    for (const p of [b, c]) put(p, sim.world.findLand(sim.rng, a.pos, RUN_NEAR + 10, RUN_NEAR + 30));
    const id = run.id;
    hold(sim, RUN_SECONDS + 1);
    expect(a.coins).toBe(1000);
    expect(a.run).toBe(null);
    hold(sim, RUN_GAP + 0.5);
    expect(run.nextAt).toBe(null);
    expect(run.runner).toBe(null);
    expect(run.id).not.toBe(id);
    expect(dist(run.pos, at)).toBeGreaterThan(20);
  });

  it('a stone stops the runner for a moment, and whoever slung it can still catch them', () => {
    const { sim, run, a, b } = running();
    sim.stun(a, b);
    expect(sim.isStunned(a)).toBe(true);
    put(b, add(a.pos, v(1, 0)));
    expect(sim.touching(run)).toBe(b);
  });

  it('dying ends it: whoever is closest has the stake', () => {
    const { sim, a, b, c } = running();
    put(b, add(a.pos, v(9, 0)));
    sim.kill(a, undefined, 'lightning');
    hold(sim, DT);
    expect(a.run).toBe(null);
    expect([b.coins, c.coins]).toEqual([RUN_STAKE, 0]);
    expect(a.coins).toBe(1000 - RUN_STAKE);
  });

  it('a skeleton cannot catch the runner, and a runner who becomes one loses the shoes', () => {
    const { sim, run, a, b, c } = running();
    b.bones = { downUntil: 0 } as never;
    put(b, add(a.pos, v(1, 0)));
    expect(sim.touching(run)).toBe(undefined);
    expect(sim.runNear(b)).toBe(undefined);
    a.bones = { downUntil: 0 } as never;
    sim.stepRuns(DT);
    expect(a.run).toBe(null);
    expect(run.runner).toBe(null);
    expect([b.coins, c.coins]).toEqual([0, RUN_STAKE]);
  });

  it('a runner takes no crates, and with a crate in their hands nobody takes the shoes', () => {
    const { sim, run, at, a, b } = setup();
    const crate = { id: 1, town: 'Mumbleby', goods: 'cheese', from: 1, made: { ...at }, pos: { ...at }, slot: null, carrier: null, until: 1e9 };
    sim.crates.push(crate);
    put(b, add(at, v(0.5, 0)));
    expect(sim.takeableCrate(b)).toBe(crate);
    b.run = true;
    expect(sim.takeableCrate(b)).toBe(undefined);
    b.run = null;
    sim.takeCrate(a, crate);
    hold(sim, DT);
    // E puts the crate down.
    hold(sim, 3 * DT, { [a.id]: { interact: true } });
    expect(a.crate).toBe(null);
    expect(run.runner).toBe(null);
    expect(a.coins).toBe(1000);
  });

  it('guests get the run', () => {
    const { sim, run, a } = running();
    const there = new Sim(world, 3, only);
    const guest = new Guest();
    const wire = toWire({ ...makeSnapshot(sim) });
    run.earned = 40;
    patch(wire, diff(wire, toWire({ ...makeSnapshot(sim) })));
    guest.apply(there, wire as never);
    expect(there.runs[0]).toMatchObject({ runner: a.id, earned: 40, stake: RUN_STAKE });
  });

  it('bots run, and go after a runner, with stones too', () => {
    let runs = 0;
    let caught = 0;
    let slung = 0;
    for (const seed of [11, 12, 13]) {
      const { sim } = setup(seed);
      sim.players.splice(0);
      const ai = new AIDirector(sim, seed);
      botProfiles(6).forEach((b, i) => {
        const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: world.findLand(sim.rng, add(sim.runs[0].pos, scale(fromHeading(i), 25)), 0, 4) });
        p.coins = 2000;
        ai.add(p, b.personality).only = 'run';
      });
      for (let t = 0; t < 130; t += DT) {
        ai.update(DT);
        sim.step(DT);
      }
      runs += sim.events.filter((e) => e.type === 'run').length;
      caught += sim.events.filter((e) => e.type === 'runCaught').length;
      slung += sim.events.filter((e) => e.type === 'sling').length;
    }
    expect(runs).toBeGreaterThanOrEqual(3);
    expect(caught).toBeGreaterThan(0);
    expect(slung).toBeGreaterThan(0);
  });

  it('a bot goes to where the runner will be, does not leave to decorate however rich, and gives up once they got past', () => {
    const { sim, run, at, a, b, c } = setup();
    for (const p of [b, c]) sim.removePlayer(p.id);
    const ai = new AIDirector(sim, 5);
    const artist = sim.addPlayer({ name: 'D', color: 0, skills, pos: add(at, v(20, 14)) });
    artist.coins = 3000;
    const brain = ai.add(artist, { ...botProfiles(1)[0].personality, ...BOT_TYPES.artist });
    brain.only = 'run';
    sim.takeShoes(a, run);
    run.startsAt = sim.time;
    sim.touching = () => undefined; // so that it lasts
    // The runner walks past (as if: they stay on their line whatever is in the way).
    const pass = (x: number) => {
      a.pos = add(at, v(x, 0));
      a.vel = v(9, 0);
      run.pos = { ...a.pos };
      ai.update(DT);
      sim.step(DT);
    };
    let ahead = false;
    let was = false;
    for (let x = -25; x < 90; x += 9 * DT) {
      pass(x);
      was ||= brain.mode === 'run';
      if (artist.pos.x > a.pos.x && Math.abs(artist.pos.z - at.z) < 6) ahead = true;
      if (x < 5) expect(sim.decorCount(artist)).toBe(0);
    }
    expect(was).toBe(true);
    expect(ahead).toBe(true);
    expect(brain['runnerBot'].chasing).toBe(undefined);
  });

  it('has a playtest', () => {
    const sim = new Sim(world, 5);
    const run = startPlaytest('runner', sim, { humanName: 'H', humanSkills: skills, humanTag: null });
    expect(sim.runs.length).toBe(1);
    expect(dist(run.me.pos, sim.runs[0].pos)).toBeLessThan(14);
    for (let t = 0; t < 3; t += DT) {
      run.step(DT);
      sim.step(DT);
    }
  });
});
