import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { Guest, makeSnapshot } from '../src/net';
import { balanceBots, populate } from '../src/sim/roster';
import { Rng, v, Vec2 } from '../src/sim/math';
import {
  BONE_FIRST,
  BONE_LONGEST,
  BONE_PRICE,
  BONE_RISE,
  BONE_SMASHED,
  BONE_SPEED,
  BONE_THAW,
  boneProfit,
  emptyInput,
  Player,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { MIXED, zoneOf } from '../src/sim/zones';

const DT = 1 / 30;
const skills = { sight: 4, sixthSense: 4, running: 4 };

/** Frozen Hell with an open spot, and nothing else going on there. */
function game() {
  const sim = new Sim(new World(3, undefined, zoneOf('warzone')), 4, { storms: [], herds: 0, crowns: 0, totems: { devil: 0, angel: 0, survival: 0, judge: 0 } });
  sim.weaponSurvival = 0;
  const w = sim.world;
  const rng = new Rng(9);
  let at = w.spawnPoint;
  const free = (p: Vec2) => !w.blocked(p) && !w.obstaclesNear(p, 2).length;
  for (let k = 0; k < 2000 && !Array.from({ length: 25 }, (_, i) => v(at.x + (i % 5) * 4 - 8, at.z + Math.floor(i / 5) * 4 - 8)).every(free); k++) at = w.findLand(rng, v(0, 0), 0, 100);
  const c = sim.curses[0];
  let n = 0;
  const add = (x: number, z: number, coins = 500) => {
    const p = sim.addPlayer({ name: `P${++n}`, color: 1, skills, pos: v(at.x + x, at.z + z) });
    p.coins = coins;
    return p;
  };
  const step = (s: number) => {
    for (let t = 0; t < s; t += DT) sim.step(DT);
  };
  /** Someone far off, so that there is still someone left to catch. */
  const bystander = () => {
    const p = add(0, 0);
    p.pos = w.findLand(rng, at, 90, 120);
  };
  const zero = (x: number, z: number) => {
    const z0 = sim.raiseZero(c, v(at.x + x, at.z + z))!;
    step(BONE_RISE + 0.1);
    return z0;
  };
  /** Puts them side by side for a moment, so the skeleton touches the other. */
  const meet = (s: Player, q: Player) => {
    s.pos = v(q.pos.x + 1, q.pos.z);
    step(0.1);
  };
  return { sim, c, add, bystander, step, zero, meet };
}
const total = (sim: Sim) => sim.players.reduce((a, p) => a + p.coins + (p.bones?.ribs ?? 0), 0);

describe('the bone curse', () => {
  it('breaks out only in Frozen Hell, the first time some minutes into a game', () => {
    for (const id of ['start', 'average']) expect(new Sim(new World(2, undefined, zoneOf(id))).curses).toEqual([]);
    const { curses } = new Sim(new World(2, undefined, zoneOf('warzone')));
    expect(curses).toHaveLength(1);
    expect(curses[0].riseAt).toBeGreaterThanOrEqual(BONE_FIRST.min);
    const mixed = new Sim(new World(2, undefined, MIXED));
    expect(mixed.curses.map((c) => mixed.world.strips[c.strip!].id)).toEqual(['warzone']);
  });

  it('costs whoever is caught a fixed price, all of it to the skeleton that caught them, and makes no coins', () => {
    const { sim, add, bystander, zero, meet } = game();
    const [a, b] = [add(0, 0), add(6, 0)];
    bystander();
    const before = total(sim);
    const z = zero(-6, 0);
    meet(z, a);
    expect(a.bones).toMatchObject({ nth: 1, paid: BONE_PRICE, ribs: 0 });
    expect(a.coins).toBe(500 - BONE_PRICE);
    expect(z.bones!.ribs).toBe(BONE_PRICE);
    expect(sim.isDown(a)).toBe(true);
    for (let t = 0; t < BONE_RISE; t += DT) sim.step(DT);
    meet(a, b);
    expect(a.bones!.ribs).toBe(BONE_PRICE);
    expect(b.bones!.nth).toBe(2);
    expect(total(sim)).toBe(before);
  });

  it('takes no more than someone has', () => {
    const { add, zero, meet } = game();
    const a = add(0, 0, 30);
    const z = zero(-6, 0);
    meet(z, a);
    expect([a.coins, z.bones!.ribs]).toEqual([0, 30]);
  });

  it('falls apart when a weapon hits it, and gets up again with all its coins', () => {
    const { sim, add, bystander, zero, meet, step } = game();
    const [a, b] = [add(0, 0), add(0, 6)];
    bystander();
    b.carried = b.item = 'sword';
    const z = zero(-6, 0);
    meet(z, a);
    sim.kill(z, b, 'sword', 'sword');
    expect(z.ghost).toBe(false);
    expect(b.coins).toBe(500);
    expect(z.bones!.ribs).toBe(BONE_PRICE);
    // In a heap: it catches nobody and cannot be hit.
    expect(sim.canBeHit(z)).toBe(false);
    meet(z, b);
    expect(b.bones).toBeNull();
    z.pos = v(z.pos.x + 20, z.pos.z);
    step(BONE_SMASHED);
    meet(z, b);
    expect(b.bones).not.toBeNull();
    // Smashing kills nobody, so there is nothing to avenge.
    expect(z.revengeOn).toBeNull();
    expect(b.stats.kills).toBe(0);
  });

  it('is stopped by a raised shield that faces it', () => {
    const { sim, add, zero } = game();
    const a = add(0, 0);
    a.carried = a.item = 'shield';
    a.facing = Math.PI / 2;
    const z = zero(-8, 0);
    z.pos = v(a.pos.x + 3, a.pos.z);
    for (let t = 0; t < 1.2; t += DT) {
      a.input = { ...emptyInput(), use: true, hold: true, aim: Math.PI / 2, face: Math.PI / 2 };
      z.input = { ...emptyInput(), move: v(-1, 0) };
      sim.step(DT);
    }
    expect(a.bones).toBeNull();
    expect(z.bones!.dazedUntil).toBeGreaterThan(0);
  });

  it('leaves a skeleton nothing but its bare hands, and a steady pace', () => {
    const { sim, add, bystander, zero, meet, step } = game();
    const a = add(0, 0);
    bystander();
    a.carried = a.item = 'bow';
    a.boots = 'sprint';
    a.bootsUntil = sim.time + 200;
    const z = zero(-6, 0);
    meet(z, a);
    z.pos = v(z.pos.x + 60, z.pos.z);
    step(BONE_RISE);
    expect([a.item, a.carried, a.boots]).toEqual([null, null, 'plain']);
    let fastest = 0;
    for (let t = 0; t < 1.5; t += DT) {
      a.input = { ...emptyInput(), move: v(1, 0), sprint: true, use: true, interact: true, arm: 'sword' };
      sim.step(DT);
      fastest = Math.max(fastest, Math.hypot(a.vel.x, a.vel.z));
    }
    expect(fastest).toBeGreaterThan(BONE_SPEED * 0.8);
    expect(fastest).toBeLessThan(BONE_SPEED * 1.16); // (downhill)
    expect(a.action).toBeNull();
    expect(a.carried).toBeNull();
  });

  it('thaws some time after the last catch: gear and ribs come back, and the pyramid is told', () => {
    const { sim, c, add, zero, meet, step } = game();
    const [a, b, d] = [add(0, 0), add(8, 0), add(-60, 60)];
    a.carried = a.item = 'axe';
    a.carriedUntil = sim.time + 100;
    const z = zero(-6, 0);
    expect(c.thawAt).toBeNull();
    const left = a.carriedUntil - sim.time;
    meet(z, a);
    expect(c.thawAt! - sim.time).toBeGreaterThan(BONE_THAW.min - 1);
    expect(c.thawAt! - sim.time).toBeLessThanOrEqual(BONE_THAW.max);
    z.pos = v(z.pos.x + 70, z.pos.z + 70);
    step(BONE_RISE);
    meet(a, b);
    c.thawAt = sim.time;
    step(0.1);
    expect([a.bones, b.bones, d.bones]).toEqual([null, null, null]);
    expect([a.coins, b.coins, d.coins]).toEqual([500, 400, 500]);
    expect(a.item).toBe('axe');
    // The time as a skeleton does not wear it.
    expect(a.carriedUntil - sim.time).toBeGreaterThan(left - 1);
    expect(sim.players).not.toContain(z);
    const { chain } = sim.pyramids[0];
    expect(chain.map((l) => l.by)).toEqual([null, 0, 1]);
    expect(chain.map(boneProfit)).toEqual([100, 0, -100]);
    expect(c.riseAt).toBeGreaterThan(sim.time + 300);
  });

  it('goes on as long as people are caught, and thaws when that stops', () => {
    const { sim, c, add, bystander, zero, meet, step } = game();
    const [a, b] = [add(0, 0), add(8, 0)];
    bystander();
    const z = zero(-6, 0);
    meet(z, a);
    for (const p of [z, a]) p.pos = v(p.pos.x + 70, p.pos.z + 70);
    step(BONE_THAW.min - 5);
    const first = c.thawAt!;
    meet(z, b);
    // Another catch puts the end off, and never brings it closer.
    expect(c.thawAt!).toBeGreaterThanOrEqual(Math.max(first, sim.time + BONE_THAW.min - 1));
    for (const p of [z, a, b]) p.pos = v(p.pos.x + 70, p.pos.z + 70);
    step(c.thawAt! - sim.time - 1);
    expect(b.bones).not.toBeNull();
    step(1.5);
    expect(b.bones).toBeNull();
    expect(sim.pyramids).toHaveLength(1);
  });

  it('does not drag on: it thaws some time after the first catch, however many are caught', () => {
    const { sim, c, add, bystander, zero, meet, step } = game();
    const people = Array.from({ length: 12 }, () => add(0, 0));
    bystander();
    const z = zero(-6, 0);
    for (const p of people) p.pos = v(p.pos.x + 70, p.pos.z + 70);
    const start = sim.time;
    for (const p of people) {
      if (sim.pyramids.length) break;
      meet(z, p);
      for (const q of [z, p]) q.pos = v(q.pos.x - 70, q.pos.z - 70);
      step(10);
    }
    expect(sim.pyramids).toHaveLength(1);
    const lasted = sim.pyramids[0].at - start;
    expect(lasted).toBeGreaterThanOrEqual(BONE_LONGEST.min - 1);
    expect(lasted).toBeLessThanOrEqual(BONE_LONGEST.max + 1);
    // The next one has a limit of its own.
    expect(c.latest).toBeUndefined();
  });

  it('ends unnoticed when nobody is caught', () => {
    const { sim, c, add, zero, step } = game();
    const z = zero(-6, 0);
    add(60, 60);
    c.since = -1e4;
    step(0.1);
    expect(sim.players).not.toContain(z);
    expect(sim.pyramids).toEqual([]);
    expect(sim.events.some((e) => e.type === 'thaw')).toBe(false);
  });

  it('gives nothing away while it lasts: no news of names or numbers, and nobody seems to gain or lose', () => {
    const { sim, add, zero, meet, step } = game();
    const [a, b] = [add(0, 0), add(6, 0)];
    b.carried = b.item = 'sword';
    const z = zero(-6, 0);
    meet(z, a);
    sim.kill(z, b, 'sword', 'sword');
    step(0.1);
    expect([a, b].map((p) => sim.shownCoins(p))).toEqual([500, 500]);
    expect(sim.headcount()).toEqual([a, b]);
    const told = makeSnapshot(sim).events.map((e) => e.text).join('\n');
    expect(told).toMatch(/skeleton/i);
    expect(told).not.toMatch(/P1|P2|zero/i);
  });

  it('goes on when a guest takes over as the host, and ends with everything given back', () => {
    const { sim, c, add, bystander, zero, meet } = game();
    const a = add(0, 0);
    a.carried = a.item = 'axe';
    bystander();
    meet(zero(-6, 0), a);
    const there = new Sim(new World(3, undefined, zoneOf('warzone')), 99);
    new Guest().apply(there, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    there.resumeAsHost(undefined);
    expect(there.curses).toEqual(sim.curses);
    const ai = new AIDirector(there, 3);
    for (const p of there.players) if (p.id !== a.id) ai.add(p, { aggression: 0.5, teamwork: 0.5, creativity: 0 });
    ai.update(DT);
    // Zero is played by one brain, not two.
    expect(ai.brains).toHaveLength(there.players.length - 1);
    there.curses[0].thawAt = there.time;
    there.step(DT);
    ai.update(DT);
    expect(there.players.map((p) => p.name)).toEqual(['P1', 'P2']);
    expect(there.player(a.id)).toMatchObject({ bones: null, item: 'axe', coins: 500 - BONE_PRICE });
    expect(there.curses[0].id).toBeGreaterThan(c.id);
    expect(there.pyramids).toHaveLength(1);
  });

  it('is played by bots, zero included, and leaves the number of bots as it is', () => {
    const sim = new Sim(new World(6, undefined, zoneOf('warzone')), 6);
    const ai = new AIDirector(sim, 7);
    // As many as the zone has: with half of them, outbreaks mostly die out.
    populate(sim, ai, { humanName: 'H', humanSkills: skills, bots: 59 });
    const c = sim.curses[0];
    c.riseAt = 5;
    let most = 0;
    for (let t = 0; t < 420 && !sim.pyramids.length; t += 1 / 20) {
      ai.update(1 / 20);
      sim.step(1 / 20);
      most = Math.max(most, c.chain.length);
      // (Some outbreaks die out after a catch or two: not this one.)
      if (c.thawAt !== null && most < 5) c.thawAt = Math.max(c.thawAt, sim.time + 30);
      if (Math.abs(t - 40) < 0.01) balanceBots(sim, ai, 60, new Rng(1));
    }
    expect(most).toBeGreaterThan(3);
    expect(sim.pyramids).toHaveLength(1);
    ai.update(1 / 20);
    expect(sim.players).toHaveLength(60);
    expect(ai.brains).toHaveLength(24);
    expect(sim.players.every((p) => !p.bones)).toBe(true);
  });
});
