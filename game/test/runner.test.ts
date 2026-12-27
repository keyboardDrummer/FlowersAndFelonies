import { describe, expect, it } from 'vitest';
import { Guest, makeSnapshot, sanitizeInput } from '../src/net';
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
  RUN_ASK,
  RUN_CALL_SECONDS,
  RUN_CLOSE,
  RUN_CLOSE_PAY,
  RUN_GAP,
  RUN_HEAD_START,
  RUN_LINGER,
  RUN_LOST,
  RUN_NEAR,
  RUN_PLACES,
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

/** A runs in the shoes with B and C after them, and the head start is over. */
function running(seed?: number) {
  const s = setup(seed);
  hold(s.sim, DT, { [s.a.id]: { interact: true } });
  hold(s.sim, DT, { [s.b.id]: { chase: true }, [s.c.id]: { chase: true } });
  hold(s.sim, RUN_CALL_SECONDS);
  hold(s.sim, RUN_HEAD_START + 2 * DT);
  expect(s.a.run).toBe(true);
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

  it('E puts up the stake and asks everyone around; the first few to say yes chase, and it starts as soon as there are enough', () => {
    const { sim, run, at, a, b, c, join } = setup();
    const more = [0, 1, 2].map((i) => join(`D${i}`, v(6, i)));
    const far = join('Far', v(0, 0));
    put(far, sim.world.findLand(sim.rng, at, RUN_ASK + 10, RUN_ASK + 30));
    expect(sim.runToJoin(b)).toBe(undefined);
    hold(sim, DT, { [a.id]: { interact: true } });
    expect(run.runner).toBe(a.id);
    expect(a.run).toBe(null);
    expect(a.coins).toBe(1000 - RUN_STAKE);
    expect(sim.runToJoin(b)).toBe(run);
    expect(sim.runToJoin(a)).toBe(undefined);
    expect(sim.runToJoin(far)).toBe(undefined);
    hold(sim, 1, { [b.id]: { chase: true }, [c.id]: { chase: true } });
    expect(sim.chasers(run)).toEqual([b, c]);
    expect(run.callUntil).not.toBe(null);
    hold(sim, 2 * DT, Object.fromEntries(more.map((p) => [p.id, { chase: true }])));
    expect(sim.chasers(run).length).toBe(RUN_PLACES);
    expect(run.callUntil).toBe(null);
    expect(a.run).toBe(true);
  });

  it('with too few chasers there is no run, and the stake comes back', () => {
    const { sim, run, a, b } = setup();
    hold(sim, DT, { [a.id]: { interact: true } });
    hold(sim, RUN_CALL_SECONDS + 2 * DT, { [b.id]: { chase: true } });
    expect(a.coins).toBe(1000);
    expect(run.runner).toBe(null);
    expect(b.chases).toBe(null);
    expect(run.nextAt).not.toBe(null);
  });

  it('the runner waits while others are asked, and the chasers stand still during the head start', () => {
    const { sim, run, a, b, c } = setup();
    hold(sim, DT, { [a.id]: { interact: true } });
    const from = { ...a.pos };
    const go = { move: v(1, 0), sprint: true };
    hold(sim, DT, { [b.id]: { chase: true }, [c.id]: { chase: true } });
    hold(sim, RUN_CALL_SECONDS - 0.5, { [a.id]: go });
    expect(dist(a.pos, from)).toBeLessThan(0.1);
    while (run.callUntil !== null) hold(sim, DT);
    const wait = { ...b.pos };
    hold(sim, RUN_HEAD_START - 0.2, { [a.id]: go, [b.id]: { move: v(1, 0), sprint: true, jump: true } });
    expect(dist(b.pos, wait)).toBeLessThan(0.1);
    expect(dist(a.pos, from)).toBeGreaterThan(15);
    hold(sim, 1.2, { [b.id]: go });
    expect(dist(b.pos, wait)).toBeGreaterThan(3);
  });

  it('in a run boots do not count or wear out: all have the same stamina, and only the runner is faster', () => {
    const speeds = (['plain', 'runner', 'sprint', 'skates', 'quiet'] as const).map((boots) => {
      const s = setup();
      s.b.boots = boots;
      s.b.bootsUntil = 100;
      s.b.stamina = 0;
      hold(s.sim, DT, { [s.a.id]: { interact: true } });
      hold(s.sim, DT, { [s.b.id]: { chase: true }, [s.c.id]: { chase: true } });
      hold(s.sim, RUN_CALL_SECONDS + RUN_HEAD_START + 2 * DT);
      expect(s.b.stamina).toBe(staminaMax(skills));
      if (boots !== 'plain') expect(s.b.bootsUntil - s.sim.time).toBeGreaterThan(99);
      const go = { move: v(0, 1), sprint: true };
      for (const p of [s.a, s.b]) put(p, v(0, 0));
      put(s.a, add(s.at, v(0, 0)));
      put(s.b, add(s.at, v(-30, 0)));
      hold(s.sim, 0.5, { [s.a.id]: go, [s.b.id]: go });
      expect(len(s.a.vel) / len(s.b.vel)).toBeGreaterThan(RUN_SPEED * 0.8);
      return s.b.stamina;
    });
    for (const x of speeds) expect(x).toBeCloseTo(speeds[0]);
  });

  it('one touch of a chaser is enough; of anyone else it is nothing', () => {
    const { sim, run, a, b, join } = running();
    const other = join('Other', v(0, 0));
    put(other, add(a.pos, v(0, 1)));
    hold(sim, DT);
    expect(run.runner).toBe(a.id);
    put(other, add(a.pos, v(0, 40)));
    put(b, add(a.pos, v(1, 0)));
    hold(sim, DT);
    expect(run.runner).toBe(null);
    expect(sim.events.some((e) => e.type === 'runCaught' && e.involves[0] === b.id && e.involves[1] === a.id)).toBe(true);
  });

  it('it pays only with a chaser near, more up close, and not while they stand still', () => {
    const { sim, run, a, b, c, join } = running();
    put(c, add(a.pos, v(0, RUN_NEAR + 20)));
    const other = join('Other', v(0, 0));
    put(other, add(a.pos, v(0, 5)));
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

  it('caught, they keep what they earned, and the chasers share the stake wherever they are: always as much, and no coins are made', () => {
    for (const earned of [0, 700]) {
      const { sim, run, a, b, c, join } = running();
      const other = join('Other', v(0, 0));
      a.coins = 1000 - RUN_STAKE + earned;
      run.earned = earned;
      put(other, add(a.pos, v(0, 5)));
      put(c, add(a.pos, v(0, RUN_LOST - 30)));
      put(b, add(a.pos, v(1, 0)));
      hold(sim, DT);
      expect(a.coins).toBe(1000 - RUN_STAKE + earned);
      expect([b.coins, c.coins, other.coins]).toEqual([RUN_STAKE / 2, RUN_STAKE / 2, 0]);
      expect([a.run, b.chases, c.chases]).toEqual([null, null, null]);
    }
  });

  it('who dies or falls far behind loses the place, and someone else can take it', () => {
    const { sim, run, a, b, c, join } = running();
    const late = join('Late', v(0, 0));
    put(late, add(a.pos, v(0, 30)));
    sim.kill(b, undefined, 'lightning');
    put(c, sim.world.findLand(sim.rng, a.pos, RUN_LOST + 5, RUN_LOST + 30));
    hold(sim, DT);
    expect(sim.chasers(run)).toEqual([]);
    expect(run.runner).toBe(a.id);
    hold(sim, DT, { [late.id]: { chase: true } });
    expect(sim.chasers(run)).toEqual([late]);
    expect(sim.heldBack(late)).toBe(false);
  });

  it('without the coins for the stake nobody can run, and it is saved unless chasers can still win it', () => {
    const { sim, run, a, b, c } = setup();
    a.coins = RUN_STAKE - 1;
    hold(sim, DT, { [a.id]: { interact: true } });
    expect(run.runner).toBe(null);
    a.coins = RUN_STAKE;
    hold(sim, DT, { [a.id]: { interact: true } });
    expect(run.runner).toBe(a.id);
    expect(a.coins + sim.setAside(a)).toBe(RUN_STAKE);
    hold(sim, DT, { [b.id]: { chase: true }, [c.id]: { chase: true } });
    hold(sim, RUN_CALL_SECONDS + DT);
    expect(a.run).toBe(true);
    // Quitting is no way out.
    expect(sim.setAside(a)).toBe(0);
    sim.removePlayer(a.id);
    hold(sim, DT);
    expect(b.coins + c.coins).toBe(RUN_STAKE);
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

  it('a stone of a chaser stops them, but whoever slung it leaves the catch to someone else', () => {
    const { sim, run, a, b, c, join } = running();
    const other = join('Other', v(0, 0));
    put(other, add(a.pos, v(0, 8)));
    sim.stun(a, other);
    expect(sim.isStunned(a)).toBe(false);
    put(b, add(a.pos, v(1, 0)));
    sim.stun(a, b);
    expect(sim.isStunned(a)).toBe(true);
    expect(sim.touching(run)).toBe(undefined);
    put(c, add(a.pos, v(0, 1.2)));
    expect(sim.touching(run)).toBe(c);
    // After a while the slinger can again.
    put(c, add(a.pos, v(0, 20)));
    run.stone!.until = sim.time;
    expect(sim.touching(run)).toBe(b);
  });

  it('dying ends it: the chasers have the stake', () => {
    const { sim, a, b, c } = running();
    sim.kill(a, undefined, 'lightning');
    hold(sim, DT);
    expect(a.run).toBe(null);
    expect(b.coins + c.coins).toBe(RUN_STAKE);
    expect(a.coins).toBe(1000 - RUN_STAKE);
  });

  it('guests get the run, and can ask for a place', () => {
    const { sim, run, a, b } = running();
    const there = new Sim(world, 3, only);
    const guest = new Guest();
    const wire = toWire({ ...makeSnapshot(sim) });
    run.earned = 40;
    patch(wire, diff(wire, toWire({ ...makeSnapshot(sim) })));
    guest.apply(there, wire as never);
    expect(there.runs[0]).toMatchObject({ runner: a.id, earned: 40, stake: RUN_STAKE });
    expect(there.chasers(there.runs[0]).map((p) => p.id)).toContain(b.id);
    expect(sanitizeInput(emptyInput(), { ...emptyInput(), chase: true }).chase).toBe(true);
    expect(sanitizeInput(emptyInput(), { ...emptyInput(), chase: 'x' as never }).chase).toBe(undefined);
  });

  it('bots run, answer the call, and catch a runner together', () => {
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

  it('a bot with a place does not leave to decorate, however rich', () => {
    const { sim, run, at, a, b, c } = setup();
    const ai = new AIDirector(sim, 5);
    const artist = sim.addPlayer({ name: 'D', color: 0, skills, pos: add(at, v(0, 8)) });
    artist.coins = 3000;
    ai.add(artist, { ...botProfiles(1)[0].personality, ...BOT_TYPES.artist });
    sim.takeShoes(a, run);
    for (const p of [b, c, artist]) p.chases = run.id;
    sim.startRun(run, a);
    run.startsAt = sim.time;
    sim.touching = () => undefined; // so that it lasts
    for (let t = 0; t < 40; t += DT) {
      ai.update(DT);
      sim.step(DT);
      expect(ai.brainFor(artist.id)!.mode).toBe('run');
    }
    expect(sim.decorCount(artist)).toBe(0);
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
