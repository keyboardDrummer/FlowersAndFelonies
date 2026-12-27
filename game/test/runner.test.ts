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
  RUN_GAP,
  RUN_HEAD_START,
  RUN_LINGER,
  RUN_NEAR,
  RUN_SECONDS,
  RUN_SHARE,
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
  return { sim, run, at, a, b, join };
}

function hold(sim: Sim, seconds: number, inputs: Record<number, Partial<PlayerInput>> = {}) {
  for (let t = 0; t < seconds - 1e-6; t += DT) {
    for (const p of sim.players) p.input = { ...emptyInput(), ...inputs[p.id] };
    sim.step(DT);
  }
}

/** A runs in the shoes, and their head start is over. */
function running(seed?: number) {
  const s = setup(seed);
  hold(s.sim, DT, { [s.a.id]: { interact: true } });
  hold(s.sim, RUN_HEAD_START);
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

  it('E puts the shoes on: that player is faster, walking and sprinting, and cannot sneak', () => {
    const { sim, run, a, b } = setup();
    hold(sim, DT, { [a.id]: { interact: true } });
    expect(run.runner).toBe(a.id);
    expect(a.run).toBe(true);
    expect(a.stamina).toBeLessThanOrEqual(staminaMax(skills));
    const open = sim.world.findLand(sim.rng, run.pos, 0, 10);
    for (const sprint of [false, true]) {
      put(a, open);
      put(b, open);
      a.stamina = b.stamina = 1;
      // (One at a time: they would push each other.)
      hold(sim, 0.5, { [a.id]: { move: v(1, 0), sprint } });
      const fast = len(a.vel);
      put(a, add(open, v(0, 20)));
      hold(sim, 0.5, { [b.id]: { move: v(1, 0), sprint } });
      expect(fast / len(b.vel)).toBeCloseTo(RUN_SPEED, 1);
    }
    hold(sim, DT, { [a.id]: { sneak: true } });
    expect(a.sneaking).toBe(false);
  });

  it('nobody can catch them during the head start; after it one touch is enough', () => {
    const { sim, run, a, b } = setup();
    hold(sim, DT, { [a.id]: { interact: true } });
    put(b, add(a.pos, v(1, 0)));
    hold(sim, RUN_HEAD_START - 0.5);
    expect(a.run).toBe(true);
    hold(sim, 1);
    expect(a.run).toBe(null);
    expect(run.nextAt).toBeGreaterThan(sim.time);
    expect(sim.events.some((e) => e.type === 'runCaught' && e.involves[0] === b.id && e.involves[1] === a.id)).toBe(true);
  });

  it('it takes a stake, and pays only with someone after them, more up close, and not while they stand still', () => {
    const { sim, run, a, b } = running();
    const from = { ...a.pos };
    const pays = (d: number) => {
      put(b, add(a.pos, v(-d, 0)));
      return sim.runPay(run);
    };
    run.stay = { pos: { ...from }, since: sim.time };
    expect(pays(RUN_NEAR + 5)).toBe(0);
    expect(pays(RUN_NEAR - 5)).toBe(sim.pay.run);
    expect(pays(RUN_CLOSE - 2)).toBe(sim.pay.run * RUN_CLOSE_PAY);
    expect(run.stake).toBe(RUN_STAKE);
    expect(a.coins).toBe(1000 - RUN_STAKE + run.earned);
    const before = run.earned;
    run.payAt = sim.time + DT;
    hold(sim, 2 * DT);
    expect(run.earned).toBe(before + sim.pay.run * RUN_CLOSE_PAY);
    expect(a.coins).toBe(1000 - RUN_STAKE + run.earned);
    hold(sim, RUN_LINGER);
    expect(sim.runPay(run)).toBe(0);
  });

  it('caught, they keep what they earned, and everyone close by shares the stake: always as much, and no coins are made', () => {
    for (const earned of [0, 700]) {
      const { sim, run, a, b, join } = running();
      const c = join('C', v(0, 0));
      const d = join('D', v(0, 0));
      const far = join('Far', v(0, 0));
      a.coins = 1000 - RUN_STAKE + earned;
      run.earned = earned;
      put(c, add(a.pos, v(0, RUN_SHARE - 2)));
      put(d, add(a.pos, v(0, 2 - RUN_SHARE)));
      put(far, add(a.pos, v(0, RUN_SHARE + 5)));
      put(b, add(a.pos, v(1, 0)));
      hold(sim, DT);
      expect(a.run).toBe(null);
      expect(a.coins).toBe(1000 - RUN_STAKE + earned);
      expect(c.coins).toBe(Math.floor(RUN_STAKE / 3));
      expect(d.coins).toBe(c.coins);
      expect(b.coins + c.coins + d.coins).toBe(RUN_STAKE);
      expect(far.coins).toBe(0);
      expect(run.stake).toBe(0);
    }
  });

  it('without the coins for the stake nobody can put them on, and it does not make them poorer when the game is saved', () => {
    const { sim, run, a, b } = setup();
    a.coins = RUN_STAKE - 1;
    hold(sim, DT, { [a.id]: { interact: true } });
    expect(run.runner).toBe(null);
    a.coins = RUN_STAKE;
    hold(sim, DT, { [a.id]: { interact: true } });
    expect(run.runner).toBe(a.id);
    put(b, add(a.pos, v(RUN_SHARE + 5, 0)));
    expect(a.coins + sim.setAside(a)).toBe(RUN_STAKE);
    // Quitting is no way out while others are around.
    put(b, add(a.pos, v(4, 0)));
    expect(sim.setAside(a)).toBe(0);
    sim.removePlayer(a.id);
    hold(sim, DT);
    expect(b.coins).toBe(RUN_STAKE);
  });

  it('whoever stays free until the end gets the stake back, and new shoes come up elsewhere', () => {
    const { sim, run, a, b, at } = running();
    // (B stands too far off to add to it.)
    put(b, sim.world.findLand(sim.rng, a.pos, RUN_NEAR + 10, RUN_NEAR + 30));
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

  it('a stone stops them, but not in the head start, and whoever slung it leaves the catch to someone else', () => {
    const early = setup();
    early.sim.takeShoes(early.a, early.run);
    early.sim.stun(early.a, early.b);
    expect(early.sim.isStunned(early.a)).toBe(false);

    const { sim, run, a, b, join } = running();
    hold(sim, DT);
    put(b, add(a.pos, v(1, 0)));
    sim.stun(a, b);
    expect(sim.isStunned(a)).toBe(true);
    expect(sim.touching(run)).toBe(undefined);
    const c = join('C', v(0, 0));
    put(c, add(a.pos, v(0, 1.2)));
    expect(sim.touching(run)).toBe(c);
    // After a while the slinger can again.
    put(c, add(a.pos, v(0, 20)));
    run.stone!.until = sim.time;
    expect(sim.touching(run)).toBe(b);
  });

  it('bots sling at the runner for whoever is closer, never the only one', () => {
    const slung = (others: number) => {
      const { sim, run, at, a, b } = setup();
      sim.takeShoes(a, run);
      run.startsAt = 0;
      run.until = Infinity;
      sim.catchRunner = () => {}; // so that it goes on
      put(b, add(at, v(-90, 0)));
      const ai = new AIDirector(sim, 5);
      botProfiles(1 + others).forEach((x, i) => {
        const p = sim.addPlayer({ name: x.name, color: 0, skills, pos: add(at, i ? v(9, i) : v(-5, 0)) });
        ai.add(p, x.personality).only = 'run';
      });
      for (let t = 0; t < 15; t += DT) {
        ai.update(DT);
        sim.step(DT);
      }
      return sim.events.filter((e) => e.type === 'sling').length;
    };
    expect(slung(0)).toBe(0);
    expect(slung(2)).toBeGreaterThan(0);
  });

  it('a rider cannot catch them, and dying ends it: whoever is around has the stake, or they get it back', () => {
    const s = running();
    s.b.ride = { vehicle: 1, seat: 'driver', phase: 'riding' } as unknown as Player['ride'];
    put(s.b, add(s.a.pos, v(1, 0)));
    expect(s.sim.touching(s.run)).toBe(undefined);
    s.b.ride = null;
    for (const [d, has] of [[RUN_SHARE + 5, 0], [RUN_SHARE - 5, RUN_STAKE]] as const) {
      const { sim, a, b } = running();
      put(b, add(a.pos, v(d, 0)));
      sim.kill(a, undefined, 'lightning');
      hold(sim, DT);
      expect(a.run).toBe(null);
      expect(b.coins).toBe(has);
      expect(a.coins).toBe(1000 - has);
    }
  });

  it('a runner who leaves the game takes the shoes along, and new ones come', () => {
    const { sim, run, a } = running();
    sim.removePlayer(a.id);
    hold(sim, DT);
    expect(run.nextAt).toBeGreaterThan(sim.time);
  });

  it('guests get the run, and who runs', () => {
    const { sim, run, a } = running();
    const there = new Sim(world, 3, only);
    const guest = new Guest();
    const wire = toWire({ ...makeSnapshot(sim) });
    run.earned = 40;
    patch(wire, diff(wire, toWire({ ...makeSnapshot(sim) })));
    guest.apply(there, wire as never);
    expect(there.runs[0]).toMatchObject({ runner: a.id, earned: 40, stake: RUN_STAKE });
    expect(there.player(a.id)!.run).toBe(true);
  });

  it('bots put on the shoes, and catch a runner together', () => {
    let taken = 0;
    let caught = 0;
    for (const seed of [11, 12, 13]) {
      const { sim } = setup(seed);
      sim.players.splice(0);
      const ai = new AIDirector(sim, seed);
      botProfiles(6).forEach((b, i) => {
        const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: world.findLand(sim.rng, add(sim.runs[0].pos, scale(fromHeading(i), 25)), 0, 4) });
        p.coins = 2000;
        ai.add(p, b.personality).only = 'run';
      });
      for (let t = 0; t < 110; t += DT) {
        ai.update(DT);
        sim.step(DT);
      }
      taken += sim.events.filter((e) => e.type === 'run').length;
      caught += sim.events.filter((e) => e.type === 'runCaught').length;
    }
    expect(taken).toBeGreaterThanOrEqual(3);
    expect(caught).toBeGreaterThan(0);
  });

  it('an artist after a runner does not leave to decorate, however rich', () => {
    const { sim, run, at, a, b } = setup();
    sim.takeShoes(a, run);
    run.startsAt = Infinity; // nobody can catch them, so the chase lasts
    run.until = Infinity;
    b.pos = add(at, v(-90, 0));
    const ai = new AIDirector(sim, 5);
    const artist = sim.addPlayer({ name: 'C', color: 0, skills, pos: add(at, v(0, 8)) });
    artist.coins = 3000;
    ai.add(artist, { ...botProfiles(1)[0].personality, ...BOT_TYPES.artist });
    const modes = new Set<string>();
    for (let t = 0; t < 40; t += DT) {
      ai.update(DT);
      sim.step(DT);
      modes.add(ai.brainFor(artist.id)!.mode);
    }
    expect(modes).toContain('run');
    expect(modes).not.toContain('decorate');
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
