import { describe, expect, it } from 'vitest';
import { Guest, makeSnapshot } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { AIDirector } from '../src/sim/ai';
import { LEAGUE_TOP } from '../src/sim/boots';
import { BIKE_TOP } from '../src/sim/bike';
import {
  Bull,
  BULL_EVERY,
  BULL_FIRST,
  BULL_MAX,
  BULL_SIZES,
  BULL_SPEED,
  BULLS,
  BullSize,
  COINS_PER_MEAT,
  MEAT_LIES,
  MEAT_SECONDS,
  STUCK_SHOTS,
  stuckFor,
} from '../src/sim/bull';
import { COINS_PER_COW, COW_SIGHT } from '../src/sim/cattle';
import { COINS_PER_DEER } from '../src/sim/herding';
import {
  add,
  dist,
  heading,
  Rng,
  sub,
  v,
  Vec2,
} from '../src/sim/math';
import { botProfiles } from '../src/sim/roster';
import { towerRide } from '../src/sim/rules/lookouts';
import { emptyInput, Player, Sim } from '../src/sim/sim';
import { sprintSpeed, WALK_SPEED } from '../src/sim/skills';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';
import { statusLine } from '../src/statusLine';

const quiet = { blooms: 0, mushrooms: 0, herds: 0, shootSpots: 0, ballFields: 0, crowns: 0, golf: 0, droves: 0, storms: [], totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0 } };
const DT = 1 / 20;
const skills = { sight: 4, sixthSense: 4, running: 4 };

function game(seed = 5, zone = 'start'): Sim {
  const sim = new Sim(new World(seed, undefined, zoneOf(zone)), seed + 1, quiet);
  sim.shacks.length = 0;
  return sim;
}
const player = (sim: Sim, pos: Vec2, name = 'P'): Player => sim.addPlayer({ name, color: 1, skills, pos });
/** Open ground without trees, boulders or water this far around. */
function open(sim: Sim, r: number): Vec2 {
  const w = sim.world;
  const rng = new Rng(3);
  for (let i = 0; i < 20000; i++) {
    const p = v(rng.range(-150, 150), rng.range(-150, 150));
    if (!w.obstaclesNear(p, r).length && w.streamDistAt(p) > r + 4) return p;
  }
  throw new Error('no open ground');
}
/** A bull that stands still here. */
function standing(sim: Sim, at: Vec2, size: BullSize = 'small'): Bull {
  const b = sim.startBull(0, size, [at, add(at, v(0, 60))]);
  return b;
}
const hold = (b: Bull, at: Vec2) => Object.assign(b, { pos: { ...at }, vel: v(0, 0) });
/** Pairs of bots on bikes near where a bull comes past; returns when it fell, or null. */
function chase(seed: number, size: BullSize, pairs: number): { fell: number | null; most: number; paid: number } {
  const sim = game(seed);
  const ai = new AIDirector(sim, seed);
  const rng = new Rng(seed);
  const b = sim.startBull(0, size);
  const ps = botProfiles(pairs * 2).map((x) => {
    const p = sim.addPlayer({ name: x.name, color: x.color, skills: x.skills, pos: sim.world.findLand(rng, b.stops[1], 2, 20) });
    ai.add(p, x.personality);
    return p;
  });
  for (let i = 0; i < pairs; i++) {
    const [d, a] = [ps[2 * i], ps[2 * i + 1]];
    a.item = a.carried = 'bow';
    a.carriedUntil = 1e9;
    const bike = sim.addBike(d.pos, 0, d.id);
    a.pos = { ...d.pos };
    d.ride = { vehicle: bike.id, seat: 'driver', phase: 'riding', start: 0, end: 0 };
    a.ride = { ...d.ride, seat: 'passenger' };
    ai.hunters.pairUp(0, d, a, bike, true);
  }
  let fell: number | null = null;
  let most = 0;
  for (let t = 0; t < 320 && sim.bulls.length; t += DT) {
    ai.update(DT);
    sim.step(DT);
    most = Math.max(most, b.arrows.length);
    if (b.state === 'dead') fell ??= t;
    if (b.state === 'dead' && !sim.meats.length) break;
  }
  return { fell, most, paid: ps.filter((p) => p.coins >= COINS_PER_MEAT).length };
}

describe('a bull on the run', () => {
  it.each([5, 6, 7, 8, 9, 10])('comes by itself, crosses the land within a few minutes, and is gone (world %i)', (seed) => {
    const sim = game(seed);
    let from = 0;
    let to = 0;
    let wet = 0;
    for (let t = 0; t < BULL_FIRST + BULL_MAX && !to; t += DT) {
      sim.step(DT);
      if (sim.bulls.length) from ||= t;
      else if (from) to = t;
      if (sim.bulls[0] && sim.world.blocked(sim.bulls[0].pos)) wet++;
    }
    expect(from).toBeCloseTo(BULL_FIRST, 0);
    expect(to - from).toBeGreaterThan(110);
    expect(to - from).toBeLessThan(240);
    expect(wet).toBe(0);
    expect(sim.bullAt.get(0)! - sim.time).toBeCloseTo(BULL_EVERY, 0);
  });

  it('only comes to the Meadows, by itself', () => {
    expect(game(5, 'average').bullAt.size).toBe(0);
    expect(game(5, 'warzone').bullAt.size).toBe(0);
    expect(game(5, 'start').bullAt.size).toBe(1);
  });

  it('outruns everyone on foot, also in seven-league boots, but not a bike', () => {
    expect(BULL_SPEED).toBeGreaterThan(WALK_SPEED * LEAGUE_TOP);
    expect(BULL_SPEED).toBeGreaterThan(sprintSpeed({ ...skills, running: 4 }));
    expect(BULL_SPEED).toBeLessThan(BIKE_TOP - 1);
  });

  it('takes more archers the bigger it is, as one can only have so many arrows in it', () => {
    for (const s of BULL_SIZES) {
      const { pairs, arrows, meat } = BULLS[s];
      // (For a giant, four who never miss could just do it.)
      expect(pairs * STUCK_SHOTS).toBeGreaterThan(arrows);
      expect((Math.min(pairs, 4) - 1) * STUCK_SHOTS).toBeLessThan(arrows);
      expect(meat).toBe(pairs * 2);
    }
  });

  it('pushes whoever stands in its way aside, unharmed', () => {
    const sim = game();
    const at = open(sim, 12);
    const p = player(sim, add(at, v(0.1, 8)));
    sim.startBull(0, 'giant', [at, add(at, v(0, 60))]);
    const from = { ...p.pos };
    for (let t = 0; t < 2; t += DT) sim.step(DT);
    expect(p.ghost).toBe(false);
    expect(dist(p.pos, from)).toBeGreaterThan(1);
  });

  it('is seen from far off on a watchtower only, whose horn tells the guild what it is', () => {
    const sim = game();
    const at = open(sim, 8);
    const me = player(sim, at, 'Me');
    me.coins = 1000;
    sim.placeShack('town', at, 0, me);
    sim.foundGuild(me, 'The Muddy Boots');
    const tower = sim.placeShack('watchtower', add(at, v(0, 6)), 0, me);
    const b = standing(sim, sim.world.findLand(new Rng(2), at, COW_SIGHT + 20, COW_SIGHT + 30));
    expect(sim.canSeeCow(me, b)).toBe(false);
    me.pos = { ...tower.pos };
    me.ride = { vehicle: towerRide(tower), seat: 'passenger', place: 0, phase: 'riding', start: 0, end: 0, spying: true };
    me.facing = heading(sub(b.pos, me.pos));
    expect(sim.canSeeCow(me, b)).toBe(true);
    sim.blowHorn(me, tower, b.pos);
    expect(sim.chats.at(-1)!.text).toMatch(/a small bull \d+ m .* Get your bikes and bows/);
  });
});

describe('bringing a bull down', () => {
  /** Someone with a bow beside a small bull, and someone else right behind it. */
  function shot() {
    const sim = game();
    const at = open(sim, 14);
    const me = player(sim, at, 'Me');
    me.item = me.carried = 'bow';
    me.carriedUntil = 1e9;
    const b = standing(sim, add(at, v(0, 7)));
    const behind = player(sim, add(at, v(0, 9)), 'Behind');
    const shoot = (t: number, off = 0) => {
      for (let k = 0; k < t; k += DT) {
        hold(b, add(at, v(0, 7)));
        b.since = sim.time;
        behind.pos = add(at, v(0, 9.5));
        me.input = { ...emptyInput(), use: b.state === 'run', aim: off, face: off, aimDist: 7 };
        sim.step(DT);
      }
    };
    return { sim, me, b, behind, shoot };
  }

  it('an arrow shot roughly at it from close by sticks in it, and hurts nobody behind it', () => {
    const { b, behind, shoot, sim } = shot();
    shoot(2.5, 0.2);
    expect(b.arrows.length).toBeGreaterThan(0);
    expect(behind.ghost).toBe(false);
    expect(sim.events.some((e) => e.type === 'bullHit')).toBe(true);
  });

  it('arrows fall out again', () => {
    const { b, shoot, sim, me } = shot();
    shoot(2);
    me.input = emptyInput();
    me.item = me.carried = null;
    me.action = null;
    expect(b.arrows.length).toBe(1);
    const at = { ...b.pos };
    for (let t = 0; t < stuckFor('bow') + 0.5; t += DT) {
      b.since = sim.time;
      hold(b, at);
      sim.step(DT);
    }
    expect(b.arrows.length).toBe(0);
  });

  it('one archer brings down a small one, and never a big one', () => {
    const small = shot();
    small.shoot(20);
    expect(small.b.state).toBe('dead');
    expect(small.sim.meats).toHaveLength(BULLS.small.meat);
    const big = shot();
    big.b.size = 'big';
    let most = 0;
    for (let k = 0; k < 20; k++) {
      big.shoot(3);
      most = Math.max(most, big.b.arrows.length);
    }
    expect(big.b.state).toBe('run');
    expect(most).toBeLessThanOrEqual(STUCK_SHOTS);
    expect(most).toBeGreaterThan(STUCK_SHOTS - 3);
  });
});

describe('the meat', () => {
  function dead(size: BullSize = 'small') {
    const sim = game();
    const at = open(sim, 12);
    const [a, b] = [player(sim, at, 'A'), player(sim, at, 'B')];
    const bull = standing(sim, at, size);
    sim.killBull(a, bull);
    return { sim, a, b, bull };
  }

  it.each(BULL_SIZES)('of a %s bull lies all around it, each piece to be had', (size) => {
    const { sim, bull } = dead(size);
    expect(sim.meats).toHaveLength(BULLS[size].meat);
    for (const m of sim.meats) expect(sim.world.blocked(m.pos)).toBe(false);
    expect(new Set(sim.meats.map((m) => m.id)).size).toBe(sim.meats.length);
    for (let t = 0; t < MEAT_LIES + 1; t += DT) sim.step(DT);
    expect(sim.meats).toHaveLength(0);
    expect(sim.bulls).not.toContain(bull);
  });

  it('takes a while to cut, and two at one place each get a piece of their own', () => {
    const { sim, a, b } = dead();
    // Both within reach of both pieces.
    sim.meats[0].pos = { ...a.pos };
    sim.meats[1].pos = add(a.pos, v(0.6, 0));
    a.pos = add(a.pos, v(0, 0.3));
    b.pos = add(a.pos, v(0, -0.6));
    const had = [a.coins, b.coins];
    for (const p of [a, b]) p.input = { ...emptyInput(), interact: true };
    for (let t = 0; t < MEAT_SECONDS - 1; t += DT) sim.step(DT);
    expect(a.pickTarget).not.toBe(b.pickTarget);
    expect(sim.meats).toHaveLength(2);
    for (let t = 0; t < 2; t += DT) sim.step(DT);
    expect([a.coins, b.coins]).toEqual(had.map((c) => c + COINS_PER_MEAT));
    expect(sim.meats).toHaveLength(0);
  });

  it('cannot be had from a bike', () => {
    const { sim, a } = dead();
    a.pos = { ...sim.meats[0].pos };
    expect(sim.meatBy(a)).toBeDefined();
    const bike = sim.addBike(a.pos, 0, a.id);
    a.ride = { vehicle: bike.id, seat: 'driver', phase: 'riding', start: 0, end: 0 };
    expect(sim.meatBy(a)).toBeUndefined();
  });

  it('pays more than what any other cooperative game pays at once', () => {
    expect(COINS_PER_MEAT).toBeGreaterThan(COINS_PER_DEER * 2);
    expect(COINS_PER_MEAT).toBeGreaterThan(COINS_PER_COW * 2);
  });
});

describe('what others see of it', () => {
  it('a guest gets the bull, its arrows and its meat, and sees it move on', () => {
    const sim = game();
    const at = open(sim, 12);
    const me = player(sim, at);
    const b = sim.startBull(0, 'big', [at, add(at, v(0, 60))]);
    for (let t = 0; t < 1; t += DT) sim.step(DT);
    b.arrows = [sim.time + 9, sim.time + 10];
    const other = new Sim(new World(5, undefined, zoneOf('start')), 6, quiet);
    const guest = new Guest() as unknown as { apply(sim: Sim, s: unknown): void; smooth(sim: Sim, dt: number): void };
    const sync = () => guest.apply(other, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    sync();
    const copy = other.bulls[0];
    expect(copy).toMatchObject({ id: b.id, size: 'big', state: 'run' });
    expect(copy.arrows).toHaveLength(2);
    const from = { ...copy.pos };
    for (let k = 0; k < 10; k++) guest.smooth(other, 1 / 60);
    expect(dist(from, copy.pos)).toBeGreaterThan(0.8);
    sim.killBull(me, b);
    sync();
    expect(other.meats).toHaveLength(BULLS.big.meat);
    expect(other.bulls[0].state).toBe('dead');
  });

  it('the line at the top says what to do about it', () => {
    const sim = game();
    const at = open(sim, 12);
    const me = player(sim, at);
    const b = standing(sim, add(at, v(0, 6)), 'giant');
    const text = () => statusLine(sim, me).html.replace(/<[^>]*>/g, '');
    expect(text()).toMatch(/^Giant bull · .*bike/);
    const bike = sim.addBike(at, 0, me.id);
    me.ride = { vehicle: bike.id, seat: 'driver', phase: 'riding', start: 0, end: 0 };
    expect(text()).toMatch(/0 of \d+ arrows/);
    expect(text().length).toBeLessThanOrEqual(90);
    sim.killBull(me, b);
    expect(text()).toMatch(/^Meat · 10 left/);
    expect(text().length).toBeLessThanOrEqual(90);
  });
});

describe('bots after a bull', () => {
  /** How many of these worlds a number of pairs brings it down in. */
  const wins = (size: BullSize, pairs: number, seeds: number[]) => seeds.map((s) => chase(s, size, pairs)).filter((r) => r.fell !== null);

  it('one pair gets a small one, and both are paid', () => {
    const won = wins('small', 1, [1, 3, 4, 5]);
    expect(won.length).toBeGreaterThanOrEqual(3);
    for (const r of won) expect(r.paid).toBe(2);
  }, 60000);

  it('one pair does not get a big one, and two do', () => {
    expect(wins('big', 1, [1, 5])).toHaveLength(0);
    expect(wins('big', 2, [1, 2, 5]).length).toBeGreaterThanOrEqual(2);
  }, 60000);

  it('three pairs do not get a giant', () => {
    expect(wins('giant', 3, [1, 5])).toHaveLength(0);
  }, 60000);

  it('five pairs do', () => {
    expect(wins('giant', 5, [2, 3, 5, 7]).length).toBeGreaterThanOrEqual(3);
  }, 60000);

  it('one that rode along with a person cuts its piece of meat when they get off', () => {
    const sim = game();
    const ai = new AIDirector(sim, 3);
    const at = open(sim, 12);
    const me = sim.addPlayer({ name: 'Me', color: 1, skills, pos: at, isHuman: true });
    const [x] = botProfiles(1);
    const bot = sim.addPlayer({ name: x.name, color: x.color, skills: x.skills, pos: at });
    ai.add(bot, x.personality);
    bot.item = bot.carried = 'bow';
    bot.carriedUntil = 1e9;
    const bike = sim.addBike(at, 0, me.id);
    me.ride = { vehicle: bike.id, seat: 'driver', phase: 'riding', start: 0, end: 0 };
    bot.ride = { ...me.ride, seat: 'passenger' };
    ai.hunters.pairUp(0, me, bot, bike);
    const b = standing(sim, add(at, v(0, 4)));
    ai.update(DT);
    sim.step(DT);
    sim.killBull(bot, b);
    me.input = { ...emptyInput(), mount: true };
    for (let t = 0; t < 30; t += DT) {
      ai.update(DT);
      sim.step(DT);
      me.input = emptyInput();
    }
    expect(bot.coins).toBe(COINS_PER_MEAT);
  });

  it('the playtest has a person ride with an archer on the back, who shoots', () => {
    const sim = new Sim(new World(3, undefined, zoneOf('start')), 5, quiet);
    const run = startPlaytest('bulls', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
    const { me } = run;
    expect(me.ride?.seat).toBe('driver');
    let hits = 0;
    for (let t = 0; t < 60 && !hits; t += DT) {
      const b = sim.bulls[0];
      me.input = emptyInput();
      if (b) me.input.move = (() => {
        const to = sub(add(b.pos, v(4, 0)), me.pos);
        const far = Math.hypot(to.x, to.z) || 1;
        return v(to.x / far, to.z / far);
      })();
      run.step(DT);
      sim.step(DT);
      hits += sim.events.filter((e) => e.type === 'bullHit').length;
    }
    expect(hits).toBeGreaterThan(0);
  }, 60000);
});
